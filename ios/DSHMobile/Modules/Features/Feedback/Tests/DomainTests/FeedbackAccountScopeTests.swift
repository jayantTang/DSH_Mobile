@testable import DSHFeedbackDomain
import DSHFoundation
import Foundation
import RelayKit
import XCTest

/// 一台手机有多个电脑账号时，信箱的镜像、已读、未读与取件凭据必须各自按账号走。
/// 账号作用域用连接档案 id（一台电脑一条档案）。
@MainActor
final class FeedbackAccountScopeTests: FeedbackCenterTestCase {

    /// 两个账号各有一份镜像；切换只换入当前账号的，不能把上一账号的并进来。
    /// 同一 noticeId 群发给两个账号时，已读状态也各自独立。
    func test_switching_scope_swaps_mirror_unread_and_read_state_without_mixing() throws {
        let root = makeRoot("account-swap")
        let store = root.store()

        var owner = FeedbackMirror()
        owner.notices = [
            mirrorNotice("nt_shared", at: 1_000),
            mirrorNotice("nt_owner_only", at: 2_000),
        ]
        owner.readNoticeIds = ["nt_shared", "nt_owner_only"]
        owner.threads = [mirrorThread(
            "th_owner", lastMessageAt: 3_000,
            messages: [mirrorUserMessage("m_u", at: 1_000),
                       mirrorOwnerMessage("m_owner", at: 3_000)])]
        owner.readOwnerMessageIds = ["m_owner"]
        owner.serverUnreadCount = 0
        try store.save(owner, scopeKey: "A")

        var other = FeedbackMirror()
        other.notices = [mirrorNotice("nt_shared", at: 1_000)]
        other.serverUnreadCount = 1
        try store.save(other, scopeKey: "B")

        _ = try makeStub()
        let center = center(store: store, scopeKey: "A")
        XCTAssertEqual(center.threads.map(\.threadId), ["th_owner"])
        XCTAssertEqual(center.notices.map(\.noticeId), ["nt_owner_only", "nt_shared"])
        XCTAssertEqual(center.unreadCount, 0)
        XCTAssertFalse(center.isUnread(noticeId: "nt_shared"))

        center.activate(scopeKey: "B")
        XCTAssertEqual(center.unreadCount, 1)
        XCTAssertTrue(center.isUnread(noticeId: "nt_shared"))
        XCTAssertEqual(center.notices.map(\.noticeId), ["nt_shared"])
        XCTAssertTrue(center.threads.isEmpty)

        center.activate(scopeKey: "A")
        XCTAssertEqual(center.unreadCount, 0)
        XCTAssertFalse(center.isUnread(noticeId: "nt_shared"))
        XCTAssertEqual(center.threads.map(\.threadId), ["th_owner"])
        XCTAssertEqual(center.notices.count, 2)
    }

    /// 刷新只拉当前账号的那段：上一账号的镜像不并入，取件凭据也只发当前账号的。
    func test_refresh_after_scope_switch_does_not_merge_old_scope_and_uses_only_its_tickets() async throws {
        let root = makeRoot("scope-refresh")
        let tickets = ScopedTicketBox()
        let store = FeedbackLocalStore(
            root: root.url,
            ticketReader: { tickets.read($0) },
            ticketWriter: { key, value in tickets.write(key, value) })

        var owner = FeedbackMirror()
        owner.notices = [mirrorNotice("nt_owner_only", at: 1_000)]
        owner.serverUnreadCount = 0
        try store.save(owner, scopeKey: "A")
        try store.save(FeedbackTicket(threadId: "th_owner", ticketKey: "fk_owner"), scopeKey: "A")
        try store.save(FeedbackTicket(threadId: "th_other", ticketKey: "fk_other"), scopeKey: "B")

        let stub = try makeStub()
        stub.on("/feedback/inbox", answer: .json(inboxJSON(unreadCount: 0)))
        let center = center(store: store, token: "dt_test", scopeKey: "A")
        await center.refreshInbox(force: true)
        let first = try XCTUnwrap(stub.requests("/feedback/inbox").last?.bodyText)
        XCTAssertTrue(first.contains("fk_owner"), first)
        XCTAssertFalse(first.contains("fk_other"), first)

        center.activate(scopeKey: "B")
        await center.refreshInbox(force: true)
        XCTAssertTrue(center.threads.isEmpty)
        XCTAssertTrue(center.notices.isEmpty, "上一账号的通知不能跟着进来")
        let second = try XCTUnwrap(stub.requests("/feedback/inbox").last?.bodyText)
        XCTAssertTrue(second.contains("fk_other"), second)
        XCTAssertFalse(second.contains("fk_owner"), second)
        XCTAssertEqual(center.storedTicketCount, 1)
    }

    /// 升级前那份单份镜像/凭据可能已经混了两个账号；新的账号作用域不读它。
    func test_scoped_account_never_reads_old_unscoped_mirror_or_tickets() async throws {
        let root = makeRoot("legacy-unscoped")
        let tickets = ScopedTicketBox()
        let store = FeedbackLocalStore(
            root: root.url,
            ticketReader: { tickets.read($0) },
            ticketWriter: { key, value in tickets.write(key, value) })

        var legacy = FeedbackMirror()
        legacy.notices = [mirrorNotice("nt_legacy", at: 1_000)]
        legacy.serverUnreadCount = 3
        try store.save(legacy)
        try store.save(FeedbackTicket(threadId: "th_legacy", ticketKey: "fk_legacy"))

        let stub = try makeStub()
        stub.on("/feedback/inbox", answer: .json(inboxJSON(unreadCount: 0)))
        let center = center(store: store, token: "dt_test", scopeKey: "B")
        XCTAssertTrue(center.notices.isEmpty)
        XCTAssertEqual(center.unreadCount, 0)
        XCTAssertEqual(center.storedTicketCount, 0)

        await center.refreshInbox(force: true)
        let sent = try XCTUnwrap(stub.requests("/feedback/inbox").last?.bodyText)
        XCTAssertFalse(sent.contains("fk_legacy"), sent)
        XCTAssertTrue(center.notices.isEmpty)
    }

    /// 旧账号的刷新还在飞时切到新账号：迟到的旧响应不得回盖新账号的镜像与未读。
    /// 切换后立刻给新账号发起的刷新也不能被旧的 isRefreshing 挡住。
    func test_inflight_response_from_old_scope_cannot_overwrite_new_scope() async throws {
        let root = makeRoot("stale-response")
        let store = root.store()
        try store.save(FeedbackMirror(), scopeKey: "A")

        let stub = try makeStub()
        let late = wireNoticeJSON("nt_old_late", read: false, at: 5_000)
        let fresh = wireNoticeJSON("nt_other", read: false, at: 6_000)
        stub.enqueue([
            .json(inboxJSON(notices: [late], unreadCount: 7), delay: 0.5),
            .json(inboxJSON(notices: [fresh], unreadCount: 1)),
        ], for: "/feedback/inbox")

        let center = center(store: store, token: "dt_test", scopeKey: "A")
        let old = Task { await center.refreshInbox(force: true) }
        for _ in 0..<200 {
            if stub.count("/feedback/inbox") >= 1 { break }
            await Task.yield()
            try? await Task.sleep(for: .milliseconds(5))
        }
        XCTAssertEqual(stub.count("/feedback/inbox"), 1)

        center.activate(scopeKey: "B")
        XCTAssertTrue(center.notices.isEmpty)
        await center.refreshInbox(force: true)
        XCTAssertEqual(center.notices.map(\.noticeId), ["nt_other"])
        XCTAssertEqual(center.unreadCount, 1)

        await old.value
        XCTAssertEqual(center.notices.map(\.noticeId), ["nt_other"])
        XCTAssertEqual(center.unreadCount, 1)
        XCTAssertNil(center.lastError)
    }
}

/// 按 Keychain account 分开存的票据盒：新作用域写入不会落进旧账号。
private final class ScopedTicketBox: @unchecked Sendable {
    private let lock = NSLock()
    private var values: [String: String] = [:]

    func read(_ key: String) -> String? {
        lock.lock()
        defer { lock.unlock() }
        return values[key]
    }

    func write(_ key: String, _ value: String) {
        lock.lock()
        values[key] = value
        lock.unlock()
    }
}

#if os(iOS)
@_exported import DSHSessionsDomain
import DSHConnectionAPI
import DSHCore
import DSHDesign
import DSHFoundation
import DSHKit
import SwiftUI

/// The session list: the phone's equivalent of the desktop client's sidebar.
///
/// It is deliberately sparser than the desktop sidebar. A phone screen holds a
/// handful of rows, so anything that is reference material rather than current
/// work — subagent transcripts, sessions with no workspace — stays collapsed
/// until asked for.
/// 装配服务（026）：会话单元不认识信箱单元，入口与计数由 App 注入。
/// 默认值是 no-op：预览与测试里不注入也不崩。
@Observable
public final class SessionsServices {
    /// 拉一次信箱（冷启动/前台时）。
    public var refreshFeedback: () async -> Void
    /// 未读数。
    public var feedbackUnreadCount: () -> Int
    /// 信箱页内容（AnyView 包装）。
    public var feedbackView: () -> AnyView

    public init(
        refreshFeedback: @escaping () async -> Void = {},
        feedbackUnreadCount: @escaping () -> Int = { 0 },
        feedbackView: @escaping () -> AnyView = { AnyView(EmptyView()) }
    ) {
        self.refreshFeedback = refreshFeedback
        self.feedbackUnreadCount = feedbackUnreadCount
        self.feedbackView = feedbackView
    }
}

public struct SessionListView: View {
    @Environment(\.openURL) private var openURL
    /// iPad 专场适配是否生效（M3）：当前会话高亮、快捷键、指针都只挂在它下面。
    @Environment(\.dshPadAdaptation) private var padAdaptation
    /// 场景级快捷键的派发者（M9）。它只投事件，动作仍由这里执行。
    @Environment(PadCommandRouter.self) private var padCommands
    @Environment(SessionsServices.self) private var services
    @Environment(ConnectionEnv.self) private var store
    @Environment(HostEventHub.self) private var hub
    @Environment(UpdateChecker.self) private var updates
    @Bindable public var model: SessionListModel
    public var onOpenConnections: () -> Void
    public var onOpenSettings: () -> Void
    /// Called with a freshly created session's id so the caller can open it.
    public var onOpenSession: (String) -> Void = { _ in }

    /// `openFeedbackOnAppear`：`-DSHOpenScreen feedback` 的自动化入口（030），
    /// 让收件箱这条链路可以被无人值守地截图验证。生产启动恒为 false。
    public init(model: SessionListModel, onOpenConnections: @escaping () -> Void,
                onOpenSettings: @escaping () -> Void,
                onOpenSession: @escaping (String) -> Void = { _ in },
                openFeedbackOnAppear: Bool = false) {
        self.model = model
        self.onOpenConnections = onOpenConnections
        self.onOpenSettings = onOpenSettings
        self.onOpenSession = onOpenSession
        self.openFeedbackOnAppear = openFeedbackOnAppear
    }

    public var openFeedbackOnAppear: Bool = false

    @State private var isLooseExpanded = false
    @State private var isArchivedExpanded = false
    @State private var isCreatingSession = false
    /// 反馈记录页那张 sheet。
    @State private var isShowingFeedback = false
    /// 018：活动名单的应用级适配层（同一份名单同时供列表与聊天面板读）。
    @MainActor private var activity: ActivityModel { .shared }
    /// The session just archived, so the swipe can be taken back.
    @State private var justArchived: SessionSummary?
    @State private var archiveFailure: String?

    public var body: some View {
        @Bindable var model = model

        VStack(spacing: 0) {
            header
            Hairline()
            content
        }
        .background(DSHTheme.background)
        .safeAreaInset(edge: .top, spacing: 0) {
            // 必须套一个容器：`safeAreaInset` 把闭包当**单个**视图，写两个兄弟视图
            // 会重叠绘制（实测：提示条压在更新横幅上，两行字叠在一处看不清）。
            VStack(spacing: 0) {
                if let published = updates.available {
                    UpdateBanner(published: published) {
                        if let url = URL(string: published.installPage) { openURL(url) }
                    }
                }
                if store.showsClientUpdateNotice {
                    ClientUpdateBanner(required: store.minClientBuild ?? "") {
                        if let url = URL(string: "https://testflight.apple.com/join/tHKQsbCk") { openURL(url) }
                    }
                }
                // 提示，不是故障：连接已经建立，旧连接器照常可用，只是能力少一些。
                // 所以用中性的底色、不阻断、可以关掉，关掉后按 profile 记住。
                if store.showsOutdatedConnectorNotice {
                    OutdatedConnectorBanner(
                        reported: store.connectorVersion ?? "",
                        baseline: ConnectorBaseline.minVersion
                    ) {
                        store.dismissOutdatedConnectorNotice()
                    }
                }
            }
        }
        // 不等连接：离线冷启动也要先把上次的列表画出来（否则就是空白+转圈）。
        .task { model.loadCachedList() }
        // 反馈未读：冷启动不会触发 `ScenePhase` 变化事件，所以列表出现时就拉一次（SC-003）。
        .task { await services.refreshFeedback() }
        .task {
            // 030：自动化钩子——打开记录页（收件箱）。
            guard openFeedbackOnAppear else { return }
            isShowingFeedback = true
        }
        // 待答集合的唯一来源是 `$events` 的 waterfall（host 的会话摘要里没有这个
        // 信息：等回答时它照样报 running）。把它同步进 model，行状态与计数才看得见它；
        // hub 是 @Observable，这里读一下就等于订阅了变化。
        .task(id: hub.pending.map(\.sessionId)) {
            model.waitingSessionIds = Set(hub.pending.map(\.sessionId))
        }
        // 宿主实时状态：`$events` 的 status/activity/added/removed 直接更新列表，
        // 不靠进页面或下拉才刷新（2026-10-26：桌面已结束、手机列表仍显示运行中）。
        // 宿主 API（非本机事件路径）新建/归档的会话不一定有 `api-session/added`；
        // 列表可见时低频对账一次，事件仍是主路径。20 秒只读 digest，开销可忽略。
        .task {
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(20))
                guard !Task.isCancelled else { return }
                await model.refresh()
            }
        }
        // 活动状态（后台任务/子智能体/运行点）每次变化都重算列表；
        // 行内 snapshot 仍各自读，但父视图不依赖它，单靠行内读不足以及时刷新。
        .onChange(of: activity.revision) { _, _ in }
        .searchable(text: $model.searchText, placement: .navigationBarDrawer(displayMode: .always), prompt: "搜索会话")
        .refreshable { await model.refresh() }
        .alert("归档失败", isPresented: Binding(
            get: { archiveFailure != nil },
            set: { if !$0 { archiveFailure = nil } }
        )) {
            Button("好", role: .cancel) { archiveFailure = nil }
        } message: {
            Text(archiveFailure ?? "")
        }
        .sheet(isPresented: $isCreatingSession) {
            NewSessionView(model: model, store: store) { sessionId in
                // A session is created inside a workspace, so it lands in that
                // directory's group. This stays as the fallback for a host that
                // hands back a session no workspace accounts for: unfolding the
                // bucket is what makes such a row visible at all.
                if model.loose.contains(where: { $0.sessionId == sessionId }) {
                    isLooseExpanded = true
                }
                onOpenSession(sessionId)
            }
        }
        .dshSurface(isPresented: $isShowingFeedback) {
            services.feedbackView()
        }
        // 场景命令的消费者（M9）：本轮菜单里只有 ⌘N，所以这里也只有一件事——
        // 打开新建会话，动作与点工具栏那支笔完全一样。iPhone 上 `padAdaptation` 恒 false。
        .onChange(of: padCommands.sequence) { _, _ in
            guard padAdaptation else { return }
            isCreatingSession = true
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if let archived = justArchived { archivedNotice(archived) }
        }
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button(action: onOpenConnections) {
                    ConnectionStatusButton(store: store)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("连接管理")
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button(action: onOpenSettings) {
                    Image(systemName: "gearshape")
                }
                .accessibilityLabel("设置")
            }
            // 反馈入口就放在设置按钮旁边：用户找"哪里能提意见"时，第一反应是看这一排图标。
            // 2026-10-12 起不再跳 GitHub 表单，而是在 App 内打开记录页；有新回信或通知时
            // 图标右上角带未读数，看过之后归零（FR-011）。
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    isShowingFeedback = true
                } label: {
                    Image(systemName: "text.bubble")
                        .overlay(alignment: .topTrailing) {
                            if services.feedbackUnreadCount() > 0 {
                                Text(unreadBadgeText)
                                    .font(DSHTheme.Typography.micro)
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 3)
                                    .frame(minWidth: 14, minHeight: 14)
                                    .background(DSHTheme.attention, in: Capsule())
                                    .offset(x: 8, y: -6)
                                    // 用例要断言"有未读 / 已读完"，给它一个稳定标识
                                    // （`test/cases/current/43-回信与未读角标.steps`）。
                                    .accessibilityIdentifier("feedback.badge")
                            }
                        }
                }
                .accessibilityLabel(String(localized: "信件"))
                .accessibilityIdentifier("session.feedback")
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    isCreatingSession = true
                } label: {
                    Image(systemName: "square.and.pencil")
                }
                .accessibilityLabel("新建会话")
                .accessibilityIdentifier("session.new")
            }
        }
    }

    // MARK: - Header

    /// 角标上的数字：超过两位数显示 `99+`。没数字就没角标（`unreadCount == 0` 时不占位）。
    private var unreadBadgeText: String {
        let count = services.feedbackUnreadCount()
        return count > 99 ? "99+" : "\(count)"
    }

    private var header: some View {
        HStack(spacing: DSHTheme.Spacing.tight) {
            VStack(alignment: .leading, spacing: 1) {
                Text("会话")
                    .font(DSHTheme.Typography.title)
                    .foregroundStyle(DSHTheme.labelPrimary)
                Text(statusLine)
                    .font(DSHTheme.Typography.caption)
                    .foregroundStyle(DSHTheme.labelTertiary)
            }
            Spacer(minLength: 0)
            HStack(spacing: DSHTheme.Spacing.hairline) {
                // 顶部只统计正式会话（SR-02.15）：未分组会话的待答留在折叠桶头部，
                // 不把列表顶部的数放大。子会话与已归档本就不在 `waitingCount` 里。
                if model.headlineWaitingCount > 0 {
                    Badge(text: String(localized: "\(model.headlineWaitingCount) 等你回应"), tone: .attention)
                        // 用例断言「未分组待答不进顶部」时要有稳定标识。
                        .accessibilityIdentifier("session.list.waiting")
                }
                if model.runningCount > 0 {
                    Badge(text: String(localized: "\(model.runningCount) 运行中"), tone: .brand)
                }
                if model.ungroupedRunningCount > 0 {
                    Badge(text: String(localized: "未分组 \(model.ungroupedRunningCount)"), tone: .neutral)
                }
            }
        }
        .padding(.horizontal, DSHTheme.Spacing.loose)
        .padding(.vertical, DSHTheme.Spacing.tight)
    }

    private var statusLine: String {
        switch store.state {
        case .connected:
            // What is actually on screen. Counting the folded ungrouped bucket
            // made this disagree with the list — and with the desktop, whose
            // sidebar shows the same workspaces.
            let count = model.groups.reduce(0) { $0 + $1.sessions.count }
            if model.isUsingFallbackGrouping {
                // Say so rather than looking correct: directory grouping is not
                // the desktop's grouping, and a silent fallback once hid a real
                // defect behind something that looked right.
                return String(localized: "\(count) 个会话 · 工作区未加载，暂按目录分组")
            }
            // 屏幕上是缓存时把话说明白：列表能用，但它不是"现在"。
            return model.isShowingSnapshot
                ? String(localized: "\(count) 个会话 · 显示上次数据")
                : String(localized: "\(count) 个会话")
        case .connecting(let message):
            return model.isShowingSnapshot ? String(localized: "\(message) · 显示上次数据") : message
        case .failed(let message):
            return model.isShowingSnapshot ? String(localized: "\(message) · 显示上次数据") : message
        case .disconnected:
            return model.isShowingSnapshot ? String(localized: "未连接 · 显示上次数据") : String(localized: "未连接")
        }
    }

    // MARK: - Content

    @ViewBuilder
    private var content: some View {
        switch model.phase {
        case .loading where model.groups.isEmpty && model.loose.isEmpty:
            ProgressView()
                .controlSize(.small)
                .frame(maxWidth: .infinity, maxHeight: .infinity)

        case .failed(let message) where model.groups.isEmpty && model.loose.isEmpty:
            ErrorStateView(message: message) {
                Task { await model.refresh() }
            }

        default:
            if model.isEmpty {
                EmptyStateView(
                    icon: "tray",
                    title: model.searchText.isEmpty ? "还没有会话" : "没有匹配的会话",
                    message: model.searchText.isEmpty
                        ? "在电脑端开始一个会话，它会立刻出现在这里。"
                        : "换一个关键词试试。"
                )
            } else {
                list
            }
        }
    }

    private var list: some View {
        List {
            ForEach(model.groups) { group in
                Section {
                    ForEach(group.sessions) { session in
                        // Subagent transcripts are no longer listed: the chip
                        // ("👥 3") told nobody anything, and opening one led to
                        // an audit trail with no action to take on it.
                        parentRow(session: session)
                    }
                } header: {
                    WorkspaceHeader(title: group.title, path: group.path, home: store.hostHome)
                }
            }

            if !model.loose.isEmpty {
                Section {
                    if isLooseExpanded {
                        ForEach(model.loose) { session in
                            childRow(session, archivable: true)
                        }
                    }
                } header: {
                    LooseHeader(
                        count: model.loose.count,
                        running: model.ungroupedRunningCount,
                        waiting: model.ungroupedWaitingCount,
                        isExpanded: $isLooseExpanded
                    )
                }
            }

            // Archived sessions get a home of their own. Hiding them for good
            // is how "tidy up old sessions" turns into "lose old sessions": the
            // host keeps them and still lists them, so the phone keeps them
            // reachable, one line until asked for.
            if !model.archivedSessions.isEmpty {
                Section {
                    if isArchivedExpanded {
                        ForEach(model.archivedSessions) { session in
                            archivedRow(session)
                        }
                    }
                } header: {
                    ArchivedHeader(
                        count: model.archivedSessions.count,
                        isExpanded: $isArchivedExpanded
                    )
                } footer: {
                    if isArchivedExpanded {
                        // This DSH version has no un-archive call, so say what
                        // the phone can do rather than offering a button that
                        // would do nothing.
                        Text("归档的会话仍可打开查看；此版本的 DSH 没有取消归档的接口。")
                            .font(DSHTheme.Typography.micro)
                            .foregroundStyle(DSHTheme.labelTertiary)
                    }
                }
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .environment(\.defaultMinListRowHeight, 0)
        .accessibilityIdentifier("session.list")
    }

    // MARK: - Actions

    /// Files a session away, with a way back.
    ///
    /// Archiving is the phone's answer to a list that only grows: old sessions
    /// stay in the host's history but stop competing with current work.
    /// `$events` → 列表：运行态/活动时间即时更新，增删与错误才重拉整表。
    private func archive(_ session: SessionSummary) {
        Task {
            let ok = await model.setArchived(true, sessionId: session.sessionId)
            if ok {
                justArchived = session
                // Long enough to notice, short enough not to be in the way.
                try? await Task.sleep(for: .seconds(6))
                if justArchived?.sessionId == session.sessionId { justArchived = nil }
            } else if let failure = model.archiveError {
                archiveFailure = failure
            }
        }
    }

    /// Says what happened and how to get it back.
    ///
    /// No undo button: the host's `workspace/archiveSession` is one-way (it
    /// accepts `archived: false` and ignores it, and there is no unarchive
    /// method), so a button here would be a lie. Nothing is deleted — the
    /// session is only taken out of the workspace surfaces, and the desktop
    /// client can put it back.
    private func archivedNotice(_ session: SessionSummary) -> some View {
        HStack(spacing: DSHTheme.Spacing.tight) {
            Text("已归档「\(session.displayTitle)」")
                .font(DSHTheme.Typography.caption)
                .foregroundStyle(DSHTheme.labelPrimary)
                .lineLimit(1)
                // Identifiers do not stay put when set on a container: SwiftUI
                // pushes them down to the children, which overwrote the undo
                // button's own id and made it unaddressable.
                .accessibilityIdentifier("session.archive.banner")
            Spacer(minLength: 0)
            Text("可在电脑端找回")
                .font(DSHTheme.Typography.micro)
                .foregroundStyle(DSHTheme.labelTertiary)
                .accessibilityIdentifier("session.archive.hint")
        }
        .padding(.horizontal, DSHTheme.Spacing.loose)
        .padding(.vertical, DSHTheme.Spacing.tight)
        .background(DSHTheme.layer1)
        .overlay(alignment: .top) { Hairline() }
    }

    // MARK: - Rows

    /// A session the user might be working on, with its subagent count.
    ///
    /// The disclosure is a separate tap target from the row itself, so opening
    /// the session and unfolding its subagents never fight over one gesture.
    /// 当前会话是不是这一行（M8 §13.7）。判定只有一处：`SessionListModel.currentSessionId`
    /// 是"现在开着哪个会话"的唯一所有者，这里不新增选中态字段。
    private func isCurrentSession(_ session: SessionSummary) -> Bool {
        padAdaptation && model.currentSessionId == session.sessionId
    }

    private func parentRow(session: SessionSummary) -> some View {
        HStack(spacing: DSHTheme.Spacing.hairline) {
            // 用 Button 而不是 NavigationLink：List 会给 NavigationLink 自动加一个
            // 浅灰「›」配件，行尾还多一截留白（owner 2026-10-17：这个箭头没有意义）。
            // 跳转仍走装配层注入的 `onOpenSession`，与新建会话后打开是同一条路径。
            Button {
                onOpenSession(session.sessionId)
            } label: {
                SessionRow(session: session, rowState: model.state(of: session),
                           home: store.hostHome,
                           isJustCreated: session.sessionId == model.lastCreatedSessionId,
                           isUnsynced: model.pendingState(for: session.sessionId) == .unsynced,
                           localTitle: model.pendingTitle(for: session.sessionId),
                           activityOverride: activity.snapshot(sessionId: session.sessionId),
                           activityRevision: activity.revision,
                           isFormal: model.isFormalSession(session.sessionId),
                           isCurrent: isCurrentSession(session))
            }
            .buttonStyle(.plain)
            // 首个会话行真的画出来了 → 记一条 `app.first-render`（一次拨号一条）。
            // 用行的 onAppear 而不是"状态机已连接"：后者与握手只差 2 ms，不等于画面画完。
            .onAppear { Task { await store.noteFirstRender() } }
            .accessibilityIdentifier(session.sessionId == model.lastCreatedSessionId
                                     ? "session.row.created"
                                     : "session.row.\(session.sessionId)")
            .swipeActions(edge: .trailing) {
                Button {
                    archive(session)
                } label: {
                    Label("归档", systemImage: "archivebox")
                }
                .tint(DSHTheme.brand)
                .accessibilityIdentifier("session.archive.\(session.sessionId)")
            }

        }
        // iPad 宽屏：指针悬停高亮 + 右键「归档」（M10）。走的是同一个 `archive(_:)`，
        // 与滑动归档同一条路径。非 pad 时这个 modifier 什么都不做。
        .dshRowPointer {
            Button(role: .destructive) {
                archive(session)
            } label: {
                Label("归档", systemImage: "archivebox")
            }
        }
        .listRowInsets(EdgeInsets(top: 2, leading: 10, bottom: 2, trailing: 10))
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
    }


    /// A row inside the archived section: readable, and marked as archived.
    private func archivedRow(_ session: SessionSummary) -> some View {
        NavigationLink(value: session.sessionId) {
            SessionRow(session: session, rowState: model.state(of: session),
                       home: store.hostHome, isChild: true,
                       isCurrent: isCurrentSession(session))
        }
        .buttonStyle(.plain)
        // 子会话行也是"内容画出来"的一种（同一处语义的两条渲染路径，都要覆盖）。
        .onAppear { Task { await store.noteFirstRender() } }
        // 归档行只要悬停高亮，不要菜单（M10）。
        .dshRowPointer { EmptyView() }
        .listRowInsets(EdgeInsets(top: 1, leading: 10, bottom: 1, trailing: 10))
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
        .accessibilityIdentifier("session.archived.row.\(session.sessionId)")
    }

    /// A subagent row, or a session shown inside the collapsed reference group.
    ///
    /// `archivable` separates the two: a loose session is exactly the old work
    /// this list needs tidying of, while a subagent row belongs to its parent
    /// and is not the user's to file away.
    private func childRow(_ session: SessionSummary, archivable: Bool = false) -> some View {
        NavigationLink(value: session.sessionId) {
            SessionRow(session: session, rowState: model.state(of: session),
                       home: store.hostHome, isChild: true,
                       isJustCreated: session.sessionId == model.lastCreatedSessionId,
                       activityOverride: activity.snapshot(sessionId: session.sessionId),
                       activityRevision: activity.revision,
                       isFormal: model.isFormalSession(session.sessionId),
                       isCurrent: isCurrentSession(session))
        }
        .buttonStyle(.plain)
        // 子会话行也是"内容画出来"的一种（同一处语义的两条渲染路径，都要覆盖）。
        .onAppear { Task { await store.noteFirstRender() } }
        // 子会话行只要悬停高亮，不要菜单（M10）。
        .dshRowPointer { EmptyView() }
        .listRowInsets(EdgeInsets(top: 1, leading: 10, bottom: 1, trailing: 10))
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
        .accessibilityIdentifier(session.sessionId == model.lastCreatedSessionId
                                 ? "session.row.created"
                                 : "session.row.\(session.sessionId)")
        // A swipe reveals the button; it does not archive by itself. Filing
        // something away should take two deliberate gestures, not one long one.
        .swipeActions(edge: .trailing) {
            if archivable {
                Button {
                    archive(session)
                } label: {
                    Label("归档", systemImage: "archivebox")
                }
                .tint(DSHTheme.brand)
                .accessibilityIdentifier("session.archive.\(session.sessionId)")
            }
        }
    }
}

// MARK: - Section headers

/// The collapsed home for archived sessions.
///
/// Same shape as the ungrouped header: one line until asked for. It exists so
/// archiving reads as "put away" rather than "gone" — the sessions are still
/// there, still openable, and say so.
private struct ArchivedHeader: View {
    let count: Int
    @Binding var isExpanded: Bool

    public var body: some View {
        Button {
            withAnimation(.snappy(duration: 0.18)) { isExpanded.toggle() }
        } label: {
            HStack(spacing: DSHTheme.Spacing.hairline) {
                Image(systemName: isExpanded ? "chevron.down" : "chevron.right")
                    .font(.system(size: 9, weight: .semibold))
                Image(systemName: "archivebox")
                    .font(.system(size: 10, weight: .medium))
                Text("已归档")
                    .font(DSHTheme.Typography.micro)
                Text("\(count)")
                    .font(DSHTheme.Typography.micro)
                    .foregroundStyle(DSHTheme.labelDimmed)
                Spacer(minLength: 0)
            }
            .foregroundStyle(DSHTheme.labelTertiary)
            .textCase(nil)
            .padding(.top, DSHTheme.Spacing.tight)
            .padding(.horizontal, DSHTheme.Spacing.loose)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("session.archived")
        .accessibilityLabel(isExpanded ? "收起已归档 \(count) 个会话" : "展开已归档 \(count) 个会话")
    }
}

/// A workspace heading, matching the desktop sidebar's group label.
private struct WorkspaceHeader: View {
    let title: String
    let path: String
    let home: String?

    public var body: some View {
        HStack(spacing: DSHTheme.Spacing.hairline) {
            Image(systemName: "folder")
                .font(.system(size: 10, weight: .medium))
                .foregroundStyle(DSHTheme.labelTertiary)
            Text(title)
                .font(DSHTheme.Typography.micro)
                .foregroundStyle(DSHTheme.labelTertiary)
                .lineLimit(1)
                // The identifier rides the visible label: an identifier on the
                // combined header container never reached the tree (the same
                // lesson as the row's state labels).
                .accessibilityIdentifier("session.group.\(title)")
            Spacer(minLength: 0)
        }
        .textCase(nil)
        .padding(.top, DSHTheme.Spacing.tight)
        .padding(.horizontal, DSHTheme.Spacing.loose)
        // A plain section header is decoration to the accessibility tree, which
        // is why the first version of TC-MOB-26 could not find a group at all.
        // Combined into one element so a run can name it and compare positions.
        .accessibilityElement(children: .combine)
        .accessibilityLabel("工作区 \(PathFormat.short(path, home: home))")
    }
}

/// The collapsed home for sessions that are not part of a workspace.
///
/// These are rarely what the user is looking for, so they cost one line until
/// asked for, instead of a screenful of rows competing with live work.
private struct LooseHeader: View {
    let count: Int
    /// Running sessions inside the bucket, so folding it cannot hide them.
    let running: Int
    /// Sessions inside the bucket that are waiting on the user — folding those
    /// away would hide the one thing the list exists to surface.
    var waiting: Int = 0
    @Binding var isExpanded: Bool

    public var body: some View {
        Button {
            withAnimation(.snappy(duration: 0.18)) { isExpanded.toggle() }
        } label: {
            HStack(spacing: DSHTheme.Spacing.hairline) {
                Image(systemName: isExpanded ? "chevron.down" : "chevron.right")
                    .font(.system(size: 9, weight: .semibold))
                Image(systemName: "tray")
                    .font(.system(size: 10, weight: .medium))
                Text("未分组")
                    .font(DSHTheme.Typography.micro)
                Text("\(count)")
                    .font(DSHTheme.Typography.micro)
                    .foregroundStyle(DSHTheme.labelDimmed)
                if waiting > 0 {
                    Badge(text: String(localized: "\(waiting) 等你回应"), tone: .attention)
                }
                if running > 0 {
                    Badge(text: String(localized: "\(running) 运行中"), tone: .brand)
                }
                Spacer(minLength: 0)
            }
            .foregroundStyle(DSHTheme.labelTertiary)
            .textCase(nil)
            .padding(.top, DSHTheme.Spacing.tight)
            .padding(.horizontal, DSHTheme.Spacing.loose)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("session.ungrouped")
        .accessibilityLabel(isExpanded ? "收起未分组 \(count) 个会话" : "展开未分组 \(count) 个会话")
    }
}

// MARK: - Session row

/// Marks the session the app just created, so it can be told apart from the
/// other untitled rows.
public struct CreatedBadge: View {
    public var body: some View {
        Text("刚创建")
            .font(DSHTheme.Typography.micro)
            .foregroundStyle(DSHTheme.brand)
            .padding(.horizontal, 6)
            .padding(.vertical, 1)
            .background(DSHTheme.brandSubtle, in: Capsule())
    }
}

/// One session row: what it is, when it last moved, and how much it has cost.
///
/// The model name and full path deliberately do not appear here — both are
/// available on the session itself, where they are relevant, and repeating them
/// on every row is what made the list feel dense.
public struct SessionRow: View {
    let session: SessionSummary
    /// What the leading dot says. Passed in rather than read from the model:
    /// the row is a pure view, and the model needs the phone's own view-log to
    /// answer it.
    var rowState: SessionRowState = .finishedSeen
    let home: String?
    var isChild: Bool = false
    /// Whether this is the session the app just created in this run.
    var isJustCreated: Bool = false
    /// 本地已创建、但宿主列表还没确认：可打开，但不冒充宿主事实。
    var isUnsynced: Bool = false
    /// 占位行的本地标题（宿主标题事件带来的），优先于目录占位名。
    var localTitle: String?
    /// 018：活动快照（`ActivityStore.snapshot` 的产物）。能力位缺失时是 nil，
    /// 此时右侧计数与 `isBusy` 扩展的「运行中」都不出现。
    var activityOverride: SessionActivity?
    /// 活动状态版本：父视图传入，保证任务/子智能体变化时行一定重算
    ///（仅靠行内读 Observable，SwiftUI 可能因输入不变跳过子视图更新）。
    var activityRevision: Int = 0
    /// 非正式会话（子智能体/未分组/已归档）不显示运行/等待/任务计数。
    var isFormal: Bool = true
    /// 是不是当前正开在详情列的那个会话（M8 §13.7）。
    ///
    /// 用**描边**而不是整行填色：填色已经被「该你回应」占用了（`brandSubtle` 底 + 3pt 左条），
    /// 同一套视觉不能有两个意思。默认 false —— iPhone 不传，行为与今天一致。
    var isCurrent: Bool = false

    /// 行自己读活动状态：把快照当参数传时，列表父视图不重算，行永远停在旧值
    ///（2026-10-26：面板已有后台任务、列表行没有）。读在行 body 里才会随
    /// `ActivityModel` 的 Observable 变化刷新。
    private var activity: SessionActivity? {
        _ = activityRevision
        guard isFormal else { return nil }
        return activityOverride ?? ActivityModel.shared.snapshot(sessionId: session.sessionId)
    }

    private var projections: SessionProjectionValues? { session.projections?.values }

    /// 行状态是否算「运行中」：轮次 ∪ 后台任务 ∪ 子智能体（判定在 DSHKit）。
    private var isBusy: Bool { activity?.isBusy == true }
    private var showsActivityCounts: Bool {
        isBusy && rowState != .waitingForYou && (agents > 0 || jobs > 0)
    }
    private var agents: Int { activity?.counts.agents ?? 0 }
    private var jobs: Int { activity?.counts.jobs ?? 0 }

    public var body: some View {
        HStack(spacing: DSHTheme.Spacing.tight) {
            if isChild {
                // An elbow keeps the parent/child relationship legible without
                // spending horizontal space on a disclosure control.
                Image(systemName: "arrow.turn.down.right")
                    .font(.system(size: 9, weight: .medium))
                    .foregroundStyle(DSHTheme.labelDimmed)
                    .frame(width: 10)
            }

            // A read session draws nothing, but still reserves the dot's width:
            // without the spacer every title in the list shifts by 8pt when a
            // row is read.
            //
            // 待答和运行中共用这个圆点，区分交给整行底色与左侧竖条（见行底那两处）：
            // 圆点只负责"这一行有状态"，脉冲与否才是"它在不在动"。
            Group {
                if rowState == .finishedSeen && !isBusy {
                    Color.clear
                } else {
                    // 只有真在跑的才脉冲：等用户回应的那个是不动的。
                    StatusDot(
                        level: statusLevel,
                        animated: rowState != .waitingForYou
                            && (isBusy || (session.running && rowState == .running))
                    )
                }
            }
            .frame(width: 8, height: 8)

            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: DSHTheme.Spacing.hairline) {
                    Text(localTitle ?? session.displayTitle)
                        .font(DSHTheme.Typography.bodyStrong)
                        .foregroundStyle(session.blank ? DSHTheme.labelTertiary : DSHTheme.labelPrimary)
                        .lineLimit(1)
                    if isJustCreated {
                        CreatedBadge()
                    }
                    if isUnsynced {
                        Badge(text: "未同步", tone: .attention)
                            .accessibilityIdentifier("session.state.unsynced")
                    }
                }

                HStack(spacing: DSHTheme.Spacing.hairline) {
                    if rowState == .waitingForYou {
                        // 灰色小字容易被扫过去，而这一条是"你不回答它就不动"，
                        // 所以用徽标把它从"运行中"里拎出来。
                        Badge(text: "等你回应", tone: .attention)
                            // 与其它状态同一个命名法（session.state.<rawValue>），
                            // 用例断言用的是 model.stateIdentifier(of:)。
                            .accessibilityIdentifier("session.state.\(rowState.rawValue)")
                        Text("·")
                            .font(DSHTheme.Typography.micro)
                            .foregroundStyle(DSHTheme.labelDimmed)
                    } else if session.running || isBusy {
                        Text("运行中")
                            .font(DSHTheme.Typography.micro)
                            .foregroundStyle(DSHTheme.brand)
                            // The identifier rides the visible label, not the
                            // dot: StatusDot is accessibility-hidden, so an id
                            // on it never reaches the tree.
                            .accessibilityIdentifier("session.state.running")
                        Text("·")
                            .font(DSHTheme.Typography.micro)
                            .foregroundStyle(DSHTheme.labelDimmed)
                    } else if rowState == .finishedUnseen {
                        Text("已完成")
                            .font(DSHTheme.Typography.micro)
                            .foregroundStyle(DSHTheme.success)
                            .accessibilityIdentifier("session.state.finishedUnseen")
                        Text("·")
                            .font(DSHTheme.Typography.micro)
                            .foregroundStyle(DSHTheme.labelDimmed)
                    }
                    Text(RelativeTime.string(from: session.updatedAtDate))
                        .font(DSHTheme.Typography.micro)
                        .foregroundStyle(DSHTheme.labelTertiary)
                    if let tokens = projections?.tokenUsage?.totalTokens, tokens > 0 {
                        Text("·")
                            .font(DSHTheme.Typography.micro)
                            .foregroundStyle(DSHTheme.labelDimmed)
                        Text(TokenFormat.compact(tokens))
                            .font(DSHTheme.Typography.micro)
                            .foregroundStyle(DSHTheme.labelTertiary)
                            .monospacedDigit()
                    }
                }
            }

            Spacer(minLength: DSHTheme.Spacing.hairline)

            // 018 §1：行内右侧两行右对齐蓝字（为 0 的那行不存在）。
            // 文案不变、位置在行尾；顶部计数不动。
            if showsActivityCounts {
                VStack(alignment: .trailing, spacing: 1) {
                    if agents > 0 {
                        Text("\(agents) 智能体")
                            .font(DSHTheme.Typography.micro)
                            // owner 2026-10-17：这行是"备注"，不是状态；蓝色太抢眼，用三级灰。
                            .foregroundStyle(DSHTheme.labelTertiary)
                            .monospacedDigit()
                            .accessibilityIdentifier("session.activity.agents")
                    }
                    if jobs > 0 {
                        Text("\(jobs) 后台任务")
                            .font(DSHTheme.Typography.micro)
                            .foregroundStyle(DSHTheme.labelTertiary)
                            .monospacedDigit()
                            .accessibilityIdentifier("session.activity.jobs")
                    }
                }
                .multilineTextAlignment(.trailing)
                .fixedSize(horizontal: true, vertical: false)
            }

            if let fraction = projections?.contextPressure?.fraction, fraction > 0.75 {
                // Only surfaces when context is actually getting tight, so the
                // row stays quiet in the common case. Small text rather than the
                // 34pt bar this used to be: nobody could tell what a bare bar
                // next to a session meant, and "上下文 82%" says it in one line.
                Text("上下文 \(Int((fraction * 100).rounded()))%")
                    .font(DSHTheme.Typography.micro)
                    // Always tertiary: the dot is the row's one coloured
                    // signal, and a second one competes with it.
                    .foregroundStyle(DSHTheme.labelTertiary)
                    .monospacedDigit()
                    .accessibilityIdentifier("session.context")
            }
        }
        .padding(.horizontal, DSHTheme.Spacing.tight)
        .padding(.vertical, 7)
        // 待答那一行整行换底并加一道左侧竖条：与普通行（layer2 灰底）在结构上就不同，
        // 不依赖色相也能一眼扫出来。蓝色沿用 App 里"该你动作"的语义（琥珀留给出错）。
        .background(
            RoundedRectangle(cornerRadius: DSHTheme.Radius.medium, style: .continuous)
                .fill(rowState == .waitingForYou ? DSHTheme.brandSubtle : DSHTheme.layer2)
        )
        .overlay(alignment: .leading) {
            if rowState == .waitingForYou {
                Capsule(style: .continuous)
                    .fill(DSHTheme.brand)
                    .frame(width: 3)
                    .padding(.vertical, 7)
            }
        }
        // 当前会话的标记（M8 §13.7）：1.5pt 品牌色描边，与上一种（填色 + 左条）结构不同，
        // 不看色相也能区分。`isCurrent` 为假时这一层完全不构造。
        .overlay {
            if isCurrent {
                RoundedRectangle(cornerRadius: DSHTheme.Radius.medium, style: .continuous)
                    .stroke(DSHTheme.brand.opacity(0.55), lineWidth: 1.5)
            }
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private var statusLevel: StatusDot.Level {
        // 等待回应的整行样式优先：即使这一行同时还有后台在跑，也不把它画成"在动"。
        if isBusy, rowState != .waitingForYou { return .busy }
        switch rowState {
        case .waitingForYou: return .attention
        case .running: return .busy
        case .finishedUnseen: return .unseen
        case .finishedSeen: return .ok
        case .blank: return .idle
        }
    }
}

// MARK: - Connection status

/// The toolbar button that shows link health and opens the connection sheet.
public struct ConnectionStatusButton: View {
    let store: ConnectionEnv

    public var body: some View {
        HStack(spacing: DSHTheme.Spacing.hairline) {
            StatusDot(level: level, size: 7, animated: isBusy)
            Text(label)
                .font(DSHTheme.Typography.micro)
                .foregroundStyle(DSHTheme.labelSecondary)
                .lineLimit(1)
                // The navigation bar squeezes leading items; without this the
                // status label truncates to a single character.
                .fixedSize()
        }
        .accessibilityLabel("连接状态：\(label)")
    }

    private var isBusy: Bool {
        if case .connecting = store.state { return true }
        return false
    }

    private var level: StatusDot.Level {
        switch store.state {
        case .connected: return .ok
        case .connecting: return .busy
        case .failed: return .error
        case .disconnected: return .idle
        }
    }

    private var label: String {
        switch store.state {
        case .connected: return String(localized: "已连接")
        case .connecting: return String(localized: "连接中…")
        case .failed: return String(localized: "连接失败")
        case .disconnected: return String(localized: "未连接")
        }
    }
}


/// A one-line notice that a newer build is published.
///
/// The computer's connector is behind the version this app was built against.
///
/// Deliberately **not** a red/yellow warning: nothing is broken and the user's
/// session works. It is a nudge they can dismiss, and dismissing it sticks per
/// profile until the app's baseline moves past what the connector reported.
private struct OutdatedConnectorBanner: View {
    let reported: String
    let baseline: String
    let onDismiss: () -> Void

    public var body: some View {
        HStack(spacing: DSHTheme.Spacing.tight) {
            Image(systemName: "desktopcomputer")
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(DSHTheme.labelSecondary)
            VStack(alignment: .leading, spacing: 1) {
                Text("电脑端连接器版本偏旧")
                    .font(DSHTheme.Typography.caption)
                    .foregroundStyle(DSHTheme.labelPrimary)
                // 说清「为什么」和「怎么办」：只说"版本旧"用户无从下手。
                Text("当前 \(reported)，建议 ≥\(baseline)；升级电脑上的连接器即可")
                    .font(DSHTheme.Typography.micro)
                    .foregroundStyle(DSHTheme.labelSecondary)
            }
            // 标识放在**文本块**上，不放在整个 HStack 上：给容器加标识会让 SwiftUI
            // 把整条提示合成一个可访问元素，里面的关闭按钮就再也点不到（实测）。
            .accessibilityIdentifier("host.outdated.banner")
            Spacer(minLength: 0)
            Button(action: onDismiss) {
                Image(systemName: "xmark")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(DSHTheme.labelSecondary)
                    .padding(DSHTheme.Spacing.tight)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("host.outdated.dismiss")
            .accessibilityLabel("不再提示")
        }
        .padding(.horizontal, DSHTheme.Spacing.loose)
        .padding(.vertical, DSHTheme.Spacing.tight)
        .background(DSHTheme.labelSecondary.opacity(0.10))
    }
}

/// The connector asks this app build to update before using newer capabilities.
///
/// This is only a prompt: the link stays usable and the user can update through
/// TestFlight from the phone without touching the computer.
private struct ClientUpdateBanner: View {
    let required: String
    let onInstall: () -> Void

    private var current: String {
        Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""
    }

    public var body: some View {
        Button(action: onInstall) {
            HStack(spacing: DSHTheme.Spacing.tight) {
                Image(systemName: "arrow.up.circle.fill")
                    .font(.system(size: 13, weight: .medium))
                VStack(alignment: .leading, spacing: 1) {
                    Text("手机 App 需要更新")
                        .font(DSHTheme.Typography.caption)
                        .foregroundStyle(DSHTheme.labelPrimary)
                    Text("当前 \(current)，需要 \(required) 或更高；点按打开 TestFlight")
                        .font(DSHTheme.Typography.micro)
                        .foregroundStyle(DSHTheme.labelSecondary)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(DSHTheme.labelSecondary)
            }
            .padding(.horizontal, DSHTheme.Spacing.loose)
            .padding(.vertical, DSHTheme.Spacing.tight)
            .background(DSHTheme.labelSecondary.opacity(0.10))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("client.update.banner")
        .accessibilityLabel("手机 App 需要更新")
    }
}

/// Deliberately at the top of the list: this is the one place a user looks
/// every time they open the app, and the update has to be installable from the
/// phone alone.
private struct UpdateBanner: View {
    let published: UpdateChecker.Published
    let onInstall: () -> Void

    public var body: some View {
        Button(action: onInstall) {
            HStack(spacing: DSHTheme.Spacing.tight) {
                Image(systemName: "arrow.down.circle.fill")
                    .font(.system(size: 13, weight: .medium))
                VStack(alignment: .leading, spacing: 1) {
                    Text("有新版本可安装")
                        .font(DSHTheme.Typography.caption)
                        .foregroundStyle(DSHTheme.labelPrimary)
                    Text("当前 \(UpdateChecker.currentBuild) → \(published.build)")
                        .font(DSHTheme.Typography.micro)
                        .foregroundStyle(DSHTheme.labelSecondary)
                }
                Spacer(minLength: 0)
                Text("去更新")
                    .font(DSHTheme.Typography.micro)
                    .foregroundStyle(DSHTheme.brand)
                Image(systemName: "chevron.right")
                    .font(.system(size: 9, weight: .semibold))
                    .foregroundStyle(DSHTheme.brand)
            }
            .padding(.horizontal, DSHTheme.Spacing.loose)
            .padding(.vertical, DSHTheme.Spacing.tight)
            .background(DSHTheme.brand.opacity(0.12))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("update.banner")
        .accessibilityLabel("有新版本 \(published.build)，点此更新")
    }
}
#endif

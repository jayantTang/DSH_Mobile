import Foundation

/// 消息数据层的宿主（spec 009 / 023 的 S4-1：搬进 DSHKit 的数据层能力）。
///
/// 持有进程级唯一的 `MessageStore`（GRDB 磁盘层）与 `MessagePipeline`（内存层枢纽），
/// 列表冷启动叠加、预取瀑布、进会话首帧都从这一个实例取数。网络面（按页拉取）
/// 通过注入的 client 闭包现取，重连换了 carrier 不用重建管道。
///
/// **搬进 DSHKit 时动了什么**：把三处 App 侧依赖改成注入的 `Probes`——
/// 探针落盘（原来是 `ViewportProbe.note`）、故障注入的开关与配额（原来是
/// `PageFailureInjector` / `ProbeVariants`）。逻辑一行没改；App 侧只剩一个
/// 把这几样接起来的工厂（`MessageLayer.withAppProbes()`）。
@MainActor
public final class MessageLayer {

    /// App 侧接进来的探针与故障注入。
    ///
    /// 全部默认关闭：生产构建下这套东西不产生任何行为，也不需要 App 提供实现。
    public struct Probes: Sendable {
        /// 探针落盘（`await`，因为 App 那侧是 `@MainActor`）。
        public typealias Sink = @Sendable (_ kind: String,
                                           _ fields: [String: String],
                                           _ force: Bool) async -> Void
        /// 这一次用户驱动的取页要不要注入失败。
        public var failPageShouldInject: @Sendable () -> Bool
        /// 空回包注入的剩余配额（`-DSHProbeEmptyPage <n>`）。
        public var emptyPageAttempts: Int
        /// 失败注入是否已进入"驱动开始之后"的窗口（`-DSHProbeFailPageOnDrive`）。
        public var failPageArmed: @Sendable () -> Bool
        /// 上行注入失败（`-DSHProbeSendFails`）：让发送走真实的失败分支，
        /// 供 SR-02.18 的删除/重发截图用例造一条真的 failed 行。
        public var sendShouldFail: @Sendable () -> Bool
        public var note: Sink

        public init(failPageShouldInject: @escaping @Sendable () -> Bool = { false },
                    emptyPageAttempts: Int = 0,
                    failPageArmed: @escaping @Sendable () -> Bool = { true },
                    sendShouldFail: @escaping @Sendable () -> Bool = { false },
                    note: @escaping Sink = { _, _, _ in }) {
            self.failPageShouldInject = failPageShouldInject
            self.emptyPageAttempts = emptyPageAttempts
            self.failPageArmed = failPageArmed
            self.sendShouldFail = sendShouldFail
            self.note = note
        }
    }

    /// 拉取/发送失败原因。预取路径对失败一律静默（磁盘只是缓存，取用失败即拉取
    /// 兜底），这里只为让调试日志可读。
    enum FetchFailure: LocalizedError {
        /// 链接未建立：预取整体跳过，不刷日志（tasks T011 的硬要求）。
        case notConnected
        /// 该会话没有注册过拉取地址（不在当前列表里）。
        case noAddress

        var errorDescription: String? {
            // 两种都落到用户能执行的那句话：先确认电脑端 DSH 与连接状态。
            String(localized: "电脑上的连接器不在线，请确认电脑开着 DSH 后再试")
        }
    }

    /// 会话 id → 拉取地址。subagent 会话的地址需要父 id 与 mode，只能从列表行的
    /// `SessionSummary` 推导，所以由列表/会话侧注册。`@Sendable` 的 fetch 闭包不能
    /// 挂 MainActor，地址簿自带锁。
    public final class AddressBook: @unchecked Sendable {
        private var table: [String: SessionAddress] = [:]
        private var cursors: [String: Int] = [:]
        private let lock = NSLock()

        public init() {}

        public func register(_ summaries: [SessionSummary]) {
            lock.lock()
            defer { lock.unlock() }
            for summary in summaries {
                table[summary.sessionId] = summary.address
                if let seq = summary.projections?.asOfSeq { cursors[summary.sessionId] = seq }
            }
        }

        public func address(for sessionId: String) -> SessionAddress? {
            lock.lock()
            defer { lock.unlock() }
            return table[sessionId]
        }

        /// 该会话在列表里的最新 seq；旧 `session/page` 的 `throughSeq` 必须
        /// 落在这里，不能传 `safeMaxBefore`（连接器会答 "past cursor"）。
        public func throughSeq(for sessionId: String) -> Int? {
            lock.lock()
            defer { lock.unlock() }
            return cursors[sessionId]
        }
    }

    public let addresses = AddressBook()
    /// 磁盘层与内存层只在 DSHKit 内部可见；App/Domain 走下面的窄方法。
    private(set) var store: MessageStore?
    private(set) var pipeline: MessagePipeline?
    /// attach 时注入的 client 现取闭包，T024 灌库也要用（重连后自动换 carrier）。
    private var clientProvider: (@Sendable () -> (any ChatHosting)?)?
    /// 从链路能力接入时的现取闭包（能力挂在 MainActor 上，所以要异步取）。
    private var asyncClientProvider: (@Sendable () async -> (any ChatHosting)?)?

    /// 现在该用哪个 client：优先异步 provider（能力接入），否则同步 provider（直接接入）。
    private func currentClient() async -> (any ChatHosting)? {
        if let asyncClientProvider { return await asyncClientProvider() }
        return clientProvider?()
    }
    private let probes: Probes
    /// DEBUG 故障注入：前 N 次**往更早方向**的取页回空包（`-DSHProbeEmptyPage <n>`）。
    /// release 恒 0（`Probes.emptyPageAttempts` 默认 0）。
    private let emptyPages: EmptyPageInjector

    public init(probes: Probes = Probes()) {
        self.probes = probes
        self.emptyPages = EmptyPageInjector(remaining: probes.emptyPageAttempts)
    }

    /// 注册一批会话的拉取地址（列表刷新后、进会话前各喂一次）。
    public func registerAddresses(_ summaries: [SessionSummary]) {
        addresses.register(summaries)
    }

    /// 从链路能力接入（App 侧只持门面：`store.link`）。
    ///
    /// 能力是 `@MainActor` 的，而取页闭包是 `@Sendable` 的，所以这里存一个**异步**现取闭包，
    /// 每次取页时回主线程问一次——重连换了 carrier 也自动跟上。
    public func attach(link: LinkGateway) {
        asyncClientProvider = { @Sendable in await MainActor.run { link.clientValue } }
        attach(client: { nil })
    }

    /// 懒建磁盘层与内存层（各一次，进程级复用）。`client` 每次调用现取：
    /// 未连接时 fetch 抛 `notConnected`，预取方按"跳过"处理。
    /// `storePath`：测试注入临时目录；生产传 nil 走默认路径，行为不变。
    public func attach(client: @escaping @Sendable () -> (any ChatHosting)?,
                       storePath: URL? = nil) {
        clientProvider = client
        if store == nil {
            // 磁盘层建不起来（如存储被拒）时整套 009 叠加自动缺位，
            // 列表/会话都回退到现有行为——不劣于现状。
            store = try? MessageStore(path: storePath)
        }
        guard let store, pipeline == nil else { return }
        let addresses = self.addresses
        // T028：`-DSHProbeFailPage` 重接到 009 链路——包在 PageFetch 外层，
        // 前 N 次取页直接抛错，驱动慢闸场景③（断网缺口失败重试）。
        let emptyPages = self.emptyPages
        let probes = self.probes
        // T026：热窗口按 spec 裁决的 500 条裁剪（US2 期间为避免淘汰后回看
        // 静默丢行临时放宽到 5000；空白带根因——磁盘水合不发 diff——已在
        // SessionPipeline 修复，这里调回预算值）。
        pipeline = MessagePipeline(
            store: store,
            fetchFactory: { ref in
                { range, priority in
                    // T041：空回包注入（`-DSHProbeEmptyPage`）。方向只认热窗口：
                    // 请求区间落在最新 seq 之下（更早方向）才吃配额；往更新方向
                    // 探空是产品语义里的正常形态，不许被打成失败。
                    if await emptyPages.shouldEmpty(page: range,
                                                    hotNewest: emptyPages.hotNewest(for: ref),
                                                    priority: priority) {
                        await probes.note("pager.empty.injected", [
                            "start": String(range.lowerBound), "end": String(range.upperBound),
                        ], true)
                        return SessionPipeline.FetchPage(records: [], hasMore: true, clamped: false)
                    }
                    // 只对用户驱动的取页注入失败：预取/冷启动吃配额会让慢闸
                    // 场景③永远等不到可见失败（007 的 PageFailureInjector 头注）。
                    // failPageArmed：带 -DSHProbeFailPageOnDrive 时再等驱动开始，
                    // 打开阶段的可见取页按竞争拿优先级，会随机吃掉配额（用例 48）。
                    if priority == .userVisible, probes.failPageArmed(),
                       probes.failPageShouldInject() {
                        throw PageFailureInjected()
                    }
                    guard let client = await self.currentClient() else { throw FetchFailure.notConnected }
                    guard let address = addresses.address(for: ref.sessionId) else {
                        throw FetchFailure.noAddress
                    }
                    // 017：每一页都留一条可核诊断——是预取还是读者触发、这次网络花了多久。
                    // SC-001（读者到达前本地已有内容）与 SC-003（预取有界）都靠它判。
                    let started = Date()
                    do {
                        // `before` 是开区间上界：页必须结束在 before-1，正好盖住 range。
                        // `history-window` 是较新连接器的能力；旧连接器没有
                        // `_link/sessionWindow`，直接请求会 404。没有声明时必须
                        // 退回 `session/page`，否则上拉永远停在「加载失败」。
                        let page: SessionPipeline.FetchPage
                        if client.supportsExactHistoryWindow {
                            // 有 v2 能力就统一走概要（`fold: "summary"`），v1 只作回退：
                            // 判据只有 `historyFoldMode` 一处，不再各调用点各判一次
                            // （这里曾经固定 `fold: true`，v2 能力在时仍走 v1 补拉）。
                            let mode = client.historyFoldMode
                            #if DEBUG
                            let probeKind: FoldPerfProbe.Kind = switch mode {
                            case .some(.summary): .summaryPage
                            case .some(.v1): .legacyV1
                            case .some(.none), .none: .historyNone
                            }
                            let probeFold: String? = switch mode {
                            case .some(.summary): "summary"
                            case .some(.v1): "v1"
                            default: nil
                            }
                            FoldPerfProbe.begin(
                                probeKind, fold: probeFold,
                                limit: mode == .summary ? HistoryWindowWire.summaryRangeTurns
                                                        : range.count,
                                maxBytes: 256 * 1024)
                            #endif
                            let value = try await client.historyWindow(HistoryWindowRequest(
                                address: address, before: range.upperBound + 1, through: nil,
                                limit: mode == .summary ? HistoryWindowWire.summaryRangeTurns
                                                         : range.count,
                                maxBytes: 256 * 1024,
                                encoding: client.historyWindowEncoding,
                                fold: mode,
                                // 连接器拒收 `fold:"summary"` + `coverage` 的组合
                                // （gateway/bad-request "fold summary cannot be combined
                                // with roles or coverage"）：v2 页不带覆盖信息。
                                coverage: mode == .summary
                                    ? nil
                                    : (client.historyCoverageEnabled ? true : nil)))
                            // 概要页只下发讲话与概要：覆盖范围用连接器给的整段，
                            // 否则被折掉的 seq 会变成缺口、还会被再取一遍。
                            let covered: ClosedRange<Int>? = mode == .summary
                                ? value.startSeq.flatMap { start in
                                    value.endSeq.map { end in min(start, end)...max(start, end) }
                                }
                                : nil
                            #if DEBUG
                            FoldPerfProbe.finished(
                                probeKind, records: value.records.count,
                                bytes: FoldPerfProbe.payloadBytes(value.records))
                            #endif
                            page = SessionPipeline.FetchPage(
                                records: value.records, hasMore: value.hasMore,
                                clamped: value.clamped ?? false,
                                knownEmpty: value.knownEmpty ?? [],
                                revision: value.revision,
                                coveredRange: covered)
                        } else {
                            let through = addresses.throughSeq(for: ref.sessionId)
                                ?? HistoryWindowRequest.safeMaxBefore
                            let legacy = try await client.sessionPage(SessionPageRequest(
                                address: address,
                                throughSeq: through,
                                beforeSeq: range.upperBound + 1,
                                maxMessages: 20))
                            page = SessionPipeline.FetchPage(
                                records: legacy.records, hasMore: legacy.hasMore, clamped: true)
                        }
                        await Self.noteFetch(probes, priority: priority, range: range,
                                             started: started, records: page.records.count)
                        return page
                    } catch {
                        #if DEBUG
                        let failedKind: FoldPerfProbe.Kind = switch client.historyFoldMode {
                        case .some(.summary): .summaryPage
                        case .some(.v1): .legacyV1
                        case .some(.none), .none: .historyNone
                        }
                        FoldPerfProbe.failed(failedKind, error: error)
                        #endif
                        await Self.noteFetch(probes, priority: priority, range: range,
                                             started: started, records: nil, failure: error)
                        throw error
                    }
                }
            },
            // T022 上行：requestId 就是管道给的 clientId（同一套稳定 UUID，
            // 不并存第二套身份）——host 把它落在 durable 消息的 source.rpcId 上，
            // 确认走下行回流（follow → SessionPipeline → rpcId 命中原地替换），
            // 所以这里受理即返回 nil，不伪造回包。附件发送不走这里（见 ChatModel）。
            sender: { ref, text, clientId, steer in
                // 仅测试注入：让上行失败走真实的 failed 分支（SR-02.18 的截图用例）。
                if probes.sendShouldFail() {
                    throw DSHRPCFailure(code: "link/timeout", message: "发送失败（测试注入）")
                }
                guard let client = await self.currentClient() else { throw FetchFailure.notConnected }
                try await client.prompt(SessionPromptRequest(
                    requestId: clientId.uuidString,
                    sessionId: ref.sessionId,
                    mode: steer ? .steer : .queue,
                    content: [.text(text)]))
                return nil
            },
            // T022 重发去重：崩溃前可能确认了没落库。重发前按 clientId 对服务端
            // 最新页查一次（safeMaxBefore 即最新；Int.max 过不了连接器的 JS 安全整数校验，T036），已有则只替换不重发。
            confirmationLookup: { ref, clientId in
                guard let client = await self.currentClient(),
                      let address = addresses.address(for: ref.sessionId) else { return nil }
                #if DEBUG
                FoldPerfProbe.begin(.historyNone, limit: 50, maxBytes: 256 * 1024)
                #endif
                let value = try? await client.historyWindow(HistoryWindowRequest(
                    address: address, before: HistoryWindowRequest.safeMaxBefore, limit: 50,
                    maxBytes: 256 * 1024, encoding: client.historyWindowEncoding))
                #if DEBUG
                if let value {
                    FoldPerfProbe.finished(.historyNone, records: value.records.count,
                                            bytes: FoldPerfProbe.payloadBytes(value.records))
                }
                #endif
                return value?.records.first { record in
                    guard case .userMessage(let message) = ChatEventDecoder.decode(record.event)
                    else { return false }
                    return message.isFromHuman && message.rpcId == clientId.uuidString
                }
            },
            hotLimit: 500
        )
        // 注入器要现读热窗口判方向，而管道是它自己创建之后才存在的：这里补一次绑定
        //（弱引用，不把 MessageLayer 挂在自身管道的闭包上）。
        if let pipeline { emptyPages.bind(pipeline: pipeline) }
    }


    /// 一页取回的诊断（成功与失败共用一份字段格式）。
    ///
    /// 原来这两条 `note` 各写一遍字段，漏一个就会让"预取有界"的判读少一列；
    /// 合并成一处之后字段只有一份。
    private static func noteFetch(_ probes: Probes,
                                  priority: SessionPipeline.FetchPriority,
                                  range: ClosedRange<Int>,
                                  started: Date,
                                  records: Int?,
                                  failure: (any Error)? = nil) async {
        var fields: [String: String] = [
            "source": priority.name,
            "start": String(range.lowerBound),
            "end": String(range.upperBound),
            "ms": String(Int(Date().timeIntervalSince(started) * 1000)),
        ]
        if let records {
            fields["records"] = String(records)
            fields["ok"] = "1"
        } else {
            fields["ok"] = "0"
            if let failure { fields["reason"] = String(describing: failure) }
        }
        await probes.note("pager.fetch", fields, true)
    }

    // MARK: - 门面出口（spec 023 边界收敛：App 不再直接持管道 / 磁盘层）

    /// 管道上行：发一条 prompt（Domain 不再直接持 MessagePipeline）。
    public func send(text: String, to ref: MessageSessionRef,
                     steer: Bool = false, requestId: UUID? = nil) async throws -> UUID {
        guard let pipeline else { throw FetchFailure.noAddress }
        return try await pipeline.send(text: text, to: ref, steer: steer,
                                       requestId: requestId)
    }

    /// 按列表顺序预取最新页（Domain 不再直接持 MessagePipeline）。
    public func prefetchLatestPages(
        _ targets: [MessagePrefetchTarget],
        persistedRanges: [MessageSessionRef: RangeIndex] = [:],
        limit: Int = 10,
        concurrency: Int = 3,
        priority: SessionHandle.FetchPriority = .prefetch
    ) async {
        await pipeline?.prefetchLatestPages(
            targets,
            persistedRanges: persistedRanges,
            limit: limit,
            concurrency: concurrency,
            priority: priority.pipeline
        )
    }

    /// 这个会话的读写把手。
    public func session(for ref: MessageSessionRef) async -> SessionHandle {
        SessionHandle(pipeline: await pipeline(for: ref))
    }

    /// 某会话的渲染快照流。
    public func snapshots(for ref: MessageSessionRef) async -> AsyncStream<MessageSnapshotDiff> {
        guard let pipeline else { return AsyncStream { $0.finish() } }
        return await pipeline.snapshots(for: ref)
    }

    /// 崩溃前可能已确认但没落库的发送，重连后恢复它的状态。
    public func restorePending(for ref: MessageSessionRef) async {
        await pipeline?.restorePending(for: ref)
    }

    /// 把 009 的批量写队列立刻落盘（退后台/被挂起前，由宿主生命周期调用）。
    public func flushWrites() async {
        await pipeline?.flushWrites()
    }

    /// 重发一条 pending 的发送。
    public func resend(clientId: UUID, for ref: MessageSessionRef) async throws {
        guard let pipeline else { throw FetchFailure.notConnected }
        try await pipeline.resend(clientId: clientId, for: ref)
    }

    /// 删除一条本机未送达的消息（SR-02.18）。只清本机状态，不发网络请求。
    public func discard(clientId: UUID, for ref: MessageSessionRef) async {
        await pipeline?.discard(clientId: clientId, for: ref)
    }

    /// 核对一条「已发送，未确认」的发送：先查服务端，命中转 sent，未命中转 failed。
    public func verify(clientId: UUID, for ref: MessageSessionRef) async {
        await pipeline?.verify(clientId: clientId, for: ref)
    }

    /// 预取目标（列表冷启动时告诉层"这个会话要预取到哪一条"）。
    public func prefetchTarget(ref: MessageSessionRef, newestSeq: Int) -> MessagePrefetchTarget {
        MessagePrefetchTarget(session: ref, newestSeq: newestSeq)
    }

    /// 这个会话的地址（App 只从摘要推导一次，之后用把手引用它）。
    public func sessionRef(scope: String, sessionId: String) -> MessageSessionRef {
        MessageSessionRef(scope: scope, sessionId: sessionId)
    }

    // MARK: - 磁盘层（App 只读它的窗口与聚合，不直接持 store）

    /// 某个 seq 之前的一页记录（向上翻页用）。
    public func windowBefore(scope: String, sessionId: String, seq: Int, limit: Int) async throws -> [SessionRecord] {
        guard let store else { throw FetchFailure.noAddress }
        return try await store.windowBefore(scope: scope, sessionId: sessionId, seq: seq, limit: limit)
    }

    /// 磁盘层与内存层都已就绪（App 只需要的"能不能预取"判定）。
    public var isReady: Bool { store != nil && pipeline != nil }

    /// 某会话的聚合信息（列表首帧叠加用）。
    public func sessionState(scope: String, sessionId: String) async throws -> MessageSessionState? {
        guard let store else { return nil }
        return try await store.sessionState(scope: scope, sessionId: sessionId)
    }

    /// 一次取出全部会话的聚合信息（冷启动预取用，避免 Domain 直接拿 MessageStore）。
    public func sessionStates(scope: String) async throws -> [MessageSessionState] {
        guard let store else { return [] }
        return try await store.sessionStates(scope: scope)
    }

    /// 丢掉这个会话的落盘记录（"清空对话"用）。
    public func clear(scope: String, sessionId: String) async {
        try? await store?.clear(scope: scope, sessionId: sessionId)
    }

    /// 追加/更新一批记录（幂等，与浏览落库同一条路径）。
    public func upsertRecords(scope: String, sessionId: String, records: [SessionRecord]) async {
        guard let store, !records.isEmpty else { return }
        try? await store.applyWrites([.upsertRecords(scope: scope, sessionId: sessionId, records: records)])
    }

    /// 读一条与界面无关的元数据（例如"这段搜索铺到哪个 seq 了"）。
    public func meta(_ key: String, scope: String) async throws -> String? {
        guard let store else { return nil }
        return try await store.meta(key, scope: scope)
    }

    /// 写一条元数据（落库是缓存行为，失败由调用方吞掉）。
    public func setMeta(_ key: String, _ value: String, scope: String) async throws {
        guard let store else { return }
        try await store.setMeta(key, value, scope: scope)
    }

    /// 「我问过的」的记录（只读本地库）。
    public func userInputRecords(scope: String) async -> [UserInputEntry] {
        guard let store else { return [] }
        return (try? await store.userInputRecords(scope: scope)) ?? []
    }

    /// 「我问过的」关键词命中（FTS5；短查询由 store 降级 LIKE）。
    public func searchUserInputRecords(scope: String, query: String) async -> [UserInputEntry] {
        guard let store else { return [] }
        return (try? await store.searchUserInputRecords(scope: scope, query: query)) ?? []
    }

    /// 「我问过的」是否已经灌过（空数组的两种含义要靠它区分）。
    public func userInputsSynced(scope: String, sessionId: String) async -> Bool {
        guard let store else { return false }
        return (try? await store.userInputsSyncedAt(scope: scope, sessionId: sessionId)) != nil
    }

    /// 清空**转写缓存**（设置页与冷启动清理用）。
    ///
    /// 静态：调用方（设置页的清除按钮、启动时的清理）手里没有 `MessageLayer` 实例，
    /// 但它们要做的事就是"把这个磁盘层清掉"，不该为此造一个 store。
    public static func clearTranscriptCache() async {
        guard let store = try? MessageStore() else { return }
        try? await store.clearAll()
    }

    private func pipeline(for ref: MessageSessionRef) async -> SessionPipeline {
        // 没有管道时建一个空转的：把手的调用方都在"管道已就绪"的路径上，
        // 真到这里说明链路还没接上，返回空管道比抛错更符合现有调用点（它们都不处理错误）。
        await pipeline?.pipeline(for: ref) ?? SessionPipeline(
            scope: ref.scope,
            sessionId: ref.sessionId,
            store: store,
            fetch: { _, _ in SessionPipeline.FetchPage(records: [], hasMore: false, clamped: false) }
        )
    }

    // MARK: - T033 用户输入灌库（三表终局，spec 009 data-model v3）

    /// 冷启动预取瀑布之后的低优先级任务：逐会话走 `_link/sessionWindow` 的
    /// `roles:['me']` 过滤分页，把**完整记录**灌进 `record` 表（与浏览落库同一
    /// 幂等路径，不再写独立摘要表）。
    ///
    /// 连接器没有 `history-role-filter` 能力时整体跳过（降级回浏览模式会拿到
    /// 没有 source 的摘要，写进 record 就是脏数据——宁可不灌，等连接器升级）。
    /// 刻意**串行**：灌库是缓存行为，不许和读者正在用的拉取抢隧道（连接器对
    /// 同会话并发窗口读也直接回 `link/busy`）。未连接、磁盘层缺位、地址未注册
    /// 都静默跳过；去重与增量判定全在 `UserInputBackfiller`。
    /// 一次冷启动最多花多少页 / 多少秒在后台灌库上。
    ///
    /// 为什么要有预算：以前这里是"按列表顺序遍历**全部**会话"，重装后账本为空就是 437 个会话
    /// 一路扫下去（实测后台要跑几十秒到几十分钟）。改成"只预热活跃的十来个 + 每轮有硬上限"：
    /// 常用会话照旧"点开即完整"，其余交给按需灌（`backfillUserInput`，见下），
    /// 后台流量不再无上限。
    public static let warmupPageBudget = 200
    static let warmupTimeBudget: TimeInterval = 60

    public func backfillUserInputs(scope: String, summaries: [SessionSummary],
                                   roleFilterSupported: Bool,
                                   pageBudget: Int = MessageLayer.warmupPageBudget,
                                   timeBudget: TimeInterval = 60) async {   // = `warmupTimeBudget`
        guard let store, let client = await self.currentClient() else { return }
        guard roleFilterSupported else {
            await probes.note("userinputs.backfill.degraded", [
                "reason": "connector-missing-history-role-filter",
            ], true)
            return
        }
        let backfiller = UserInputBackfiller(store: store)
        let startedAt = Date()
        var pagesUsed = 0
        var sessionsDone = 0
        for summary in summaries {
            // 预算用尽就收工：剩下的等下一次冷启动，或由用户打开面板时按需补。
            guard pagesUsed < pageBudget, Date().timeIntervalSince(startedAt) < timeBudget else {
                await probes.note("userinputs.backfill.budget", [
                    "sessions": String(sessionsDone), "pages": String(pagesUsed),
                    "remaining": String(summaries.count - sessionsDone),
                    "seconds": String(format: "%.1f", Date().timeIntervalSince(startedAt)),
                ], true)
                return
            }
            guard let address = addresses.address(for: summary.sessionId) else { continue }
            let lastSeq = summary.asOfSeq
            guard lastSeq > 0 else { continue }
            do {
                let outcome = try await backfiller.backfill(
                    scope: scope, sessionId: summary.sessionId, lastSeq: lastSeq) { before in
                        #if DEBUG
                        FoldPerfProbe.begin(.historyNone, limit: 200, maxBytes: 256 * 1024)
                        #endif
                        let value = try await client.historyWindow(HistoryWindowRequest(
                            address: address, before: before ?? HistoryWindowRequest.safeMaxBefore,
                            limit: 200, maxBytes: 256 * 1024, roles: ["me"],
                            encoding: client.historyWindowEncoding))
                        #if DEBUG
                        FoldPerfProbe.finished(.historyNone, records: value.records.count,
                                                bytes: FoldPerfProbe.payloadBytes(value.records))
                        #endif
                        return value
                    }
                if case .pulled(let pages, let rows) = outcome {
                    pagesUsed += pages
                    sessionsDone += 1
                    await probes.note("userinputs.backfill", [
                        "session": summary.sessionId,
                        "pages": String(pages), "rows": String(rows),
                    ], true)
                } else {
                    sessionsDone += 1
                }
            } catch {
                // 失败不记账（backfiller 语义），下次冷启动重试；不刷错误，
                // 但留探针——「灌库静默全挂」曾经只有加临时埋点才看得见（T036）。
                await probes.note("userinputs.backfill.error", [
                    "session": summary.sessionId,
                    "error": String(describing: error),
                ], true)
                continue
            }
        }
    }

    /// 灌**一个**会话（按需路径，(a)）。
    ///
    /// 触发点是会话内搜索面板切到「只看我的提问」：那里已经有"同步中…"一等状态与 1.5 秒轮询，
    /// 所以这里只要把这一会话的灌库跑起来，面板会自己从"同步中"翻到完整。不做预算——用户此刻
    /// 就在等这一个会话，而 A2 之后单会话实测 0.3–1.1 秒（连接器 `readSession` 快照一次读完）。
    @discardableResult
    public func backfillUserInput(scope: String, sessionId: String, lastSeq: Int,
                                  roleFilterSupported: Bool) async -> Bool {
        guard let store, let client = await self.currentClient() else { return false }
        guard roleFilterSupported else {
            await probes.note("userinputs.backfill.degraded", [
                "reason": "connector-missing-history-role-filter", "onDemand": "1",
            ], true)
            return false
        }
        guard lastSeq > 0, let address = addresses.address(for: sessionId) else { return false }
        let backfiller = UserInputBackfiller(store: store)
        do {
            let outcome = try await backfiller.backfill(scope: scope, sessionId: sessionId, lastSeq: lastSeq) { before in
                #if DEBUG
                FoldPerfProbe.begin(.historyNone, limit: 200, maxBytes: 256 * 1024)
                #endif
                let value = try await client.historyWindow(HistoryWindowRequest(
                    address: address, before: before ?? HistoryWindowRequest.safeMaxBefore,
                    limit: 200, maxBytes: 256 * 1024, roles: ["me"],
                    encoding: client.historyWindowEncoding))
                #if DEBUG
                FoldPerfProbe.finished(.historyNone, records: value.records.count,
                                        bytes: FoldPerfProbe.payloadBytes(value.records))
                #endif
                return value
            }
            if case .pulled(let pages, let rows) = outcome {
                await probes.note("userinputs.backfill", [
                    "session": sessionId, "pages": String(pages), "rows": String(rows), "onDemand": "1",
                ], true)
            }
            return true
        } catch {
            await probes.note("userinputs.backfill.error", [
                "session": sessionId, "error": String(describing: error), "onDemand": "1",
            ], true)
            return false
        }
    }
}

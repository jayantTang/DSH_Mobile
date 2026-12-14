import Foundation

/// What the computer's connector says it can do.
///
/// The connector and the app are deployed separately, so the app asks instead
/// of assuming. The question rides the link as a reserved method the connector
/// answers itself — the HTTP status route only exists on the direct path, and
/// the direct path is not what users run.
public struct LinkHandshake: Decodable, Sendable {
    public let serverVersion: String?
    /// 跑连接器的宿主 DSH 的版本（连接器从 `DSH_CLIENT_VERSION` 读）。
    ///
    /// 与 `serverVersion` 是两个命名空间：连接器是 0.x 的插件版本，宿主是 DSH 的版本，
    /// 两者独立升级。"该不该让用户先升级 DSH"只能看这一项；取不到时为 nil（如实未知）。
    public let hostVersion: String?
    /// 连接器要求的最低移动端构建号；旧连接器没有该字段时为 nil。
    public let minClientBuild: String?
    public let capabilities: [String]
    public let protocolVersion: Int?
    public let agentId: String?
    public let name: String?

    private enum CodingKeys: String, CodingKey {
        case serverVersion, hostVersion, minClientBuild, capabilities, protocolVersion, agentId, name
    }

    public init(from decoder: any Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        serverVersion = try? container.decodeIfPresent(String.self, forKey: .serverVersion)
        hostVersion = try? container.decodeIfPresent(String.self, forKey: .hostVersion)
        minClientBuild = try? container.decodeIfPresent(String.self, forKey: .minClientBuild)
        // A connector that reports nothing is treated as having nothing, which
        // is what makes the entry points hide rather than fail.
        capabilities = (try? container.decodeIfPresent([String].self, forKey: .capabilities)) ?? []
        protocolVersion = try? container.decodeIfPresent(Int.self, forKey: .protocolVersion)
        agentId = try? container.decodeIfPresent(String.self, forKey: .agentId)
        name = try? container.decodeIfPresent(String.self, forKey: .name)
    }

    public init(capabilities: [String], serverVersion: String? = nil, protocolVersion: Int? = nil,
                hostVersion: String? = nil, minClientBuild: String? = nil) {
        self.capabilities = capabilities
        self.serverVersion = serverVersion
        self.hostVersion = hostVersion
        self.minClientBuild = minClientBuild
        self.protocolVersion = protocolVersion
        self.agentId = nil
        self.name = nil
    }

    public func supports(_ capability: String) -> Bool {
        capabilities.contains(capability)
    }

    /// 当前构建号是否低于连接器要求的最低构建号；任一方读不出时返回 false，不误报。
    public func requiresClientUpdate(currentBuild: String?) -> Bool {
        guard let required = minClientBuild, let current = currentBuild, !current.isEmpty else { return false }
        return BuildStamp.isNewer(required, than: current)
    }

    /// Names used on the wire.
    ///
    /// Only the ones the app actually asks about are declared here: the full set
    /// (plus `qr-pairing` / `self-enroll`) lives in `docs/relay-contract.json`,
    /// and `npm run check:contracts` keeps this list a subset of it. Declaring a
    /// name nothing calls would just be dead code.
    public enum Capability {
        static let fileTransfer = "file-transfer"
        /// 经中转的后台文件传输（RelayFileTransfer.capability 的协议侧名字）。
        public static let backgroundTransfer = "background-transfer"
        public static let events = "events"
        static let sessionStreams = "session-streams"
        public static let pairCode = "pair-code"
        public static let git = "git"
        /// `_link/sessionWindow` 支持 roles 过滤、roleOf 按 data.source 严格归类
        /// （连接器 7fac79f 起；无此能力的旧连接器，用户输入回填整体跳过）。
        public static let historyRoleFilter = "history-role-filter"
        /// `_link/sessionWindow` 接受 `encoding: "deflate-raw"`，回包是压缩信封
        /// （spec 016 后续）。无此能力的旧连接器不认这个参数，回纯 JSON。
        static let historyCompression = "history-compression"
        /// `_link/sessionWindow` 接受 `fold: true`，把完成轮次折成摘要（spec 034）。
        static let historyFoldSummary = "history-fold-summary"
        /// `_link/sessionWindow` 接受 `fold: "summary"`：整轮只回讲话 + 概要 + 回答。
        public static let historyFoldSummaryV2 = "history-fold-summary-v2"
        /// 连接器能回答 `_link/jobRoster`，并会推 `link/jobs` 帧（spec 018）。
        ///
        /// 手机**只按这条能力**决定是否渲染任务面板、列表行右侧计数与卡片新行：
        /// 缺了它整块不出现，界面与升级前逐屏一致（`activity-ui.md` §0）。
        public static let jobsRoster = "jobs-roster"
        /// 连接器能回答 `_link/imageCommit` 与 `_link/imageOriginal*`（图片变体：预览 + 可选原图）。
        ///
        /// **必须看这条能力再调用**：旧连接器不认识保留方法时不会回 `link/unsupported`，
        /// 而是把它转发给宿主并得到非 JSON 的 404，手机看到的是原始报文「DSH returned
        /// HTTP 404」，既不降级也修不了（IR-10 / SR-10.01）。缺它就走内联预览。
        public static let imageVariants = "image-variants"
    }
}

/// Asks the connector what it is, and says what is asking.
///
/// The client half used to be empty. That left the computer — and the relay
/// behind it — knowing only what a phone reported when it *paired*, so "is that
/// phone on the current build?" was unanswerable: the stored version could be
/// days old and nothing in the per-connection traffic contradicted it. These
/// three fields ride the one call that already happens once per connection.
///
/// All optional: an older client sends nothing, and the connector records
/// nothing rather than inventing a version.
public struct LinkHandshakeRequest: Encodable, Sendable {
    /// The app's name as the device shows it, e.g. `DSHMobile`.
    public let clientName: String?
    /// Marketing version, e.g. `1.0`.
    public let clientVersion: String?
    /// `CFBundleVersion` — the stamp that tells two builds of 1.0 apart.
    public let clientBuild: String?

    public init(clientName: String? = nil, clientVersion: String? = nil, clientBuild: String? = nil) {
        self.clientName = clientName
        self.clientVersion = clientVersion
        self.clientBuild = clientBuild
    }
}

extension DSHClient {
    /// Fetches the connector's capabilities over the link.
    public func linkHandshake(
        client: LinkHandshakeRequest = LinkHandshakeRequest()
    ) async throws -> LinkHandshake {
        try await carrier.unary(
            method: "_link/hello",
            args: client,
            as: LinkHandshake.self
        )
    }
}

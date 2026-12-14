/**
 * dsh-plugin-mobile-link — host half.
 *
 * Scope (deliberately tiny so a DSH upgrade can never make it fatal):
 *   1. Run the DLP agent: dial the relay over WSS, serve the iOS client's
 *      session/event traffic from the local DSH instance. On a computer that has
 *      never been registered, enroll with the relay address first (open
 *      enrollment), so a fresh install becomes usable without the relay
 *      operator provisioning anything by hand.
 *   2. Two routes under `/mobile-link` behind DSH's own connection fence:
 *      GET  /status     — is the link up, which devices are attached, and is
 *                         this computer registered yet
 *      POST /pair-code  — mint a pairing code through the relay, with the QR
 *                         payload and the symbol rendered alongside it
 *
 * The pairing screen itself lives in the client half (`lib/client.js`, spec 010):
 * a standing button in the sidebar plus a panel that shows the code, its QR and
 * the paired phones. There is no browser page for pairing any more.
 * Deliberate design choices:
 *   * The plugin declares **no required services** (`inject` is empty). The DLP
 *     agent must run even if a future DSH renames or drops `webServer` /
 *     `connection`, so the routes are attached through `ctx.inject([...])`
 *     instead of a top-level requirement. Only `ctx.logger` / `ctx.effect` /
 *     `ctx.get` (all optional-chained) are used.
 *   * Nothing outside `lib/` is imported, and no DSH business API is touched:
 *     the tunnel is protocol-transparent by construction (spec §1).
 *
 * Disable by removing the row from the profile's cordis.patch.yml or by setting
 * `enabled: false` in the config block.
 */

import { MobileLinkAgent } from './link.js'
import { registerMobileLinkRoutes } from './routes.js'
import { createHistoryService } from './history.js'
import { ImageVariants } from './image-variants.js'
import { hostServiceResolver } from './host-endpoint.js'
import { createSendImageRegistration } from './send-image/index.js'

/** Cordis function-plugin name (the loader row id is separate). */
export const name = 'mobile-link'

const DEFAULTS = {
  enabled: true,
  // 仓库里只留占位符：真值走 config.relayUrl，或 DSH_RELAY_URL / DSH_MOBILE_LINK_RELAY
  // 环境变量（本机的 .env.local 里写着，见 README「配置」一节）。
  relayUrl: process.env.DSH_RELAY_URL
    || process.env.DSH_MOBILE_LINK_RELAY
    || 'wss://relay.example.com/dsh-link',
  // 面板的默认中转：只用于预填，不参与拨号优先级。它和 `relayUrl` 分开，是因为
  // 把地址钉进 `relayUrl` 会覆盖身份文件里真正登记过的地址；这里只给表单一个
  // 可修改的初值。
  defaultRelayUrl: process.env.DSH_DEFAULT_RELAY_URL || '',
  agentId: '',
  agentSecret: '',
  stateFile: '',
  dshUrl: '',
  inviteCode: '',
  // 生命周期流水的落盘位置：留空＝默认写在身份文件旁边（`$DSH_HOME/mobile-link/
  // link-events.jsonl`），给字符串＝写在那里，`false`＝只在内存里留一份。
  journalFile: '',
  // 慢请求阈值（毫秒）；0 = 不记单条慢请求（每次接入的 `device.summary` 仍然写）。
  slowRequestMs: 2000,
  // 是否接收手机推上来的阶段记录（`_link/diagnostics`）。false = 回 diagnostics/disabled，
  // 手机静默忽略——这是"记录出问题时的回退闸"，关掉不影响连接。
  diagnostics: true,
  // 是否接收手机推上来的运行日志（`_link/logs`），落盘目录见 logs.js。
  // 关掉后手机收到的同样是明确拒绝，不会影响连接。
  logs: true,
  logsFile: '',
  heartbeatMs: 20000,
  pongTimeoutMs: 60000,
  maxBackoffMs: 30000,
  pairTtlMs: 10 * 60 * 1000,
}

/** @param {unknown} value */
function asRecord(value) {
  return value !== null && typeof value === 'object' ? value : {}
}

/**
 * 当前宿主属于哪一种形态。**只看进程自己的证据，不看继承来的环境变量**：
 *   - 官方桌面版：入口脚本是私有的 `dsh-desktop-host`，可执行文件在应用包里
 *     （它用 Electron 当 Node 跑）；
 *   - 其余把本插件加载进宿主进程的情况都是命令行 web 版。
 *
 * 为什么不能用 `ELECTRON_RUN_AS_NODE` 这类环境变量：从桌面版里启动的 `dsh web`
 * （例如 agent 在桌面版宿主下敲命令）会**继承**它，于是把一个 web 宿主误判成桌面版。
 * 这个错误由 2026-10-07 的慢闸实测抓到。
 *
 * 形状契约见 `specs/001-connector-host-compat/data-model.md` §1。
 *
 * @param {{argv?: string[], execPath?: string}} [context]
 * @returns {'desktop' | 'web'}
 */
export function detectHostForm({ argv = process.argv, execPath = process.execPath } = {}) {
  if (/dsh-desktop-host/.test(argv[1] ?? '')) return 'desktop'
  if (/DeepSeek Harness\.app|DeepSeek Harness\.exe|dsh-desktop-host/i.test(execPath)) return 'desktop'
  return 'web'
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {Record<string, unknown>} rawConfig
 */
/** 构造 agent：把配置逐字段钳制成 agent 认的类型。 */
function buildAgent(config, logger) {
  return new MobileLinkAgent({
    enabled: config.enabled !== false,
    relayUrl: typeof config.relayUrl === 'string' ? config.relayUrl : DEFAULTS.relayUrl,
    defaultRelayUrl: typeof config.defaultRelayUrl === 'string'
      ? config.defaultRelayUrl
      : DEFAULTS.defaultRelayUrl,
    agentId: typeof config.agentId === 'string' ? config.agentId : '',
    agentSecret: typeof config.agentSecret === 'string' ? config.agentSecret : '',
    stateFile: typeof config.stateFile === 'string' && config.stateFile ? config.stateFile : undefined,
    // An invite code may be pinned in the plugin config for a packaged install;
    // otherwise the agent reads DSH_MOBILE_LINK_INVITE (see enroll.js).
    inviteCode: typeof config.inviteCode === 'string' && config.inviteCode ? config.inviteCode : undefined,
    dshUrl: typeof config.dshUrl === 'string' && config.dshUrl ? config.dshUrl : undefined,
    journalPath: config.journalFile === false
      ? false
      : (typeof config.journalFile === 'string' && config.journalFile ? config.journalFile : undefined),
    // 注意 0 是**有效值**（关闭逐条慢请求），所以不能用 `||` 兜底。
    slowRequestMs: config.slowRequestMs === undefined
      ? DEFAULTS.slowRequestMs
      : Number(config.slowRequestMs) || 0,
    diagnostics: config.diagnostics !== false,
    // 设备日志落盘（见 lib/logs.js）：`logsFile` 换根目录，`logs: false` 关掉接收。
    // 保留期固定 7 天，不做配置项——清理在写入路径上，配错就是悄悄留不住或悄悄写满。
    logs: config.logs !== false,
    logsRoot: typeof config.logsFile === 'string' && config.logsFile ? config.logsFile : undefined,
    heartbeatMs: Number(config.heartbeatMs) || DEFAULTS.heartbeatMs,
    pongTimeoutMs: Number(config.pongTimeoutMs) || DEFAULTS.pongTimeoutMs,
    maxBackoffMs: Number(config.maxBackoffMs) || DEFAULTS.maxBackoffMs,
    logger,
  })
}

/** 启动/停止 agent 的生命周期 effect。 */
function startAgent(ctx, agent, logger) {
  ctx.effect(() => {
    let disposed = false
    agent.setHostForm(detectHostForm())
    agent.emit('status')
    agent.start().catch((error) => {
      if (!disposed) logger.warn?.(`mobile-link: start failed: ${error}`)
    })
    return () => {
      disposed = true
      void agent.stop().catch(() => {})
    }
  }, 'mobile-link: DLP agent')
}

/** 三条本机 HTTP 路由；只依赖 `webServer`，缺了也不影响链路。 */
function registerRoutes(ctx, agent, logger, config, history) {
  try {
    ctx.inject(['webServer'], (scope) => {
      const disposers = registerMobileLinkRoutes(scope, { agent, logger, config, history })
      scope.effect?.(() => () => {
        for (const dispose of disposers) {
          try {
            dispose()
          } catch {
            /* route table already torn down */
          }
        }
      }, 'mobile-link: routes')
      logger.info?.('mobile-link: routes ready under /mobile-link')
    })
  } catch (error) {
    logger.warn?.(`mobile-link: routes unavailable (the link itself keeps running): ${error}`)
  }
}

/**
 * 进程内发现（本特性的核心）：宿主把"当前带凭据的回环地址"交给我们。
 *
 * 必须声明注入（`ctx.inject(['webServer','connection'])`）——`ctx.get('connection')` 在插件
 * 作用域里取不到，官方桌面版与 web 版都一样（实测）。与路由分开注入：`connection` 缺失时
 * 路由照常注册，agent 也照常跑。
 *
 * 取法按宿主接口能力分两代（见 `host-endpoint.js`）：旧宿主用
 * `connection.authenticatedUrl`；新宿主用 `webserver/entry-url`。两条都不存在时解析器返回
 * `undefined`，由 DshClient 维持既有的失败分类，不使用无令牌的伪地址。
 */
function wireEndpointResolver(ctx, agent, logger) {
  try {
    ctx.inject(['webServer', 'connection'], (scope) => {
      agent.setHostService(hostServiceResolver({
        webServer: scope.webServer,
        connection: scope.connection,
        emit: typeof scope.emit === 'function' ? scope.emit.bind(scope) : undefined,
        logger,
      }))
      logger.info?.('mobile-link: in-process endpoint resolver ready')
    })
  } catch (error) {
    logger.warn?.(`mobile-link: in-process endpoint resolver unavailable: ${error}`)
  }
}

/**
 * 把宿主的会话查询服务交给历史能力（**可选注入**）。
 *
 * 拿不到就保持"不支持"：宿主里没有这个服务（旧版本）时，历史能力回 `link/unsupported`，
 * 手机端继续走 `session/page`。这条注入刻意独立于链路本身——注入失败不影响连接器运行。
 */
function wireSessionQuery(ctx, history, logger) {
  try {
    ctx.inject(['sessionQuery'], (scope) => {
      history.bindQuery(scope.sessionQuery)
    })
  } catch (error) {
    logger.warn?.(`mobile-link: session query unavailable (history falls back): ${error}`)
  }
}

/**
 * 把宿主的附件与上传服务交给图片变体能力（**可选注入**）。
 *
 * 两个服务都到位才回答 `_link/image*`：预览要经 `fileUploads` 拿 prompt receipt，
 * 原图要经 `attachments` 逐字节保存并读回。缺一个就保持"不支持"，手机显示
 * "原图不可用"——这是如实降级，不是错误；预览仍走原有内联路径。
 *
 * 服务卸载（宿主换代 / 插件禁用）时把绑定摘掉，避免路由拿着失效的服务对象。
 */
function wireImageVariants(ctx, agent, logger) {
  try {
    ctx.inject(['attachments', 'fileUploads'], (scope) => {
      const variants = new ImageVariants({
        attachments: scope.attachments,
        fileUploads: scope.fileUploads,
        logger,
      })
      agent.setImageVariants?.(variants)
      scope.effect?.(() => () => agent.setImageVariants?.(undefined), 'mobile-link: image variants')
      logger.info?.('mobile-link: image variants bound to ctx.attachments / ctx.fileUploads')
    })
  } catch (error) {
    logger.warn?.(`mobile-link: image variants unavailable (preview-only): ${error}`)
  }
}

/**
 * 把宿主的任务与活会话服务交给活动名单（**可选注入**，spec 018）。
 *
 * 两个服务都到位才回答 `_link/jobRoster`；缺一个就保持"不支持"，手机整块不显示
 * （缺一个却回空名单，等于把降级说成"没有任务在跑"）。
 * 注入可能晚于第一台设备连接——roster 在绑定后会补一次订阅，见 `jobs-roster.js`。
 */
function wireJobsServices(ctx, agent, logger) {
  try {
    ctx.inject(['jobs', 'sessions'], (scope) => {
      agent.setJobsServices?.({ jobs: scope.jobs, sessions: scope.sessions })
      // 服务卸载（宿主换代/插件禁用）时同步摘掉宿主任务事件订阅。
      scope.effect?.(() => () => agent.setJobsServices?.({}), 'mobile-link: jobs roster')
      logger.info?.('mobile-link: activity roster bound to ctx.jobs / ctx.sessions')
    })
  } catch (error) {
    logger.warn?.(`mobile-link: jobs service unavailable (activity roster falls back): ${error}`)
  }
}

/**
 * 把「哪些会话值得提醒」的宿主账本交给路由（SR-02.08）。
 *
 * 两个服务都到位才启用过滤：`ctx.sessions` 判子会话、`ctx.workspaceRegistry` 判归档与
 * 工作区归属。缺一个就维持旧行为（全报）——拿不到账本时把提醒全吞掉，比多报几条更难发现。
 */
function wireSessionScope(ctx, agent, logger) {
  try {
    ctx.inject(['sessions', 'workspaceRegistry'], (scope) => {
      agent.setSessionScopeServices?.({
        sessions: scope.sessions,
        workspaces: scope.workspaceRegistry,
      })
      scope.effect?.(() => () => agent.setSessionScopeServices?.(undefined), 'mobile-link: session scope')
      logger.info?.('mobile-link: reminders limited to formal sessions')
    })
  } catch (error) {
    logger.warn?.(`mobile-link: session scope unavailable (reminders keep legacy scope): ${error}`)
  }
}

/**
 * 旧发图插件已经并入连接器。它无论在不在 profile 里都不能再参与注册：
 * 由宿主插件管理器自动停用旧 bundle，停用后重试自带发图注册。
 * 旧宿主没有插件管理器或停用失败时，仍保留自带注册的既有结果，不要求用户手动处理。
 */
function retireLegacySendImage(ctx, logger, retry) {
  try {
    ctx.inject?.(['pluginManager'], (scope) => {
      const manager = scope.pluginManager
      if (!manager || typeof manager.listBundles !== 'function' || typeof manager.setBundleEnabled !== 'function') {
        retry()
        return
      }
      void (async () => {
        try {
          const bundles = await manager.listBundles({ names: ['dsh-plugin-send-image'] })
          const legacy = Array.isArray(bundles)
            ? bundles.find((item) => item?.name === 'dsh-plugin-send-image')
            : undefined
          if (legacy && legacy.enabled !== false) {
            const result = await manager.setBundleEnabled('dsh-plugin-send-image', false)
            logger.info?.(`mobile-link: disabled legacy send-image plugin (${result?.application ?? 'unknown'})`)
          }
        } catch (error) {
          logger.warn?.(`mobile-link: legacy send-image plugin not disabled: ${error instanceof Error ? error.message : error}`)
        } finally {
          retry()
        }
      })()
    })
  } catch (error) {
    logger.warn?.(`mobile-link: legacy send-image cleanup unavailable: ${error instanceof Error ? error.message : error}`)
    retry()
  }
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {Record<string, unknown>} rawConfig
 */
export function apply(ctx, rawConfig) {
  const config = { ...DEFAULTS, ...asRecord(rawConfig) }
  const logger = ctx.logger ?? console
  const agent = buildAgent(config, logger)
  const history = createHistoryService({ logger })
  agent.setHistoryService?.(history)

  startAgent(ctx, agent, logger)
  registerRoutes(ctx, agent, logger, config, history)
  wireEndpointResolver(ctx, agent, logger)
  wireSessionQuery(ctx, history, logger)
  wireJobsServices(ctx, agent, logger)
  wireSessionScope(ctx, agent, logger)
  wireImageVariants(ctx, agent, logger)
  const sendImage = createSendImageRegistration(ctx, logger)
  sendImage.register()
  retireLegacySendImage(ctx, logger, sendImage.register)
  logger.info?.(`mobile-link: ready (relay ${config.relayUrl})`)
}

export { MobileLinkAgent } from './link.js'
export { DshClient, discoverEndpoint, discoverCandidates, DshUnavailable } from './dsh-client.js'
export { writeHandoff, handoffFromEndpoint } from './handoff.js'
export {
  MAX_FRAME_BYTES, StreamTable, WaterfallDedupe, agentEndpoint, decodeFrame, encodeFrame,
  joinRelayPath, nextBackoff, normalizeRelayUrl, pairCodeEndpoint, qrPayload,
} from './dlp.js'
export { resolveIdentity, defaultStatePath, defaultHandoffFile, MissingIdentity } from './state.js'
export { enrollAgent, enrollPlan, enrollCommand, describeEnrollFailure } from './enroll.js'
export { INVITE_ENV, DEFAULT_AGENT_NAME } from './state.js'
export { qrMatrix, qrSvg, versionFor } from './qr.js'

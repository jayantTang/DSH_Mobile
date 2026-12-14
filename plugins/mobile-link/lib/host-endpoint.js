/**
 * 连接器需要的「宿主带凭据回环地址」在两代 DSH 上的取法。
 *
 * 分界（`docs/upgrade-guide/v0.2.2-rc.2/connection-page-peer`）：
 *   - DSH 0.2.2-rc.5 及更早：`connection.authenticatedUrl(baseUrl)` 直接给出带启动令牌的地址；
 *   - DSH 0.2.3-alpha.1 起：`connection` 不再提供它，Token 插件监听
 *     `webserver/entry-url(baseUrl, entries)` 并追加 `{ label, url, open }`。
 *
 * 两代宿主都只按接口是否存在判定，不读版本号。新宿主若在插件加载前已经启动
 * （热更、运行时启用），WebApp 不会再次触发该事件，所以在解析时按同一事件契约
 * 收集一次入口；事件监听器只把 `entries` 当作本次调用的收集数组，不依赖宿主
 * 之前那次广播留下的状态。
 */

const TOKEN_PARAM = 'token'

function loopbackBase(port) {
  return `http://127.0.0.1:${port}`
}

/**
 * 从入口事件的 entries 里取出带启动令牌的地址，并改写成回环地址。
 *
 * @param {unknown} entries 事件收集数组
 * @param {number} port 本机 webServer 实际监听端口
 * @returns {string | undefined}
 */
export function loopbackUrlFromEntries(entries, port) {
  if (!Array.isArray(entries) || !Number.isFinite(port) || port <= 0) return undefined
  for (const entry of entries) {
    const raw = entry?.url
    if (typeof raw !== 'string' || raw === '') continue
    let parsed
    try {
      parsed = new URL(raw)
    } catch {
      continue
    }
    const token = parsed.searchParams.get(TOKEN_PARAM)
    if (!token) continue
    return `${loopbackBase(port)}/?token=${encodeURIComponent(token)}`
  }
  return undefined
}

/**
 * 构造给 DshClient 的进程内解析器。
 *
 * @param {object} options
 * @param {{ port?: number }} [options.webServer]
 * @param {{ authenticatedUrl?: (base: string) => string }} [options.connection]
 * @param {(thisArg: unknown, event: string, ...args: unknown[]) => void} [options.emit]
 * @param {{ debug?: (message: string) => void, warn?: (message: string) => void }} [options.logger]
 * @returns {() => string | undefined}
 */
export function hostServiceResolver({ webServer, connection, emit, logger } = {}) {
  return () => {
    const port = Number(webServer?.port)
    if (!Number.isFinite(port) || port <= 0) {
      logger?.debug?.('mobile-link: host endpoint resolver called before webServer reported a port')
      return undefined
    }
    if (typeof connection?.authenticatedUrl === 'function') {
      try {
        const url = connection.authenticatedUrl(loopbackBase(port))
        if (typeof url === 'string' && url !== '') return url
      } catch (error) {
        logger?.debug?.(`mobile-link: connection.authenticatedUrl failed: ${error instanceof Error ? error.message : error}`)
      }
    }
    if (typeof emit !== 'function') return undefined
    const entries = []
    try {
      emit(webServer, 'webserver/entry-url', loopbackBase(port), entries)
    } catch (error) {
      logger?.warn?.(`mobile-link: webserver/entry-url failed: ${error instanceof Error ? error.message : error}`)
      return undefined
    }
    return loopbackUrlFromEntries(entries, port)
  }
}

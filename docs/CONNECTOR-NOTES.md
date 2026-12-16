# Connector NOTES — decisions the spec did not pin down

> 面向：实现者 · 状态：stable · 最近核对：2026-12-14

Protocol-level findings (including the stale `session/follow` example and the
unnecessary `--trusted-host` requirement) are in
[`relay.md`](RELAY-NOTES.md). This file records the connector-side
choices.

## 1. The plugin requires no DSH services (`inject` is empty)

A plugin may declare `inject = ['webServer', 'connection']`, which makes those
services hard requirements for it to load at all. This plugin deliberately does not: the DLP link must keep working if a future DSH renames or
drops a host service. Only `ctx.logger`, `ctx.effect` and `ctx.get` are used, all
optional-chained, and the HTTP routes are attached with

```js
ctx.inject(['webServer'], (scope) => registerMobileLinkRoutes(scope, …))
```

so the link starts regardless and only the routes depend on `webServer`.

## 2. Protected routes use whichever host fence exists

DSH 0.2.2-rc.5 及更早的宿主由 `connection.requestRejection` 做 Host/Origin 检查与浏览器认证，
路由在 handler 内调用它；0.2.3-alpha.1 起该接口移除，路由显式声明 `auth: 'required'`，
由 `webServer` 在进入 handler 之前准入。两条围栏都不存在的宿主上，会签发或撤销凭据的路由
失败关闭返回 403；`GET /mobile-link/status` 作为诊断入口仍可读。新宿主下不再用
`requestRejection` 的缺失判断围栏不存在，否则已认证请求也会被一律 403。

## 3. WebSocket client implementation

The agent uses `globalThis.WebSocket` (Node ≥ 22) with its non-standard
`{ headers }` option, which is how the bearer token is sent without putting a
secret in the URL. If the global is absent it falls back to the `ws` package
resolved from the DSH profile. Both are adapted to the same small interface in
`lib/ws.js`; if neither exists the agent reports
`no WebSocket implementation available` instead of failing obscurely.

## 3b. The relay URL keeps its path prefix

The relay is published as `https://relay.example.com/dsh-link`, so the
configured `relayUrl` carries a path. `joinRelayPath` / `agentEndpoint` /
`pairCodeEndpoint` append `link/agent` and `pair/code` **to** that path instead of
replacing it, and a trailing slash is normalised away:

| configured `relayUrl` | dialled agent endpoint | pairing endpoint |
|---|---|---|
| `wss://relay.example.com/dsh-link` | `wss://relay.example.com/dsh-link/link/agent` | `https://relay.example.com/dsh-link/pair/code` |
| `wss://relay.example.com/dsh-link/` | `wss://relay.example.com/dsh-link/link/agent` | `https://relay.example.com/dsh-link/pair/code` |
| `wss://host` | `wss://host/link/agent` | `https://host/pair/code` |
| `ws://127.0.0.1:8787` | `ws://127.0.0.1:8787/link/agent` | `http://127.0.0.1:8787/pair/code` |

Covered by `test/dlp.test.js` and `test/state.test.js`; the integration run mounts
the relay under `/dsh-link` and drives the real agent through it.

The pairing deep link is `dsh://pair?relay=<relay-url>&code=<code>` — the full
prefixed URL, so the phone reaches `/pair/claim` and `/link/device` under the same
base. `agentId` stays a sibling JSON field rather than a query parameter.

## 4. The agent always dials loopback

Whatever host `endpoint.json` contains, the agent keeps only the port and dials
`http://127.0.0.1:<port>`, because the `dsh-auth-*` cookie is bound to the
authority it was issued for. An explicit `dshUrl` override is honoured verbatim
(that is the escape hatch for a deliberately non-loopback setup).

## 5. Deliberately no client bundle and no UI

The plugin ships no browser code and no `tapIndex` injection: the desktop UI is
expected to change; a JSON status route
plus the QR payload string lets any UI (or a future iOS "pair from desktop"
flow) consume it without pinning the plugin to a DOM shape.

## 6. Identity is read on every reconnect

`resolveIdentity()` runs inside each connection attempt rather than once at boot,
so an operator who provisions `agent.json` after DSH has already started is
picked up automatically, and a rotated secret is used on the next reconnect
instead of requiring a DSH restart.

## 7. `$events` delivery channel

As described in `relay.md` §10: unsolicited `event` frames until the
device opens `$events`, then `item` frames on that stream id, with the cached
`ready` item replayed as the first item so the device always learns its
`clientId`.

## 7b. 事件回答必须和事件流属于同一认证 Peer（DSH 0.3）

DSH 0.3 把 `clientId` 绑在打开 `$events` 的认证 Peer 上。`$events/result` 必须由同一 Peer 提交，
否则宿主返回 `gateway/interactions-forbidden`（`Remote event result belongs to another Peer`），
用户已经选择的问题在宿主侧仍保持等待。0.3 的 `<base>/?token=…` 每调用一次就签发一个新的浏览器
登录 Peer，因此连接器遵守以下三条：

- mux 存活且端点地址未变时，`refresh()` 复用当前 cookie，不再重新登录；
- 强制登录换了 cookie 时，关闭旧 mux，让各设备重开 `$events` 时用新 Peer 重建；
- 打开 mux 时若有认证刷新尚未完成，先等它结束；凭据中途改变则关闭本次连接并重试。

## 8. Directory-flow slots have two owners across DSH generations

The connector's bundle patch disables `directory-picker-auto` and mounts the
browse backend directly, because `directoryPicker/list` (the phone's directory
browser) exists only on the browse backend. In DSH 0.2 the browse client also
filled the workspace directory-flow slots. DSH 0.3.0-rc.2 moved those
occupancies into `directory-picker-auto`'s browser half and left the browse
client registering only the `directory.browser.web` Factory. With auto
disabled, all three slots are empty and the desktop "add workspace" entries
disappear.

`plugins/mobile-link/lib/client.js` therefore fills them only when the host
offers the browse surface as a `directory.browser.web` Factory (0.3's shape)
and all three slots are empty: it registers the unified `directory.browser`
Factory, routed to `directory.browser.web`, and occupies the three slots with
it. Old hosts — including 0.2.2-rc.5, which also declares all three slots — do
not register that Factory and their browse client already occupies the slots,
so nothing is registered there. The registrations belong to the connector
client's fiber and are removed on disable/unload. Since client plugins activate
concurrently, when the Factory is not there yet the check reruns after
`ctx.loader.await()` settles the client graph.

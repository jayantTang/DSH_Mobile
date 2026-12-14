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

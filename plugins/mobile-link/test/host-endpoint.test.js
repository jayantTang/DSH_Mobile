/**
 * 两代宿主的端点发现：
 *   - 0.2.2-rc.5 及更早：connection.authenticatedUrl；
 *   - 0.2.3-alpha.1 起：webserver/entry-url 由 Token 插件追加带令牌入口。
 *
 * 夹具只模拟接口是否存在，不从当前安装的 DSH 反推旧版形态。
 */
import assert from 'node:assert/strict'
import test from 'node:test'

import { hostServiceResolver, loopbackUrlFromEntries } from '../lib/host-endpoint.js'

const WEB_SERVER = { port: 58321 }

test('legacy hosts use connection.authenticatedUrl and do not emit the entry event', () => {
  let emitted = 0
  const resolve = hostServiceResolver({
    webServer: WEB_SERVER,
    connection: { authenticatedUrl: (base) => `${base}/?token=legacy-token` },
    emit: () => { emitted += 1 },
  })
  assert.equal(resolve(), 'http://127.0.0.1:58321/?token=legacy-token')
  assert.equal(emitted, 0, '旧宿主有直接接口时不必走事件')
})

test('0.3.0 hosts collect the authenticated entry from webserver/entry-url', () => {
  let emitted
  const resolve = hostServiceResolver({
    webServer: WEB_SERVER,
    // 0.3.0 的 connection 仍在，但不再有 authenticatedUrl。
    connection: {},
    emit(thisArg, event, baseUrl, entries) {
      emitted = { thisArg, event, baseUrl }
      entries.push({
        label: 'dsh web',
        url: 'http://127.0.0.1:58321/?token=current-token',
        open: true,
      })
    },
  })
  assert.equal(resolve(), 'http://127.0.0.1:58321/?token=current-token')
  assert.equal(emitted.thisArg, WEB_SERVER)
  assert.equal(emitted.event, 'webserver/entry-url')
  assert.equal(emitted.baseUrl, 'http://127.0.0.1:58321')
})

test('an entry that advertises a public URL still resolves to the bound loopback port', () => {
  const resolve = hostServiceResolver({
    webServer: WEB_SERVER,
    connection: {},
    emit(_thisArg, _event, _baseUrl, entries) {
      entries.push({ label: 'dsh web', url: 'https://public.example.com/?token=t%20x' })
    },
  })
  assert.equal(resolve(), 'http://127.0.0.1:58321/?token=t%20x')
})

test('entries without a launch token are ignored', () => {
  const resolve = hostServiceResolver({
    webServer: WEB_SERVER,
    connection: {},
    emit(_thisArg, _event, _baseUrl, entries) {
      entries.push({ label: 'no token', url: 'http://127.0.0.1:58321/' })
      entries.push({ label: 'bad url', url: 'not a url' })
    },
  })
  assert.equal(resolve(), undefined)
})

test('a host with neither interface fails with no address rather than a fake one', () => {
  const resolve = hostServiceResolver({ webServer: WEB_SERVER, connection: {} })
  assert.equal(resolve(), undefined)
})

test('an entry event that throws is not fatal', () => {
  const resolve = hostServiceResolver({
    webServer: WEB_SERVER,
    connection: {},
    emit: () => { throw new Error('no listener') },
    logger: { warn() {} },
  })
  assert.equal(resolve(), undefined)
})

test('the resolver waits until webServer reports a port', () => {
  const resolve = hostServiceResolver({
    webServer: {},
    connection: { authenticatedUrl: () => 'should not be used' },
    logger: { debug() {} },
  })
  assert.equal(resolve(), undefined)
})

test('repeated resolutions after a hot reload do not depend on cached state', () => {
  let calls = 0
  const resolver = () => hostServiceResolver({
    webServer: WEB_SERVER,
    connection: {},
    emit(_thisArg, _event, _baseUrl, entries) {
      calls += 1
      entries.push({ label: 'dsh web', url: 'http://127.0.0.1:58321/?token=same-process' })
    },
  })
  assert.equal(resolver()(), 'http://127.0.0.1:58321/?token=same-process')
  assert.equal(resolver()(), 'http://127.0.0.1:58321/?token=same-process')
  assert.equal(calls, 2, '每次重新装配都按宿主当前接口取地址')
})

test('loopbackUrlFromEntries validates its inputs', () => {
  assert.equal(loopbackUrlFromEntries(undefined, 1), undefined)
  assert.equal(loopbackUrlFromEntries([], 0), undefined)
  assert.equal(loopbackUrlFromEntries([{ url: 'http://127.0.0.1:1/?token=' }], 1), undefined)
})

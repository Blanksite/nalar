import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import test from 'node:test'
import { createSetup, saveSecrets } from '../src/telegram-setup.mjs'

const token = '1122334455:fake_test_token_only'
const id = '5544332211'
const username = 'NalarOfflineBot'
const host = '127.0.0.1:4178'
const bot = 'TELEGRAM_BOT_TOKEN'
const recipient = 'TELEGRAM_CHAT_ID'
const failure = () => { throw new Error('private-diagnostic ' + token + ' ' + id) }

// Exercise the HTTP request handler without a listening socket. Both external
// services are injected, including every CLI command used for secret storage.
function setup(t, { identify = async () => username, find = async () => id, run = () => '[]' } = {}) {
  const client = { getBotName: t.mock.fn(identify), findPrivateChat: t.mock.fn(find) }
  const api = t.mock.fn(() => client)
  const cli = t.mock.fn(run)
  const store = t.mock.fn((value, chat) => saveSecrets(value, chat, cli))
  const { server, key } = createSetup({ api, store })
  t.mock.method(server, 'address', () => ({ port: 4178 }))
  const [handle] = server.listeners('request')
  const headers = { host, origin: 'http://' + host, 'content-type': 'application/json', 'x-nalar-setup': key }

  async function post(url, body = {}, overrides = {}, method = 'POST') {
    const payload = typeof body === 'string' ? body : JSON.stringify(body)
    const req = Object.assign(Readable.from([Buffer.from(payload)]), { url, method, headers: { ...headers, ...overrides } })
    const response = {
      headers: {},
      setHeader(name, value) { this.headers[name.toLowerCase()] = value },
      writeHead(status) { this.status = status },
      end(bytes) { this.body = JSON.parse(bytes) },
    }
    await handle(req, response)
    const output = JSON.stringify(response)
    for (const value of [key, token, id, 'private-diagnostic']) assert.ok(!output.includes(value))
    assert.equal(response.headers['cache-control'], 'no-store')
    assert.equal(response.headers['referrer-policy'], 'no-referrer')
    return response
  }
  return { api, client, store, cli, post }
}

test('setup requires the exact loopback origin, host, session key, POST and JSON before touching a bot', async t => {
  const { api, store, post } = setup(t)
  const wrongSession = createSetup({ api, store }).key
  for (const headers of [
    { host: 'localhost:4178' }, { origin: 'https://outside.invalid' }, { origin: undefined },
    { 'content-type': 'text/plain' }, { 'x-nalar-setup': undefined }, { 'x-nalar-setup': wrongSession },
  ]) assert.equal((await post('/pair', { token }, headers)).status, 403)
  assert.equal((await post('/pair', {}, {}, 'GET')).status, 403)
  assert.equal((await post('/pair', { token: 'x'.repeat(600) })).status, 413)
  assert.equal((await post('/other', { token })).status, 404)
  assert.equal(api.mock.callCount(), 0)
  assert.equal(store.mock.callCount(), 0)
})

test('invalid pairing and untrusted bot diagnostics never create a pending recipient', async t => {
  const { post, client, store } = setup(t, { identify: failure })
  assert.equal((await post('/pair', '{bad JSON')).status, 400)
  assert.equal((await post('/pair', { token })).status, 400)
  assert.equal((await post('/confirm', { chatId: id })).status, 400)
  assert.equal(client.findPrivateChat.mock.callCount(), 0)
  assert.equal(store.mock.callCount(), 0)
})

test('only a matching private start can configure delivery, and only once', async t => {
  let start
  const { api, post, store, cli, client } = setup(t, { find: async code => code === start ? id : null })
  assert.equal((await post('/confirm')).status, 400)
  const pair = await post('/pair', { token: ' ' + token + ' ' })
  assert.equal(pair.status, 200)
  assert.equal(pair.body.name, username)
  assert.match(pair.body.code, /^[A-Za-z0-9_-]{20,64}$/)
  assert.deepEqual(api.mock.calls[0].arguments, [token])
  assert.equal((await post('/confirm', { chatId: id, code: pair.body.code })).status, 400)
  assert.equal(store.mock.callCount(), 0)
  start = pair.body.code
  assert.equal((await post('/confirm', {}, { origin: 'https://outside.invalid' })).status, 403)
  assert.equal((await post('/confirm', {}, { 'x-nalar-setup': start })).status, 403)
  assert.equal(client.findPrivateChat.mock.callCount(), 1)
  const result = await post('/confirm')
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { result: 'queued' })
  assert.deepEqual(store.mock.calls[0].arguments, [token, id])
  assert.deepEqual(cli.mock.calls.at(-1).arguments[0], ['workflow', 'run', 'nalar.yml', '--ref', 'main'])
  assert.equal((await post('/confirm')).status, 409)
  assert.equal((await post('/pair', { token })).status, 409)
  assert.equal(store.mock.callCount(), 1)
})

test('a fresh pair replaces its previous code and an expired code cannot confirm', async t => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const { post, client, store } = setup(t)
  const first = await post('/pair', { token })
  const next = await post('/pair', { token })
  assert.notEqual(first.body.code, next.body.code)
  now += 16 * 60_000
  assert.equal((await post('/confirm')).status, 400)
  assert.equal(client.findPrivateChat.mock.callCount(), 0)
  assert.equal(store.mock.callCount(), 0)
})

test('overlapping confirmations cannot enqueue duplicate jobs', async t => {
  const started = Promise.withResolvers()
  const pending = Promise.withResolvers()
  const { post, store } = setup(t, { find: () => { started.resolve(); return pending.promise } })
  await post('/pair', { token })
  const first = post('/confirm')
  await started.promise
  assert.equal((await post('/confirm')).status, 409)
  assert.equal(store.mock.callCount(), 0)
  pending.resolve(id)
  assert.equal((await first).status, 200)
  assert.equal(store.mock.callCount(), 1)
})

test('gh receives secret values as separate stdin inputs before the workflow runs', () => {
  const calls = []
  const result = saveSecrets(token, id, (args, stdin) => {
    calls.push({ args, stdin })
    return JSON.stringify([{ name: 'UNRELATED' }])
  })
  assert.equal(result, 'queued')
  assert.deepEqual(calls[0].args, ['secret', 'list', '--json', 'name'])
  const writes = calls.filter(({ args }) => args[1] === 'set')
  assert.equal(writes.length, 2)
  for (const [name, value] of [[bot, token], [recipient, id]]) {
    const write = writes.find(({ args }) => args[2] === name)
    assert.deepEqual(write, { args: ['secret', 'set', name], stdin: value })
  }
  for (const { args } of calls) assert.ok(!args.join(' ').includes(token) && !args.join(' ').includes(id))
  assert.deepEqual(calls.at(-1).args, ['workflow', 'run', 'nalar.yml', '--ref', 'main'])
})

test('either existing repository secret blocks setup before any writes', async t => {
  for (const name of [bot, recipient]) {
    const { post, cli } = setup(t, { run: () => JSON.stringify([{ name }]) })
    await post('/pair', { token })
    assert.equal((await post('/confirm')).status, 409)
    assert.deepEqual(cli.mock.calls.map(call => call.arguments[0]), [['secret', 'list', '--json', 'name']])
  }
})

test('private chat and storage failures are redacted and do not dispatch the workflow', async t => {
  for (const options of [
    { find: failure }, { run: failure }, { run: () => 'private-diagnostic ' + token },
    { run: args => args[2] === bot ? failure() : '[]' },
    { run: args => args[2] === recipient ? failure() : '[]' },
  ]) {
    const { post, cli } = setup(t, options)
    await post('/pair', { token })
    assert.equal((await post('/confirm')).status, 400)
    assert.ok(cli.mock.calls.every(call => call.arguments[0][0] !== 'workflow'))
  }
})

test('a failed dispatch falls back to scheduled delivery without repeating setup', async t => {
  const { post, store } = setup(t, { run: args => args[0] === 'workflow' ? failure() : '[]' })
  await post('/pair', { token })
  const result = await post('/confirm')
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { result: 'scheduled' })
  assert.equal((await post('/confirm')).status, 409)
  assert.equal(store.mock.callCount(), 1)
})

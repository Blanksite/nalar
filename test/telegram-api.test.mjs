import test from 'node:test'
import assert from 'node:assert/strict'
import { telegramApi, TelegramApiError } from '../src/telegram-api.mjs'

const token = '123456789:secret-test_key'
const code = 'Nalar_test-42'
const id = 4_294_967_300
const receipt = { message_id: 7, chat: { type: 'private', id } }
const ok = result => Response.json({ ok: true, result })
const incoming = (who = id, text = '/start ' + code) => ({
  text, from: { id: who, is_bot: false }, chat: { type: 'private', id: who },
})

function mock(reply) {
  const calls = []
  const api = telegramApi(token, { fetchImpl: async (url, options) => {
    calls.push({ url, ...options, body: JSON.parse(options.body) })
    return reply()
  } })
  return { api, calls }
}

function fails(kind) {
  return error => {
    assert.ok(error instanceof TelegramApiError)
    assert.equal(error.kind, kind)
    assert.doesNotMatch(error.stack + JSON.stringify(error), /secret|api\.telegram\.org|Nalar_test|private report/)
    assert.equal(error.cause, undefined)
    return true
  }
}

test('getMe uses the fixed API and accepts only bare bot usernames', async () => {
  const { api, calls } = mock(() => ok({ is_bot: true, username: 'Nalar_42Bot' }))
  assert.equal(await api.getBotName(), 'Nalar_42Bot')
  assert.equal(calls[0].url, 'https://api.telegram.org/bot' + token + '/getMe')
  assert.deepEqual(calls[0].body, {})
  for (const username of ['@NalarBot', 'NalarBot?secret', 'ae', 'Nalar', 'a'.repeat(30) + 'Bot', ['NalarBot']]) {
    await assert.rejects(mock(() => ok({ is_bot: true, username })).api.getBotName(), fails('invalid'))
  }
  await assert.rejects(mock(() => ok({ is_bot: false, username: 'NalarBot' })).api.getBotName(), fails('invalid'))
})

test('pairing reads the pending queue once without consuming it or transmitting the code', async () => {
  const { api, calls } = mock(() => ok([
    { message: incoming(123, 'Hello') }, { message: incoming(id, '/nalar ' + code) },
    { message: incoming() }, { message: incoming(333, '/start other') },
  ]))
  assert.equal(await api.findPrivateChat(code), String(id))
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.telegram.org/bot' + token + '/getUpdates')
  assert.deepEqual(calls[0].body, { limit: 100, timeout: 0 })
  assert.ok(calls[0].signal instanceof AbortSignal)
  assert.equal(calls[0].redirect, 'error')
})

test('only direct, exact commands from a human in their own private chat count', async () => {
  const messages = [
    ...['/start', '/start  ' + code, '/start ' + code + ' ', '/START ' + code, '/start ' + code + '\n',
      '/nalar ' + code + ' now', '/start@NalarBot ' + code, '/nalar ' + code.toLowerCase()].map(text => incoming(id, text)),
    ...['group', 'supergroup', 'channel'].map(type => ({ ...incoming(), chat: { type, id } })),
    ...[-1, 0, true, '123', 1.5, Number.MAX_SAFE_INTEGER + 1].map(who => incoming(who)),
    { ...incoming(), from: { id, is_bot: true } }, { ...incoming(), from: { id } },
    { ...incoming(), from: { id: 333, is_bot: false } }, { ...incoming(), forward_origin: {} },
    { ...incoming(), via_bot: {} }, { ...incoming(), sender_chat: {} }, { ...incoming(), business_connection_id: 'xx' },
  ]
  const updates = messages.map(message => ({ message }))
  updates.push({ edited_message: incoming() }, { channel_post: incoming() }, null)
  assert.equal(await mock(() => ok(updates)).api.findPrivateChat(code), null)
  assert.equal(await mock(() => ok([])).api.findPrivateChat(code), null)
  assert.equal(await mock(() => ok([{ message: incoming() }])).api.findPrivateChat(code), String(id))
})

test('multiple private recipients or an invalid response never select a recipient', async () => {
  const ambiguous = mock(() => ok([{ message: incoming() }, { message: incoming(20, '/nalar ' + code) }]))
  await assert.rejects(ambiguous.api.findPrivateChat(code), fails('invalid'))
  for (const result of [null, {}, Array(101).fill({ message: incoming() })]) {
    await assert.rejects(mock(() => ok(result)).api.findPrivateChat(code), fails('retry'))
  }
})

test('send posts one plain message to a positive user ID with previews off', async () => {
  const text = '<b>private report</b> *metrics* https://example.org/'
  for (const chat of [id, String(id)]) {
    const { api, calls } = mock(() => ok(receipt))
    assert.equal(await api.send(chat, text), true)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'https://api.telegram.org/bot' + token + '/sendMessage')
    assert.equal(calls[0].method, 'POST')
    assert.equal(calls[0].headers['Content-Type'], 'application/json')
    assert.equal(calls[0].redirect, 'error')
    assert.equal(calls[0].credentials, 'omit')
    assert.ok(calls[0].signal instanceof AbortSignal)
    assert.deepEqual(calls[0].body, { chat_id: id, text, link_preview_options: { is_disabled: true } })
  }
})

test('unsafe tokens, invalid codes, group IDs and invalid reports fail locally', async () => {
  for (const bad of ['', '123:secret/../../', '123:secret?x', '123:secret@fake', '123:secret\n', [token]]) {
    assert.throws(() => telegramApi(bad, { fetchImpl: assert.fail }), fails('invalid'))
  }
  const { api, calls } = mock(() => ok(receipt))
  for (const bad of ['', 'a b', 'x'.repeat(65), [code], undefined]) {
    await assert.rejects(api.findPrivateChat(bad), fails('invalid'))
  }
  for (const bad of ['@channel', '-100', '0', '011', '1e2', '123 ', 0, -1, 1.5, true, [id], 2 ** 53, '9007199254740993']) {
    await assert.rejects(api.send(bad, 'private report'), fails('invalid'))
  }
  for (const text of [null, '   ', 'x'.repeat(4097), ['secret']]) {
    await assert.rejects(api.send(id, text), fails('invalid'))
  }
  assert.equal(calls.length, 0)
})

test('only a confirmed private receipt for the requested recipient counts as delivery', async () => {
  for (const result of [
    null, true, {}, { ...receipt, message_id: 0 }, { ...receipt, message_id: '7' },
    { ...receipt, chat: { id: id + 1, type: 'private' } }, { ...receipt, chat: { id, type: 'group' } },
  ]) {
    await assert.rejects(mock(() => ok(result)).api.send(id, 'private report'), fails('uncertain'))
  }
  await assert.rejects(mock(() => Response.json({ ok: 'true', result: receipt })).api.send(id, 'private report'), fails('uncertain'))
})

test('delivery failures are sanitized and never retried automatically', async () => {
  for (const [kind, reply] of [
    ['invalid', () => Response.json({ description: 'secret' }, { status: 403 })],
    ['invalid', () => Response.json({ ok: false, error_code: 400, description: token })],
    ['retry', () => new Response('secret', { status: 429 })],
    ['retry', () => Response.json({ ok: false, error_code: 429, description: token })],
    ['uncertain', () => new Response(token, { status: 503 })],
    ['uncertain', () => new Response('secret', { status: 408 })],
    ['uncertain', () => Response.redirect('https://example.org/')],
    ['uncertain', () => new Response('secret')],
    ['uncertain', () => new Response(new Uint8Array(2 * 1024 * 1024 + 1))],
    ['uncertain', () => { throw new Error('https://api.telegram.org/bot' + token + ' private report') }],
  ]) {
    const { api, calls } = mock(reply)
    await assert.rejects(api.send(id, 'private report'), fails(kind))
    assert.equal(calls.length, 1)
  }
  const { api } = mock(() => { throw new Error(token + code) })
  await assert.rejects(api.getBotName(), fails('retry'))
  await assert.rejects(api.findPrivateChat(code), fails('retry'))
})

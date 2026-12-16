const messages = {
  invalid: 'Telegram rejected the request. Check the bot and private chat settings.',
  retry: 'Telegram is temporarily unavailable. Try again later.',
  uncertain: 'Telegram delivery is unconfirmed. Check the chat before sending again.',
}

export class TelegramApiError extends Error {
  constructor(kind) {
    if (typeof kind !== 'string' || !Object.hasOwn(messages, kind)) kind = 'uncertain'
    super(messages[kind])
    this.name = 'TelegramApiError'
    this.kind = kind
  }
}

const positive = id => Number.isSafeInteger(id) && id > 0

function rejection(status, fallback) {
  if (status === 429) return 'retry'
  if (Number.isInteger(status) && status >= 400 && status < 500 && status !== 408 && status !== 499) return 'invalid'
  return fallback
}

async function readJson(response) {
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.byteLength
    if (size > 2 * 1024 * 1024) throw new Error()
    chunks.push(chunk)
  }
  return JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(Buffer.concat(chunks, size)))
}

export function telegramApi(token, { fetchImpl = fetch } = {}) {
  if (typeof token !== 'string' || !/^[1-9]\d{0,15}:[A-Za-z0-9_-]{1,128}$/.test(token)) {
    throw new TelegramApiError('invalid')
  }

  async function request(method, params = {}) {
    // A failed lookup can be repeated. A failed send may already have arrived.
    const fallback = method === 'sendMessage' ? 'uncertain' : 'retry'
    let failure = fallback
    try {
      const response = await fetchImpl('https://api.telegram.org/bot' + token + '/' + method, {
        method: 'POST', redirect: 'error', credentials: 'omit',
        signal: AbortSignal.timeout(method === 'getUpdates' ? 5_000 : 10_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      })
      if (!response.ok || response.redirected) {
        if (!response.redirected) failure = rejection(response.status, fallback)
        await response.body?.cancel()
      } else {
        const body = await readJson(response)
        if (body?.ok === true) return body.result
        if (body?.ok === false) failure = rejection(body.error_code, fallback)
      }
    } catch {
      // Network and parsing exceptions may contain the token, URL or private messages.
    }
    throw new TelegramApiError(failure)
  }

  return {
    async getBotName() {
      const bot = await request('getMe')
      if (bot?.is_bot !== true || typeof bot.username !== 'string' || !/^[a-z0-9_]{2,29}bot$/i.test(bot.username)) {
        throw new TelegramApiError('invalid')
      }
      return bot.username
    },

    async findPrivateChat(code) {
      if (typeof code !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(code)) throw new TelegramApiError('invalid')
      // Telegram returns the first 100 pending updates. Any offset could discard
      // earlier messages. Leave the queue and the bot's subscriptions unchanged.
      const updates = await request('getUpdates', { limit: 100, timeout: 0 })
      if (!Array.isArray(updates) || updates.length > 100) throw new TelegramApiError('retry')
      const matches = new Set()
      for (const update of updates) {
        const msg = update?.message
        if (msg?.text !== '/start ' + code && msg?.text !== '/nalar ' + code) continue
        if (msg.chat?.type !== 'private' || !positive(msg.chat.id) || msg.from?.is_bot !== false ||
            msg.from.id !== msg.chat.id || msg.sender_chat || msg.forward_origin || msg.via_bot || msg.business_connection_id) continue
        matches.add(String(msg.chat.id))
      }
      if (matches.size > 1) throw new TelegramApiError('invalid')
      return matches.values().next().value ?? null
    },

    async send(chatId, text) {
      const id = typeof chatId === 'string' && /^[1-9]\d{0,15}$/.test(chatId) ? Number(chatId) : chatId
      if (!positive(id) || typeof text !== 'string' || !text.trim() || text.length > 8192 || [...text].length > 4096) {
        throw new TelegramApiError('invalid')
      }
      const message = await request('sendMessage', { chat_id: id, text, link_preview_options: { is_disabled: true } })
      if (!positive(message?.message_id) || message.chat?.type !== 'private' || message.chat.id !== id) {
        throw new TelegramApiError('uncertain')
      }
      return true
    },
  }
}

import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { telegramApi, TelegramApiError } from './telegram-api.mjs'

const repo = 'Blanksite/nalar'
const secret = () => randomBytes(24).toString('base64url')
const assets = new Map([
  ['/', ['setup/telegram.html', 'text/html; charset=utf-8']],
  ['/setup.js', ['setup/telegram.js', 'text/javascript; charset=utf-8']],
  ['/setup.css', ['setup/telegram.css', 'text/css']],
  ['/nalar.png', ['assets/nalar.png', 'image/png']],
  ['/jakarta.woff2', ['web/jakarta.woff2', 'font/woff2']],
])

// Pass credentials to gh on stdin only. Never expose subprocess diagnostics to the browser.
function github(args, input) {
  return execFileSync('gh', [...args, '--repo', repo], {
    input, encoding: 'utf8', timeout: 20_000, windowsHide: true,
    env: { ...process.env, GH_PROMPT_DISABLED: '1', GH_DEBUG: '' },
    stdio: ['pipe','pipe','pipe'],
  })
}

export function saveSecrets(token, chatId, run = github) {
  const names = JSON.parse(run(['secret','list','--json','name'])).map(item => item.name)
  const bot = 'TELEGRAM_BOT_TOKEN'
  const recipient = 'TELEGRAM_CHAT_ID'
  if (names.includes(bot) || names.includes(recipient)) return 'exists'
  run(['secret','set',recipient],chatId)
  try {
    run(['secret','set',bot],token)
  } catch {
    // The recipient was created in this invocation. Do not overwrite pre-existing settings.
    try { run(['secret','delete',recipient]) } catch {}
    throw new Error('GitHub could not save the bot token.')
  }
  try {
    run(['workflow','run','nalar.yml','--ref','main'])
    return 'queued'
  } catch {
    return 'scheduled'
  }
}

export function createSetup({ api = telegramApi, store = saveSecrets, key = secret() } = {}) {
  let pending, busy = false, complete = false
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    const reply = (status, data) => {
      res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(data))
    }
    if (req.headers.host !== host) return reply(403,{})
    if (req.method === 'GET' && assets.has(req.url)) {
      const [path, type] = assets.get(req.url)
      try {
        const bytes = await readFile(new URL('../' + path,import.meta.url))
        res.writeHead(200,{'Content-Type':type})
        return res.end(bytes)
      } catch { return reply(500,{}) }
    }
    if (req.method !== 'POST' || req.headers.origin !== 'http://' + host ||
        req.headers['content-type'] !== 'application/json' || req.headers['x-nalar-setup'] !== key) {
      return reply(403,{error:'Open the original setup link on this computer.'})
    }
    if (busy || complete) return reply(409,{error:'Setup is in progress or already complete.'})
    busy = true
    try {
      let body = ''
      for await (const chunk of req) {
        body += chunk.toString()
        if (body.length > 512) return reply(413,{error:'Request too large.'})
      }
      if (req.url === '/pair') {
        pending = null
        const token = JSON.parse(body)?.token?.trim()
        const client = api(token)
        const name = await client.getBotName()
        pending = { client, token, code:secret(), until:Date.now() + 15 * 60_000 }
        return reply(200,{name,code:pending.code})
      }
      if (req.url !== '/confirm') return reply(404,{})
      if (!pending || pending.until < Date.now()) {
        pending = null
        return reply(400,{error:'The link has expired. Start again with the original setup link.'})
      }
      const id = await pending.client.findPrivateChat(pending.code)
      if (!id) return reply(400,{error:'No match yet. Tap Start in the private bot chat or send the command shown below, then try again.'})
      const result = store(pending.token,id)
      if (result === 'exists') return reply(409,{error:'Telegram secrets already exist in this repo. Nothing was overwritten.'})
      pending = null
      complete = true
      return reply(200,{result})
    } catch (error) {
      const detail = error instanceof TelegramApiError ? error.message :
        req.url === '/pair' ? 'Check the token and try again.' : 'Could not save the connection. Check gh access to Blanksite/nalar.'
      return reply(400,{error:detail})
    } finally { busy = false }
  })
  server.on('close',()=>{pending = null})
  return { server, key }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const {server,key} = createSetup()
  server.listen(4178,'127.0.0.1',()=>{
    console.log('Open on this computer within one hour: http://127.0.0.1:4178/#' + key)
  })
  setTimeout(()=>server.close(),60*60_000).unref()
}

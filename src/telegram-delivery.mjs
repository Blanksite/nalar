import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { telegramApi, TelegramApiError } from './telegram-api.mjs'
import { telegramBrief } from './telegram-brief.mjs'

const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone:'Asia/Jakarta', year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', minute:'2-digit', hourCycle:'h23',
})

// Reserve the edition before sending. If a connection breaks after Telegram
// might have accepted the request, never automatically duplicate that message.
export async function deliver({now=new Date(), token, chatId, store, api=telegramApi}) {
  if (!token && !chatId) return 'disabled'
  if (!token || !/^[1-9]\d{0,15}$/.test(chatId) || !Number.isSafeInteger(Number(chatId))) {
    throw new Error('Both Telegram secrets must be valid.')
  }
  const [date, time] = clock.format(now).split(' ')
  if (time < '08:00') return 'before-window'
  const record = await store.receipt()
  if (record) {
    if (!['reserved','sent','retry'].includes(record.status) ||
        typeof record.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.date) ||
        !Number.isFinite(Date.parse(record.date)) || record.date > date) throw new Error('Invalid delivery receipt.')
    if (record.date === date && record.status !== 'retry') return record.status === 'sent' ? 'already-sent' : 'unconfirmed'
  }
  const edition = await store.edition(date)
  const text = telegramBrief({date, ...edition})
  const bot = api(token)
  await store.mark({date,status:'reserved'})
  try {
    if (await bot.send(chatId,text) !== true) throw new TelegramApiError('uncertain')
  } catch (error) {
    if (error instanceof TelegramApiError && error.kind !== 'uncertain') {
      await store.mark({date,status:'retry'})
      throw error
    }
    throw new TelegramApiError('uncertain')
  }
  await store.mark({date,status:'sent'})
  return 'sent'
}

// A fresh, isolated git index in RUNNER_TEMP contains the archived reports.
// Only a day and status go into the public receipt. Git never sees bot credentials.
export function gitStore(folder) {
  const { TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, ...env } = process.env
  const git = (...args) => execFileSync('git', args, {
    cwd: folder, env, encoding:'utf8',stdio:['ignore','pipe','pipe'], timeout:30_000,
  })
  return {
    async receipt() {
      if (!git('ls-tree','--name-only','HEAD','--','dispatch.json').trim()) return null
      const value = JSON.parse(git('show','HEAD:dispatch.json'))
      if (!value) throw new Error('Empty delivery receipt.')
      return value
    },
    async edition(date) {
      const markdown = git('show','HEAD:daily/' + date + '.md')
      // When coverage expands during a day, the first connection can use
      // the larger, timestamped scan without editing the frozen morning file.
      const latest = await readFile(join(folder,'latest.md'),'utf8')
      const size = body => Number(body.match(/^\*\*Reality Check\*\* · \d+\/(\d+) current,/m)?.[1] ?? 0)
      if (size(latest) > size(markdown)) return {markdown:latest,scan:git('rev-parse','HEAD').trim()}
      return { markdown }
    },
    async mark({date,status}) {
      await writeFile(join(folder,'dispatch.json'),JSON.stringify({date,status}) + '\n')
      git('add','--','dispatch.json')
      git('-c','user.name=github-actions[bot]','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com',
        'commit','-m','Record daily delivery status for ' + date)
      git('-c','credential.helper=','-c','credential.helper=!gh auth git-credential','push','origin','HEAD:refs/heads/nalar-reports')
    },
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const status = await deliver({
      token:process.env.TELEGRAM_BOT_TOKEN, chatId:process.env.TELEGRAM_CHAT_ID,
      store:gitStore(process.env.NALAR_REPORT_DIR),
    })
    console.log('Telegram delivery · ' + status)
    if (status === 'unconfirmed') console.warn('::warning::Check the private chat before considering a manual resend.')
  } catch (error) {
    console.error(error instanceof TelegramApiError ? error.message : 'Telegram delivery could not complete. Check settings and archive.')
    process.exitCode = 1
  }
}

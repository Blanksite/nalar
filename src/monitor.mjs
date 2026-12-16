import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { collect } from './sources.mjs'
import { scanReality } from './reality-monitor.mjs'
import { discoverPromises, renderDiscovery } from './discovery.mjs'
import { scanPromises } from './promise-monitor.mjs'
import { formatDay } from './checks.mjs'

const directory = fileURLToPath(new URL('../.nalar/monitor/', import.meta.url))
const reports = 'https://github.com/Blanksite/nalar/blob/nalar-reports/'
const jakarta = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const dayMs = 86_400_000

// A new checkout has no state. Reject a damaged checkpoint instead of
// resetting the baseline or replacing a previously published daily report.
function validate(state, now) {
  const record = item => item && typeof item === 'object' && !Array.isArray(item)
  if (state === null) return
  if (state?.version !== 1 || !record(state.reality) || !record(state.promises) ||
      !Number.isFinite(Date.parse(state.scannedAt)) || Date.parse(state.scannedAt) > now.getTime() ||
      !(state.lastBrief === null || (typeof state.lastBrief === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(state.lastBrief) && Number.isFinite(Date.parse(state.lastBrief)) &&
      state.lastBrief <= jakarta.format(now).slice(0, 10))) ||
      !Array.isArray(state.scans) || state.scans.some(x => !record(x) ||
        !Number.isFinite(Date.parse(x.at)) || Date.parse(x.at) > now.getTime() || typeof x.partial !== 'boolean')) {
    throw new Error('Invalid or future monitor state. Check state.json and the system clock.')
  }
}

// Only the public watchlist is read. A local Promise Tracker database is never an input.
export async function runScan({ now = new Date(), previous = null, gather = collect, watch = scanPromises, discover = discoverPromises, xToken } = {}) {
  validate(previous, now)
  const at = now.toISOString()
  const [date, time] = jakarta.format(now).split(' ')
  const [data, promises, discovery] = await Promise.all([
    gather({ now }),
    watch({ now, previous: previous?.promises ?? {} }),
    discover({ now, previous: previous?.discovery, xToken }),
  ])
  const reality = scanReality({ data, previous: previous?.reality ?? {} })
  const issues = [...reality.errors, ...promises.errors, ...discovery.errors]
  const scans = (previous?.scans ?? [])
    .filter(s => Date.parse(s.at) > now.getTime() - dayMs)
    .map(s => ({ at: new Date(s.at).toISOString(), partial: s.partial }))
  scans.push({ at, partial: issues.length > 0 })
  const hours = new Set(scans.map(s => s.at.slice(0, 13))).size
  const partial = scans.filter(s => s.partial).length
  const lastBrief = previous?.lastBrief ?? null
  // Every run after 08:00 WIB can recover a missed morning run. The date
  // marker and the report become visible in one fast-forward on GitHub.
  const due = time >= '08:00' && lastBrief !== date
  const state = {
    version: 1, scannedAt: at, lastBrief: due ? date : lastBrief,
    scans: scans.slice(-96), reality: reality.state, promises: promises.state, discovery: discovery.state,
  }
  const context = [
    'Checked ' + formatDay(date) + ' at ' + time + ' WIB (Asia/Jakarta). ' +
      (issues.length ? '**Partial coverage.** Check the source notes below.' : 'All configured checks returned data.'),
    '', '**Reality Check** · ' + reality.summary, '', '**Promise Tracker** · ' + promises.summary +
      (discovery.state.entries.length ? ' · ' + discovery.state.entries.length + ' additional auto-detected' : ''),
    '', 'Over the last 24 hours, Nalar ran ' + scans.length + (scans.length === 1 ? ' check' : ' checks') +
      ' across ' + hours + (hours === 1 ? ' distinct hour' : ' distinct hours') +
      '. ' + partial + ' had limited coverage.',
    '', reality.markdown, '', promises.markdown,
    ...promises.errors.map(error => '\n- ' + error),
    '', renderDiscovery(discovery.state, at),
    ...discovery.errors.map(error => '\n- ' + error),
    '', '---', '',
    '[Latest scan](' + reports + 'latest.md) · [Daily archive](https://github.com/Blanksite/nalar/tree/nalar-reports/daily) · ' +
      '[Public watchlist](https://github.com/Blanksite/nalar/blob/main/config/promises.json) · ' +
      '[Method](https://github.com/Blanksite/nalar/blob/main/docs/METODE.md)', '',
  ].join('\n')
  const latest = '# Nalar · Latest scan\n\n' + context
  const brief = due ? '# Nalar · Daily brief · ' + formatDay(date) + '\n\n' + context : null
  return { state, latest, brief, issues }
}

async function save(file, body) {
  await mkdir(dirname(file), { recursive: true })
  const temp = file + '.' + randomUUID()
  await writeFile(temp, body, { flag: 'wx' })
  await rename(temp, file)
}

export async function monitor(folder = directory, options = {}) {
  const file = join(folder, 'state.json')
  let previous = null
  try {
    previous = JSON.parse(await readFile(file, 'utf8'))
    if (previous === null) throw new Error('Empty monitor checkpoint.')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const result = await runScan({ ...options, previous })
  await save(join(folder, 'latest.md'), result.latest)
  if (result.brief) {
    await save(join(folder, 'daily', result.state.lastBrief + '.md'), result.brief)
    await save(join(folder, 'README.md'), result.brief)
  }
  await save(file, JSON.stringify(result.state, null, 2) + '\n')
  return result
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const xToken = process.env.NALAR_X_BEARER_TOKEN
  const run = await monitor(process.env.NALAR_REPORT_DIR || directory,{xToken})
  process.stdout.write(run.brief ?? run.latest)
}

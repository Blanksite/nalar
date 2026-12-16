import { createHash } from 'node:crypto'
import { formatDay } from './checks.mjs'
import { projects, projectUrl, settlementLimit } from './projects.mjs'

const DAY = 86_400
const MAX_BYTES = 8 * 1024 * 1024
const MAX_CONCURRENT = 3

class SourceError extends Error {}

async function readJSON(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new SourceError('the request failed or returned no data (HTTP ' + response.status + ')')
  }
  // Count decoded bytes too. Content-Length may refer to a compressed response.
  const chunks = []
  let size = 0
  for await (const bytes of response.body) {
    size += bytes.byteLength
    if (size > MAX_BYTES) throw new SourceError('the response exceeded 8 MiB')
    chunks.push(bytes)
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size)))
  } catch {
    throw new SourceError('the response contained invalid JSON')
  }
}

const dateOf = seconds => new Date(seconds * 1000).toISOString().slice(0, 10)
const byDate = (a, b) => a.date.localeCompare(b.date)
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function dayOf(seconds) {
  if (!Number.isSafeInteger(seconds) || seconds < 0 || seconds > 9_999_999_999) {
    throw new SourceError('timestamps must be in Unix seconds')
  }
  return Math.floor(seconds / DAY) * DAY
}

function feesFor(data, name, { start, end }) {
  if (data?.name !== name || !Array.isArray(data.totalDataChartBreakdown)) {
    throw new SourceError('unexpected protocol name or fee breakdown')
  }
  const daily = new Map()
  for (const entry of data.totalDataChartBreakdown) {
    if (!Array.isArray(entry)) throw new SourceError('invalid fee record')
    const [timestamp, chains] = entry
    const day = dayOf(timestamp)
    if (day < start || day >= end || chains?.Solana == null) continue
    if (!isRecord(chains.Solana)) throw new SourceError('invalid Solana fee format')
    const components = Object.values(chains.Solana)
    if (!components.length) continue
    const date = dateOf(day)
    if (components.some(n => !Number.isFinite(n) || n < 0)) {
      throw new SourceError('invalid Solana fee amount for ' + formatDay(date))
    }
    const usd = components.reduce((sum, n) => sum + n, 0)
    if (!Number.isFinite(usd)) throw new SourceError('fee total exceeds the numeric limit for ' + formatDay(date))
    if (daily.has(date) && daily.get(date) !== usd) throw new SourceError('conflicting fee totals for ' + formatDay(date))
    daily.set(date, usd)
  }
  // A date with no Solana breakdown is unknown, not a zero-fee day.
  if (!daily.size) throw new SourceError('no Solana fee breakdown for the last 90 full days')
  return [...daily].map(([date, usd]) => ({ date, usd })).sort(byDate)
}

const isIdentifier = value => typeof value === 'string' && value.length <= 128 && /^\S+$/.test(value)

function settlementsFor(data, { start, end }) {
  if (data?.source !== 'indexed' || !Array.isArray(data.items)) {
    throw new SourceError('indexed settlements are unavailable')
  }
  const days = data.items.map(item => dayOf(item?.settledAtUnix))
  // The newest page can cut through the oldest UTC day. Determine
  // coverage on the raw page (including non-SOL items) before filtering.
  if (days.length >= settlementLimit) {
    const oldest = days.reduce((a, b) => Math.min(a, b))
    start = Math.max(start, Math.min(end, oldest + DAY))
  }
  const rows = []
  const byTask = new Map()
  const bySignature = new Map()
  for (const [index, item] of data.items.entries()) {
    const day = days[index]
    if (day < start || day >= end) continue
    const { pda, creator, settleSignature, lamports, rewardMint } = item
    if (isIdentifier(rewardMint)) continue
    if (rewardMint !== null || ![pda, creator, settleSignature].every(isIdentifier) ||
        typeof lamports !== 'string' || !/^(0|[1-9]\d{0,19})$/.test(lamports) ||
        BigInt(lamports) > 18_446_744_073_709_551_615n) {
      throw new SourceError('invalid SOL settlement data for ' + formatDay(dateOf(day)))
    }
    const previous = byTask.get(pda) ?? bySignature.get(settleSignature)
    if (previous) {
      if (previous.pda !== pda || previous.settleSignature !== settleSignature ||
          previous.creator !== creator || previous.lamports !== lamports || previous.settledAtUnix !== item.settledAtUnix) {
        throw new SourceError('duplicate settlement records contain conflicting data')
      }
      continue
    }
    byTask.set(pda, item)
    bySignature.set(settleSignature, item)
    const pseudonym = createHash('sha256').update(creator).digest('hex').slice(0, 16)
    rows.push({ date: dateOf(day), creator: pseudonym, lamports })
  }
  return { from: dateOf(start), rows: rows.sort(byDate) }
}

export async function collect({ fetchImpl = fetch, now = new Date(), ids = Object.keys(projects) } = {}) {
  if (!Array.isArray(ids)) throw new TypeError('Expected an array of project IDs.')
  // Validate every ID before making any requests.
  const requests = [...new Set(ids)].map(id => ({ id, url: projectUrl(id) }))
  const observedAt = now.toISOString()
  const end = Math.floor(now.getTime() / (DAY * 1000)) * DAY
  const window = { start: end - 90 * DAY, end }
  const queue = requests.entries()
  const responses = []
  async function worker() {
    for (const [index, { id, url }] of queue) {
      try {
        const data = await readJSON(url, fetchImpl)
        const value = id === 'agenc' ? settlementsFor(data, window) : feesFor(data, projects[id], window)
        responses[index] = { id, value }
      } catch (error) {
        let reason = 'connection failed'
        if (error instanceof SourceError) reason = error.message
        if (error?.name === 'TimeoutError') reason = 'the request timed out after 15 seconds'
        responses[index] = { id, error: projects[id] + ' — ' + reason + '.' }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT, requests.length) }, worker))
  // Keep results and diagnostics in selection order even when requests finish out of order.
  const result = { observedAt, fees: {}, agenc: null, errors: [] }
  for (const { id, value, error } of responses) {
    if (error) result.errors.push(error)
    else if (id === 'agenc') result.agenc = value
    else result.fees[id] = value
  }
  return result
}

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { setImmediate as yieldTick } from 'node:timers/promises'
import { demoProjects, projects, projectUrl } from '../src/projects.mjs'
import { collect } from '../src/sources.mjs'

const now = new Date('2026-12-16T23:20:05.123+07:00')
const unix = date => Date.parse(date) / 1000
const first = unix('2026-09-17')
const today = unix('2026-12-16')
const urls = {
  Hylo: 'https://api.llama.fi/summary/fees/hylo?dataType=dailyFees',
  Raydium: 'https://api.llama.fi/summary/fees/raydium?dataType=dailyFees',
  Orca: 'https://api.llama.fi/summary/fees/orca?dataType=dailyFees',
  AgenC: 'https://api.agenc.ag/api/settlements?limit=500',
}
const item = {
  pda: 'sample-task', creator: 'private-wallet', settleSignature: 'sample-signature',
  settledAtUnix: today - 1, lamports: '18446744073709551615', rewardMint: null,
}
const fee = (name, chart = [[first, { Solana: { [name]: 10 } }]]) =>
  ({ name, totalDataChartBreakdown: chart })
const page = (...items) => ({ source: 'indexed', items })

// Only return simulated HTTP responses, even for unexpected request URLs.
function read(overrides = {}, requests = []) {
  const fixtures = { Hylo: fee('Hylo'), Raydium: fee('Raydium'), Orca: fee('Orca'), AgenC: page(), ...overrides }
  return collect({
    now,
    ids: ['hylo', 'raydium', 'orca', 'agenc'],
    fetchImpl: async (url, options) => {
      requests.push({ url, options })
      const name = Object.keys(urls).find(k => urls[k] === url)
      const data = fixtures[name]
      if (data instanceof Error) throw data
      return data instanceof Response ? data : Response.json(data)
    },
  })
}

test('selecting the four original sources makes only four bounded GETs with redirects disabled', async () => {
  const requests = []
  const result = await read({}, requests)
  assert.deepEqual(requests.map(r => r.url).sort(), Object.values(urls).sort())
  for (const { options } of requests) {
    assert.equal(options.method ?? 'GET', 'GET')
    assert.equal(options.redirect, 'error')
    assert.ok(options.signal instanceof AbortSignal)
  }
  assert.equal(result.observedAt, '2026-12-16T16:20:05.123Z')
  assert.deepEqual(result.agenc, { from: '2026-09-17', rows: [] })
  assert.deepEqual(result.errors, [])
})

test('the default collector uses distinct approved URLs and at most three concurrent requests', async () => {
  assert.deepEqual(demoProjects, { agenc: 'AgenC', hylo: 'Hylo', orca: 'Orca', raydium: 'Raydium' })
  const ids = Object.keys(projects)
  assert.ok(ids.length >= 19)
  const byUrl = new Map(ids.map(id => [projectUrl(id), id]))
  assert.equal(byUrl.size, ids.length)
  assert.equal(new Set(Object.values(projects)).size, ids.length)
  for (const [url, id] of byUrl) {
    assert.match(id, /^[a-z0-9-]+$/)
    if (id === 'agenc') assert.equal(url, urls.AgenC)
    else assert.match(url, /^https:\/\/api\.llama\.fi\/summary\/fees\/[a-z0-9.-]+\?dataType=dailyFees$/)
  }
  let active = 0
  let peak = 0
  const seen = []
  const result = await collect({ now, fetchImpl: async url => {
    const id = byUrl.get(url)
    seen.push(id)
    peak = Math.max(peak, ++active)
    await yieldTick()
    active--
    if (id === 'agenc') return Response.json(page())
    const chart = Array.from({ length: 14 }, (_, i) => [
      today - (14 - i) * 86_400, { Solana: { a: i, b: 0.75 }, Ethereum: { a: 90 } },
    ])
    return Response.json(fee(projects[id], chart))
  } })
  assert.ok(peak > 0 && peak <= 3)
  assert.deepEqual(seen, ids)
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.agenc, { from: '2026-09-17', rows: [] })
  assert.deepEqual(Object.keys(result.fees), ids.filter(id => id !== 'agenc'))
  for (const points of Object.values(result.fees)) {
    assert.equal(points.length, 14)
    assert.deepEqual(points[0], { date: '2026-12-02', usd: 0.75 })
    assert.deepEqual(points.at(-1), { date: '2026-12-15', usd: 13.75 })
  }
})

test('selection deduplicates IDs, keeps exact protocol names and isolates failed products', async () => {
  const requests = []
  const result = await collect({
    now, ids: ['pumpfun', 'jupiter-perpetual-exchange', 'pumpfun', 'debridge', 'meteora-damm-v2'],
    fetchImpl: async url => {
      requests.push(url)
      const name = {
        'pump.fun': 'pump.fun',
        'jupiter-perpetual-exchange': 'Jupiter',
        debridge: 'Debridge',
        'meteora-damm-v2': 'Meteora DAMM V2',
      }[new URL(url).pathname.split('/').at(-1)]
      return Response.json(fee(name))
    },
  })
  assert.equal(requests.length, 4)
  assert.equal(requests[0], 'https://api.llama.fi/summary/fees/pump.fun?dataType=dailyFees')
  assert.deepEqual(Object.keys(result.fees), ['pumpfun', 'meteora-damm-v2'])
  assert.equal(result.agenc, null)
  assert.equal(result.errors.length, 2)
  assert.match(result.errors[0], /^Jupiter Perpetual Exchange .*protocol name/)
  assert.match(result.errors[1], /^deBridge .*protocol name/)
})

test('unknown IDs and malformed selections fail before any network access', async () => {
  let requests = 0
  const fetchImpl = async () => { requests++ }
  for (const id of ['__proto__', 'constructor', 'hylo?x=y', 'https://example.com', ['hylo'], null]) {
    assert.throws(() => projectUrl(id), /Unsupported project/)
    await assert.rejects(collect({ ids: ['hylo', id], fetchImpl }), /Unsupported project/)
  }
  await assert.rejects(collect({ ids: 'hylo', fetchImpl }), /array of project IDs/)
  assert.equal(requests, 0)
})

test('fees use Solana only, keep gaps, preserve real zeroes and exclude the current UTC day', async () => {
  const hylo = fee('Hylo', [
    [today, { Solana: { partial: 5 } }],
    [today - 86_400, { Solana: { 'Hylo Protocol': 672, 'Hylo LSTs': 1796.25 }, Eclipse: { other: 95 } }],
    [first - 1, { Solana: { old: 45 } }],
    [first, { Solana: { actual: 0 } }],
    [first + 86_400, { Eclipse: { total: 12 } }],
    [first + 172_800, { Solana: {} }],
  ])
  const { fees, errors } = await read({ Hylo: hylo })
  assert.deepEqual(errors, [])
  assert.deepEqual(fees.hylo, [{ date: '2026-09-17', usd: 0 }, { date: '2026-12-15', usd: 2468.25 }])
  assert.deepEqual(fees.raydium, [{ date: '2026-09-17', usd: 10 }])
  assert.deepEqual(fees.orca, fees.raydium)
})

test('SOL amounts stay exact, creators are pseudonymous, separate tasks survive but duplicates do not', async () => {
  const second = { ...item, pda: 'other-task', settleSignature: 'another-signature', settledAtUnix: first, lamports: '1' }
  const { agenc, errors } = await read({ AgenC: page(
    item, { ...item }, second, { ...item, settledAtUnix: first - 1 },
    { ...item, settledAtUnix: today }, { ...item, rewardMint: 'spl-mint' },
  ) })
  const creator = createHash('sha256').update(item.creator).digest('hex').slice(0, 16)
  assert.deepEqual(errors, [])
  assert.deepEqual(agenc.rows, [
    { date: '2026-09-17', creator, lamports: '1' },
    { date: '2026-12-15', creator, lamports: item.lamports },
  ])
})

test('a full page trims the oldest UTC day even when its first record is SPL', async () => {
  const items = Array.from({ length: 500 }, (_, i) => ({
    ...item, pda: 'task-' + i, settleSignature: 'sig-' + i, settledAtUnix: today - 1,
  }))
  items[4].settledAtUnix = unix('2026-12-01T16:00:00Z')
  items[4].rewardMint = 'other-token'
  items[0].settledAtUnix = unix('2026-12-01T23:59:59Z')
  items[1].settledAtUnix = unix('2026-12-02T00:00:00Z')
  const { agenc, errors } = await read({ AgenC: page(...items) })
  assert.deepEqual(errors, [])
  assert.equal(agenc.from, '2026-12-02')
  assert.equal(agenc.rows.length, 498)
  assert.equal(agenc.rows[0].date, '2026-12-02')
  items[4].settledAtUnix = unix('2026-07-05')
  assert.equal((await read({ AgenC: page(...items) })).agenc.from, '2026-09-17')
})

test('invalid fee or missing chain data is isolated and never silently counted as zero', async () => {
  const result = await read({
    Hylo: fee('Other'),
    Raydium: fee('Raydium', [[first, { Eclipse: { other: 5 } }]]),
    Orca: fee('Orca', [[first, { Solana: { broken: '3' } }]]),
  })
  assert.deepEqual(result.fees, {})
  assert.deepEqual(result.agenc, { from: '2026-09-17', rows: [] })
  assert.equal(result.errors.length, 3)
  assert.match(result.errors[0], /Hylo.*protocol/)
  assert.match(result.errors[1], /Raydium.*Solana/)
  assert.match(result.errors[2], /Orca.*Sep 17, 2026/)
})

test('unsafe coverage, mismatched duplicate records and non-u64 payouts fail just AgenC', async () => {
  for (const AgenC of [
    { source: 'snapshot', items: [] }, page({ ...item, settledAtUnix: now.getTime() }),
    page({ ...item, rewardMint: undefined }), page({ ...item, creator: '' }),
    page({ ...item, lamports: 10 }), page({ ...item, lamports: '18446744073709551616' }),
    page(item, { ...item, pda: 'second-task' }), page(item, { ...item, settleSignature: 'second-signature' }),
  ]) {
    const result = await read({ AgenC })
    assert.equal(result.agenc, null)
    assert.equal(Object.keys(result.fees).length, 3)
    assert.equal(result.errors.length, 1)
    assert.match(result.errors[0], /AgenC/)
    assert.ok(!JSON.stringify(result).includes(item.creator))
  }
})

test('redacts transport and response data and returns errors in stable order', async () => {
  const result = await read({
    Hylo: new DOMException('private', 'TimeoutError'),
    Raydium: new Response('private', { status: 429 }),
    Orca: new Response('<html>private</html>'),
    AgenC: new Error('private'),
  })
  assert.equal(result.errors.length, 4)
  assert.match(result.errors[0], /Hylo.*15 seconds/)
  assert.match(result.errors[1], /Raydium.*429/)
  assert.match(result.errors[2], /Orca.*JSON/)
  assert.match(result.errors[3], /AgenC.*connection failed/)
  assert.ok(!JSON.stringify(result).includes('private'))
})

test('caps streamed bytes and cancels oversized replies without trusting Content-Length', async () => {
  let cancelled = false
  const body = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(1_048_576)) },
    cancel() { cancelled = true },
  })
  const result = await read({ Hylo: new Response(body) })
  assert.equal(cancelled, true)
  assert.match(result.errors[0], /Hylo.*8 MiB/)
  assert.deepEqual(Object.keys(result.fees), ['raydium', 'orca'])
})

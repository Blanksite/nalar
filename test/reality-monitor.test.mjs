import { test } from 'node:test'
import assert from 'node:assert/strict'
import sample from '../examples/observations.json' with { type: 'json' }
import { day, range } from '../src/checks.mjs'
import { demoProjects } from '../src/projects.mjs'
import { scanReality } from '../src/reality-monitor.mjs'

const end = '2026-12-15'
const scan = (data, previous) => scanReality({ data, previous, ids: Object.keys(demoProjects) })
const morning = () => ({ ...structuredClone(sample), observedAt: '2026-12-16T08:00:00+07:00' })

test('reports the UTC cutoff, original and adjusted figures, breadth and linked sources', () => {
  const data = morning()
  const { errors, state, markdown, summary } = scan(data)
  assert.deepEqual(errors, [])
  assert.match(markdown, /^## Reality Check\n\nLast full UTC day was Dec 15, 2026/)
  assert.match(markdown, /Hylo.*\+2,792\.1% → -68\.5%.*\+2,760\.2% → -63\.9%.*99\.2%.*1 of 6/)
  assert.match(markdown, /AgenC.*\+79\.3% → -82\.4%.*90\.2%.*204 → 13/)
  assert.match(markdown, /Recheck on Dec 18, 2026/)
  assert.match(markdown, /https:\/\/api\.agenc\.ag\/api\/settlements/)
  assert.match(markdown, /https:\/\/api\.llama\.fi\/summary\/fees\/orca/)
  assert.match(summary, /4\/4 current, 2 fragile claims/)
  assert.equal(state.agenc.end, end)
  assert.equal(state.orca.baseline.end, '2026-12-14')
  assert.equal(state.hylo.verdict, 'fragile')
  assert.equal(JSON.stringify(state).includes(data.agenc.rows[0].creator), false)
  assert.doesNotMatch(JSON.stringify(state), /"rows"|"series"|"creator"|"lamports"|"fees"/)
  assert.ok(JSON.stringify(state).length < 5000)
  assert.deepEqual(scan(data, JSON.parse(JSON.stringify(state))).state, state)
})

test('a late fee feed falls back per project to a complete window and never uses today', () => {
  const data = morning()
  data.fees.hylo = data.fees.hylo.filter(row => row.date !== end)
  data.fees.hylo.push({ date: day(end, 1), usd: 999_999_999 })
  data.fees.orca = data.fees.orca.filter(row => row.date !== '2026-12-12')
  const result = scan(data)
  assert.equal(result.state.hylo.end, '2026-12-14')
  assert.equal(result.state.orca.end, '2026-12-11')
  assert.equal(result.state.agenc.end, end)
  assert.equal(result.state.raydium.end, end)
  assert.equal(result.errors.length, 2)
  assert.match(result.markdown, /Hylo — Late coverage.*missing for Dec 15, 2026.*Dec 14, 2026 UTC/)
  assert.match(result.markdown, /Orca — Late coverage.*missing for Dec 12, 2026.*Dec 11, 2026 UTC/)
  assert.match(result.summary, /2\/4 current/)
  assert.doesNotMatch(result.markdown, /Data revision|Earlier revision|999,999,999/)
  const restored = scan(morning(), result.state)
  assert.deepEqual(restored.errors, [])
  assert.equal(restored.state.hylo.end, end)
  assert.doesNotMatch(restored.markdown, /Data revision|Earlier revision/)
})

test('keeps the latest revision for the morning digest without relabeling it every hour', () => {
  const data = morning()
  const first = scan(data)
  data.fees.hylo.at(-1).usd += 5_000_000
  data.observedAt = '2026-12-16T02:00:00Z'
  const changed = scan(data, first.state)
  assert.match(changed.markdown, /Hylo.*Data revision for Dec 15, 2026.*Previously \+2,792\.1% → -68\.5%/)
  assert.match(changed.summary, /1 project revised in 24h/)
  assert.equal(changed.state.hylo.revision.detectedAt, '2026-12-16T02:00:00.000Z')
  assert.equal(first.state.hylo.revision, undefined)
  data.observedAt = '2026-12-17T01:00:00Z'
  const digest = scan(data, changed.state)
  assert.match(digest.markdown, /Earlier revision for Dec 15, 2026/)
  assert.doesNotMatch(digest.markdown, /Data revision/)
  assert.deepEqual(digest.state.hylo.revision, changed.state.hylo.revision)
  data.observedAt = '2026-12-17T02:00:00Z'
  const expired = scan(data, digest.state)
  assert.equal(expired.state.hylo.revision, undefined)
  assert.doesNotMatch(expired.markdown, /Earlier revision|Data revision/)
})

test('a change to the prior day is distinct from a normal daily rollover', () => {
  const data = morning()
  const previous = scan(data).state
  data.observedAt = '2026-12-17T01:00:00Z'
  for (const fees of Object.values(data.fees)) fees.push({ date: '2026-12-16', usd: 25 })
  const fresh = scan(data, previous)
  assert.equal(fresh.state.orca.baseline.raw, previous.orca.raw)
  assert.equal(fresh.state.orca.end, '2026-12-16')
  assert.equal(fresh.state.orca.baseline.end, end)
  assert.doesNotMatch(fresh.markdown, /Data revision|Earlier revision/)
  data.fees.orca.at(-2).usd += 1_000
  const revised = scan(data, previous)
  assert.match(revised.markdown, /Orca.*Data revision for Dec 15, 2026/)
  assert.equal(revised.state.orca.revision.end, end)
  assert.notEqual(revised.state.orca.baseline.raw, previous.orca.raw)
})

test('coverage gaps never expose transport errors or replace the last good state with zero', () => {
  const data = morning()
  const previous = scan(data).state
  previous.agenc.creator = 'private-identity'
  data.fees = {}
  data.agenc.from = end
  data.errors = ['Hylo — failed https://private-host/?key=private-key']
  const missing = scan(data, previous)
  assert.match(missing.summary, /0\/4 current/)
  assert.equal(missing.errors.length, 4)
  assert.match(missing.markdown, /AgenC — The index does not cover both 30-day periods/)
  assert.match(missing.markdown, /Hylo — Fee data is unavailable/)
  assert.doesNotMatch(JSON.stringify(missing), /private-|NaN|undefined|Infinity/)
  assert.doesNotMatch(missing.markdown, /0%|Data revision|Fragile claim/)
  assert.equal(missing.state.agenc.end, end)
  assert.deepEqual(missing.state.hylo, previous.hylo)
  const late = morning()
  late.fees.hylo.pop()
  assert.equal(scan(late, missing.state).state.hylo.end, end)
  assert.deepEqual(scan(data).state, {})
})

test('a missing prior day is explicit even when saved rates are available', () => {
  const data = morning()
  const previous = scan(data).state
  data.fees.hylo = data.fees.hylo.slice(-14)
  const without = scan(data)
  assert.match(without.markdown, /Hylo — Cannot refresh the prior day.*No saved comparison/)
  assert.equal(without.state.hylo.baseline, null)
  const withSaved = scan(data, previous)
  assert.match(withSaved.markdown, /\+2,760\.2% → -63\.9% \(saved\)/)
  assert.deepEqual(withSaved.state.hylo.baseline, previous.hylo.baseline)
})

test('explicit zeros keep their own date, even if percentage changes are undefined', () => {
  const data = morning()
  data.fees.hylo = range(end, 15).map(date => ({ date, usd: 0 }))
  data.agenc.rows = []
  const result = scan(data)
  assert.deepEqual(result.errors, [])
  assert.equal(result.state.hylo.latest, 0)
  assert.equal(result.state.hylo.end, end)
  assert.equal(result.state.agenc.raw, null)
  assert.match(result.markdown, /Hylo.*N\/A → N\/A.*Zero baseline/)
  assert.doesNotMatch(result.markdown, /Late coverage|NaN|Infinity|Data revision/)
})

test('a change in breadth is detected even when weekly totals and the peak stay fixed', () => {
  const data = morning()
  const fees = [...Array(8).fill(100), 500, 100, 110, 130, 120, 130, 100]
  data.fees.hylo = range(end, 15).map((date, i) => ({ date, usd: fees[i] }))
  const previous = scan(data).state
  data.fees.hylo[9].usd += 10
  data.fees.hylo[11].usd -= 10
  const result = scan(data, previous)
  assert.equal(result.state.hylo.raw, previous.hylo.raw)
  assert.equal(result.state.hylo.adjusted, previous.hylo.adjusted)
  assert.notEqual(result.state.hylo.breadth, previous.hylo.breadth)
  assert.match(result.markdown, /Hylo.*Data revision.*percentages are unchanged/)
})

test('a new concentrated spike gets a headline only when both thresholds are met', () => {
  const data = morning()
  const fees = [...Array(8).fill(100), ...Array(6).fill(20), 1280]
  data.fees.orca = range(end, 15).map((date, i) => ({ date, usd: fees[i] }))
  assert.match(scan(data).markdown, /Orca.*total at least doubled. One day accounts for at least 90%/)
  data.fees.orca.at(-1).usd -= 1
  assert.doesNotMatch(scan(data).markdown, /Orca.*total at least doubled/)
})

test('an absent collection time cannot produce a dated report', () => {
  const result = scan({ observedAt: 'private-input' })
  assert.deepEqual(result.state, {})
  assert.match(result.markdown, /^## Reality Check.*\n\nNo valid collection time/)
  assert.equal(result.errors.length, 1)
  assert.doesNotMatch(JSON.stringify(result), /private-input/)
})

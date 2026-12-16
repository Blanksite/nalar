import { test } from 'node:test'
import assert from 'node:assert/strict'
import data from '../examples/observations.json' with { type: 'json' }
import { check, day, range } from '../src/checks.mjs'
import { reality, renderReality } from '../src/reality.mjs'

const end = '2026-12-15'
const observedAt = '2026-12-16T03:20:00Z'
const week = n => Array(7).fill(n)
function weekly(current, previous = week(100)) {
  const values = [...previous, ...current]
  return { observedAt, fees: { hylo: range(end, 14).map((date, i) => ({ date, usd: values[i] })).reverse() } }
}
function market(previous, current) {
  const rows = (items, date) => items.map(([creator, lamports]) => ({ date, creator, lamports: String(lamports) }))
  return { observedAt, agenc: { from: day(end, -59), rows: [
    ...rows(previous, day(end, -30)), ...rows(current, end),
  ] } }
}

test('sample verifies the same totals as check() with two ordered periods', () => {
  for (const [id, verdict, breadth] of [
    ['agenc', 'fragile', '204 → 13'], ['hylo', 'fragile', '1 of 6'],
    ['orca', 'holds', '6 of 6'], ['raydium', 'holds', '5 of 6'],
  ]) {
    const item = reality(data, id, end)
    const c = check(data, id, end)
    assert.equal(item.verdict, verdict)
    assert.equal(item.source, c.url)
    assert.equal(item.checks[3].value, breadth)
    assert.equal(item.unit, id === 'agenc' ? 'SOL' : 'USD')
    assert.deepEqual(item.series.map(r => r.date), range(end, id === 'agenc' ? 60 : 14))
    for (const [period, total] of [[0, c.before], [1, c.after]]) {
      const size = item.series.length / 2
      const sum = item.series.slice(period * size, (period + 1) * size).reduce((t, p) => t + p.value, 0)
      assert.ok(Math.abs(sum - total) < 1e-8)
    }
  }
  const hylo = reality(data, 'hylo', end)
  assert.deepEqual(hylo.checks.map(x => x.value), ['+2,792.1%', '-68.5%', '99.2%', '1 of 6'])
  assert.match(hylo.checks[3].note, /US\$10,639 → US\$2,468/)
  assert.match(hylo.explanation, /Dec 11, 2026 and Dec 4, 2026/)
  assert.match(reality(data, 'agenc', end).checks[3].note, /10 → 7/)
})

test('changes must survive both the 10% threshold and the 4 of 6 breadth test', () => {
  const result = values => reality(weekly(values), 'hylo', end)
  assert.equal(result(week(110)).verdict, 'holds')
  assert.equal(result(week(90)).verdict, 'holds')
  assert.equal(result(week(109)).verdict, 'flat')
  assert.equal(result([500, ...Array(6).fill(109)]).verdict, 'fragile')
  const narrow = result([500, 240, 210, 200, 100, 100, 80])
  assert.ok(narrow.raw > 10 && narrow.adjusted > 10)
  assert.equal(narrow.verdict, 'fragile')
  assert.equal(narrow.checks[3].value, '3 of 6')
  assert.equal(result([500, 240, 210, 200, 101, 100, 80]).verdict, 'holds')
})

test('the same weekday is excluded in both weeks and ties do not count as support for an increase', () => {
  const item = reality(weekly([100, 300, 300, 110, 130, 150, 160], [100, 100, 400, 90, 90, 90, 90]), 'hylo', end)
  assert.equal(item.peakDate, day(end, -5))
  assert.equal(item.checks[3].value, '4 of 6')
})

test('settlement breadth excludes the same creator on both sides, even when leaders tie', () => {
  const previous = [['a', 30], ['a', 30], ['b', 40]]
  const growing = reality(market(previous, [['b', 50], ['a', 100], ['b', 50]]), 'agenc', end)
  assert.equal(growing.verdict, 'holds')
  assert.equal(growing.checks[3].value, '1 → 2')
  assert.equal(growing.series.at(-1).value, 200 / 1e9)
  const narrow = reality(market(previous, [['a', 100], ['b', 90]]), 'agenc', end)
  assert.equal(narrow.verdict, 'fragile')
  assert.equal(narrow.checks[3].value, '1 → 1')
})

test('a zero base suspends the verdict, while explicit zeros remain in the chart', () => {
  const noBase = reality(weekly(week(1), week(0)), 'hylo', end)
  assert.equal(noBase.raw, null)
  assert.equal(noBase.verdict, 'insufficient')
  assert.equal(noBase.series[0].value, 0)
  const single = reality(market([['a', 1]], [['a', 2]]), 'agenc', end)
  assert.equal(single.verdict, 'insufficient')
  assert.equal(single.adjusted, null)
  assert.equal(single.checks[1].value, 'N/A')
})

test('incomplete source, missing dates, partial coverage and the observation day do not create bars', () => {
  const gap = weekly(week(105))
  gap.fees.hylo.pop()
  for (const [input, id] of [
    [gap, 'hylo'], [{}, 'hylo'], [{ observedAt }, 'agenc'], [{ observedAt, agenc: { from: end, rows: [] } }, 'agenc'],
    [{ ...data, observedAt: end + 'T22:00:00Z' }, 'hylo'],
  ]) {
    const item = reality(input, id, end)
    assert.equal(item.verdict, 'insufficient')
    assert.equal(item.explanation.length > 0, true)
    assert.deepEqual(item.series, [])
    assert.deepEqual(item.checks, [])
    assert.equal(item.raw, null)
  }
})

test('markdown includes evidence, links, periods, caveats and reasons for missing data', () => {
  const text = renderReality([reality(data, 'agenc', end), reality({ observedAt }, 'hylo', end)])
  assert.match(text, /204 → 13/)
  assert.match(text, /Oct 17, 2026 to Nov 15, 2026/)
  assert.match(text, /Data collected Dec 16, 2026, 6:05:29 AM UTC/)
  assert.match(text, /https:\/\/api\.agenc\.ag\/api\/settlements/)
  assert.match(text, /https:\/\/api\.llama\.fi\/summary\/fees\/hylo/)
  assert.match(text, /Fee data is unavailable/)
  assert.doesNotMatch(text, /undefined|NaN|Infinity|\bnull\b/)
})

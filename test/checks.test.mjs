import { test } from 'node:test'
import assert from 'node:assert/strict'
import { check, compare, evaluate, range, day } from '../src/checks.mjs'

const end = '2026-12-15'
const snapshot = () => ({
  observedAt: '2026-12-16T07:00:00Z',
  fees: { hylo: range(end, 15).map((date, i) => ({date, usd: i < 8 ? 100 : i === 10 ? 1000 : 50})) },
  agenc: {from: '2026-09-01', rows: [
    ['a',-46,10], ['b',-31,100], ['b',-30,10], ['b',-29,60], ['a',0,200], ['a',-60,3000],
  ].map(([creator,i,amount]) => ({date:day(end,i), creator, lamports:String(amount * 1e9)}))},
})
test('remove one matching weekday, not two independently selected outliers', () => {
  const data = snapshot()
  data.fees.hylo[1].usd = 400
  const row = check(data, 'hylo', end)
  assert.equal(row.status, 'arah berbalik')
  assert.equal(row.peakDate, '2026-12-11')
  assert.equal(row.pairedDate, '2026-12-04')
  assert.deepEqual([row.before, row.after, row.adjustedBefore, row.adjustedAfter],[1000,1300,900,300])
})
test('remove same creator in both periods, preserve repeats and date boundaries', () => {
  const result = check(snapshot(), 'agenc', end)
  assert.equal(result.status, 'arah berbalik')
  assert.deepEqual([result.before, result.after, result.adjustedBefore, result.adjustedAfter],[120,260,110,60])
  assert.equal(result.returning, 2)
  assert.equal(result.priorCount, 3)
})
test('missing observations, partial windows and same-day readings never become zeros', () => {
  const d = snapshot()
  d.agenc.from = '2026-10-18'
  d.fees.hylo.pop()
  assert.match(check(d,'agenc',end).problem,/Cakupan/)
  assert.ok(check(d,'hylo',end).problem)
  assert.ok(check(d,'orca',end).problem)
  assert.ok(check(d,'hylo',day(end,1)).problem)
  assert.equal(compare(d,'hylo',end).transition,false)
})
test('a zero base has no growth rate', () => {
  assert.equal(evaluate(20,30,0,20).adjusted, null)
  assert.equal(evaluate(0,30,0,20).status,'basis nol')
  assert.equal(evaluate(100,140,100,103).status,'melemah setelah uji')
  assert.equal(evaluate(100,107,100,120).status,'perubahan kecil')
})
test('compare detects source restatements separately from window changes', () => {
  const d = snapshot()
  const old = check(d,'hylo',day(end,-1))
  assert.equal(compare(d,'hylo',end,old).correction,null)
  d.fees.hylo[0].usd += 2000
  assert.equal(compare(d,'hylo',end,old).correction.saved.before,old.before)
  assert.equal(compare(d,'hylo',end,{...old,methodology:'other'}).correction,null)
})

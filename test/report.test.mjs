import {test} from 'node:test'
import assert from 'node:assert/strict'
import data from '../examples/observations.json' with {type:'json'}
import {check, day, projects, range} from '../src/checks.mjs'
import {analyse, render} from '../src/report.mjs'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'

const end = '2026-12-15'
test('AgenC reproduces the two indexed settlement periods in the field notes', () => {
  const c = check(data,'agenc',end)
  assert.deepEqual([c.priorCount,c.count,c.priorCreators,c.creators,c.returning],[204,32,10,7,0])
  assert.deepEqual([c.before,c.after,c.top,c.priorTop],[1.025062593,1.838362116,1.658097152,0])
  assert.equal(c.adjusted.toFixed(1),'-82.4')
})
test('the spike guard spots Hylo on the 11th and stops repeating for a persistent spike', () => {
  const get = (d,g) => analyse(data,d,{},['hylo'],g)[0]
  assert.equal(get('2026-12-11',false).priority,false)
  assert.equal(get('2026-12-11',true).flag,'Lonjakan terkonsentrasi')
  assert.equal(get('2026-12-12',true).flag,'Tinjau ulang')
  assert.equal(get('2026-12-13',true).priority,false)
})
test('all 112 date pairs match the rolling daily threshold identity', () => {
  for (const id of Object.keys(projects)) {
    for (const d of range(end,28)) {
      const c = check(data,id,d)
      const p = check(data,id,day(d,-1))
      assert.ok(!p.problem && !c.problem)
      assert.ok(Math.abs(p.nextBase - c.before)<1e-8)
      assert.ok(Math.abs(p.carried + c.latest - c.after)<1e-8)
      assert.equal(c.after >= c.before,c.latest >= p.nextNeeded)
    }
  }
})
test('a stored threshold is preserved even after source correction', () => {
  const yesterday = check(data,'orca',day(end,-1))
  const copy = {...yesterday,nextNeeded:1}
  const [row] = analyse(data,end,{orca:copy},['orca'],true,{orca:copy})
  assert.equal(row.review.recorded,true)
  assert.equal(row.review.threshold,1)
  assert.equal(row.flag,'Koreksi data')
  assert.equal(row.review.reached,true)
})
test('missing inputs suspend review and do not produce a false all-clear', () => {
  const empty = {...data,fees:{},agenc:null}
  const rows = analyse(empty,end)
  assert.ok(rows.every(r=>r.review === null && !r.priority))
  const report = render(empty,end,rows)
  assert.match(report,/Bukti belum cukup/)
  assert.doesNotMatch(report,/Tidak ada perubahan prioritas/)
})
test('both generated examples match the committed snapshots', () => {
  for (const [cmd,file] of [[['src/cli.mjs','--demo'],'HARIAN.md'],[['src/replay.mjs'],'REPLAY.md']]) {
    const run = execFileSync(process.execPath,cmd,{encoding:'utf8'})
    const example = readFileSync('examples/'+file,'utf8')
    assert.equal(run.trim(),example.replaceAll('\r','').trim())
  }
})

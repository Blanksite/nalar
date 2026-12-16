import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runScan, monitor } from '../src/monitor.mjs'
import { projects } from '../src/projects.mjs'
import { scanPromises } from '../src/promise-monitor.mjs'
import sample from '../examples/watchlist.json' with { type: 'json' }

const args = time => ({
  now: new Date(time),
  gather: async ({now}) => ({...sample, observedAt: now.toISOString()}),
  discover: async () => ({state:{version:1,entries:[],feeds:{}},errors:[]}),
  watch: options => scanPromises({
    ...options, probe:async p=>({ result:p.proofs.length?'matched':'pending' }), inspect: async p => ({evidence:p.proofs,errors:[]}),
    fetchImpl: async () => Response.json([]),
  }),
})

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'nalar-monitor-'))
  t.after(() => rm(dir,{recursive:true,force:true}))
  return dir
}

test('WIB morning starts at 08:00, midnight and UTC rollover do not repeat the brief', async () => {
  let previous
  for (const [at, expected] of [
    ['2026-12-16T00:59:59Z',null], ['2026-12-16T01:00:00Z','2026-12-16'],
    ['2026-12-16T01:17:00Z',null], ['2026-12-16T17:00:00Z',null],
    ['2026-12-17T00:17:00Z',null], ['2026-12-17T01:17:00Z','2026-12-17'],
  ]) {
    const result = await runScan({...args(at),previous})
    assert.equal(result.brief ? result.state.lastBrief : null, expected, at)
    assert.match(result.latest, /Nalar · Latest scan/)
    if (expected) assert.match(result.brief, /## Reality Check[\s\S]*## Promise Tracker/)
    previous = result.state
  }
  assert.equal(previous.scans.length,3)
  assert.ok(previous.scans.every(record => record.at > '2026-12-16T01:17:00.000Z'))
})

test('a delayed first run catches up once, leaves its dated copy intact and avoids private records', async t => {
  const dir = await workspace(t)
  await writeFile(join(dir,'promises.json'), 'private local test record')
  const run = await monitor(dir,args('2026-12-16T08:22:00Z'))
  assert.match(run.brief,/15:22 WIB/)
  assert.ok(run.brief.includes(`${Object.keys(projects).length}/${Object.keys(projects).length} current`))
  assert.deepEqual(run.issues,[])
  assert.equal(run.state.promises.votor.status,'Evidence recorded')
  const next = await monitor(dir,args('2026-12-16T09:17:00Z'))
  assert.equal(next.brief,null)
  assert.equal(next.state.scans.length,2)
  assert.equal(await readFile(join(dir,'latest.md'),'utf8'),next.latest)
  assert.equal(await readFile(join(dir,'README.md'),'utf8'),run.brief)
  assert.equal(await readFile(join(dir,'daily','2026-12-16.md'),'utf8'),run.brief)
  assert.deepEqual(await readdir(join(dir,'daily')),['2026-12-16.md'])
  assert.doesNotMatch(JSON.stringify(run),/private local test record|settleSignature|lamports|programId|[a-f0-9]{64}/)
})

test('a source outage is reported instead of silently substituting fixtures', async () => {
  const baseline = await runScan(args('2026-12-16T00:17:00Z'))
  const run = await runScan({
    ...args('2026-12-16T01:17:00Z'), previous:baseline.state,
    gather:async ({now}) => ({observedAt:now.toISOString(),fees:{},agenc:null,errors:['private error text']}),
  })
  assert.ok(run.issues.length >= 4)
  assert.match(run.brief,/Partial coverage/)
  assert.ok(run.brief.includes(`0/${Object.keys(projects).length} current`))
  assert.doesNotMatch(run.brief,/private error text|79\.3%/)
  assert.equal(run.state.reality.hylo.end,baseline.state.reality.hylo.end)
  assert.match(run.brief,/Votor/)
})

test('an unreadable or future checkpoint cannot be silently reset', async t => {
  const dir = await workspace(t)
  const opts = args('2026-12-16T01:17:00Z')
  const run = await runScan(opts)
  for (const invalid of ['{','null','{}',JSON.stringify({...run.state,scannedAt:'2027-01-01T00:00:00Z'})]) {
    await writeFile(join(dir,'state.json'),invalid)
    await assert.rejects(monitor(dir,opts))
    assert.equal(await readFile(join(dir,'state.json'),'utf8'),invalid)
    assert.deepEqual(await readdir(dir),['state.json'])
  }
})

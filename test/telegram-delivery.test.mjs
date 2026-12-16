import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { deliver } from '../src/telegram-delivery.mjs'
import { TelegramApiError } from '../src/telegram-api.mjs'
import { scanPromises } from '../src/promise-monitor.mjs'
import { runScan } from '../src/monitor.mjs'
import { projects } from '../src/projects.mjs'
import sample from '../examples/watchlist.json' with { type: 'json' }

const now = new Date('2026-12-16T01:17:00Z')
const date = '2026-12-16'
const output = await runScan({
  now, gather:async () => ({ ...sample, observedAt:now.toISOString() }),
  discover: async () => ({state:{version:1,entries:[],feeds:{}},errors:[]}),
  watch:opts => scanPromises({ ...opts, probe:async p=>({ result:p.proofs.length?'matched':'pending' }), inspect:async p => ({evidence:p.proofs,errors:[]}), fetchImpl:async()=>Response.json([]) }),
})

function scenario(initial) {
  const records = []
  const sent = []
  const store = {
    receipt:async()=>records.at(-1) ?? initial,
    edition:async day=>{assert.equal(day,date); return {markdown:output.brief}},
    mark:async value=>records.push(value),
  }
  const api = () => ({send:async (id,text) => {
    assert.equal(id,'120003')
    assert.deepEqual(records.at(-1),{date,status:'reserved'})
    sent.push(text)
    return true
  }})
  return {opts:{now,store,token:'11023:test',chatId:'120003',api}, sent, records}
}

test('a full live-format brief is sent once, after a durable reservation, with no credentials in the ledger', async () => {
  const {opts,sent,records} = scenario({date:'2026-12-15',status:'sent'})
  assert.equal(await deliver(opts),'sent')
  assert.equal(await deliver(opts),'already-sent')
  assert.deepEqual(records,[{date,status:'reserved'},{date,status:'sent'}])
  assert.equal(sent.length,1)
  assert.ok(sent[0].includes(Object.keys(projects).length + '/' + Object.keys(projects).length + ' proyek'))
  assert.match(sent[0],/daily\/2026-12-16\.md$/)
  assert.ok(sent[0].length < 3800)
})

test('disabled or partial credentials, early hours and missing daily reports never send',async () => {
  const {opts,sent,records} = scenario()
  assert.equal(await deliver({...opts,token:'',chatId:''}),'disabled')
  for(const chatId of ['','-1234','@someone']) await assert.rejects(deliver({...opts,chatId}))
  assert.equal(await deliver({...opts,now:new Date('2026-12-16T00:59:59Z')}),'before-window')
  opts.store.edition=async()=>({markdown:'wrong date'})
  await assert.rejects(deliver(opts))
  assert.deepEqual(sent,[])
  assert.deepEqual(records,[])
})

test('an ambiguous send stays reserved and error diagnostics do not reach the log',async () => {
  const {opts,sent,records} = scenario()
  const api=()=>({send:async()=>{throw new Error('private diagnostic')}})
  await assert.rejects(deliver({...opts,api}),e=>e.kind==='uncertain' && !e.message.includes('private'))
  assert.equal(await deliver(opts),'unconfirmed')
  assert.deepEqual(records,[{date,status:'reserved'}])
  assert.equal(sent.length,0)
})

test('failed reservations stop delivery, confirmed rejections can retry next scan',async () => {
  const {opts,sent,records} = scenario()
  const store={...opts.store,mark:async()=>{throw new Error('conflict')}}
  await assert.rejects(deliver({...opts,store}),/conflict/)
  assert.equal(sent.length,0)
  const api=()=>({send:async()=>{throw new TelegramApiError('retry')}})
  await assert.rejects(deliver({...opts,api}),e=>e.kind==='retry')
  assert.equal(records.at(-1).status,'retry')
  assert.equal(await deliver(opts),'sent')
  assert.equal(sent.length,1)
})

test('an expanded midday scan uses a fixed link to the exact published snapshot and rejects forged links', async()=>{
  const {opts,sent} = scenario()
  const scan='a'.repeat(40)
  opts.store.edition=async()=>({markdown:output.latest,scan:'bad?key=secret'})
  await assert.rejects(deliver(opts))
  opts.store.edition=async()=>({markdown:output.latest,scan})
  assert.equal(await deliver(opts),'sent')
  assert.ok(sent[0].endsWith('/'+scan+'/latest.md'))
})

test('only the final main-branch delivery step receives the two Telegram credentials', async()=>{
  const workflow=await readFile(new URL('../.github/workflows/nalar.yml',import.meta.url),'utf8')
  assert.match(workflow,/github.ref == 'refs\/heads\/main'/)
  assert.doesNotMatch(workflow,/pull_request|push:/)
  const [before,after]=workflow.split('- name: Deliver today')
  assert.doesNotMatch(before,/TELEGRAM_/)
  assert.match(after,/secrets.TELEGRAM_BOT_TOKEN/)
  assert.match(after,/secrets.TELEGRAM_CHAT_ID/)
  assert.match(after,/run: node src\/telegram-delivery.mjs/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { checkOfficial, watchesOfficial, readPublicChecks } from '../src/official-checks.mjs'
import { scanPromises } from '../src/promise-monitor.mjs'
import { updatePromise, viewPromise } from '../src/tracker.mjs'
import records from '../config/promises.json' with { type:'json' }

const now = new Date('2026-12-16T10:30:00Z')
const today = '2026-12-16'
const record = id => records.find(p => p.id==='watch-'+id)
const phantom = record('phantom-wallet')
const sns = record('solana-name-service')
const launch = 'Solana post-quantum backup keys are now available in Phantom.'
const plan = 'Phantom plans to support Solana post-quantum backup keys.'
const response = text => async () => new Response(text)
const scan = (p,text,previous) => checkOfficial(p,{now,previous,fetchImpl:response(text)})

test('exactly the 13 previously manual milestones have fixed sources', async () => {
  const covered=records.filter(watchesOfficial)
  assert.equal(covered.length,13)
  assert.equal(covered.filter(p=>p.proofs.length).length,10)
  for (const change of [{id:'constructor'}, {source:'https://example.org/'}, {title:'Something else'}, {target:'usage'}]) {
    let calls=0
    assert.equal(await checkOfficial({...phantom,...change},{fetchImpl:async()=>{ calls++ }}),undefined)
    assert.equal(calls,0)
  }
})

test('Phantom requires explicit release language and ignores plans, questions, markup and other wallets', async () => {
  for (const text of [plan,'If '+launch,launch.replace('now','not'),launch.replace('now','now only on testnet'),
    launch.replace('.','?'),launch.replace('Solana','Ethereum'),launch.replace('Phantom','another wallet')+' Phantom news.',
    plan+'<script>'+launch+'</script>',plan+'<!--'+launch+'-->',plan+'<template>'+launch+'</template>']) {
    assert.equal((await scan(phantom,text)).result,'pending',text)
  }
  const result = await scan(phantom,'<h2>Solana post&#45;quantum backup keys are <b>now</b> available in Phantom.</h2>')
  assert.equal(result.result,'matched')
  assert.equal(result.firstSeen,now.toISOString())
})

test('SNS requires observed activation rather than a schedule, airdrop or test network', async () => {
  const positive='SNS migration. SRS-based .sol domains now resolve on Solana mainnet.'
  for (const text of [positive.replace('now resolve','will resolve'),positive.replace('mainnet','testnet'),
    positive+' Resolution of .sol domains is currently paused.', 'SNS delivered SRS-based .sol domains to eligible holders.']) {
    assert.equal((await scan(sns,text)).result,'pending',text)
  }
  assert.equal((await scan(sns,positive)).result,'matched')
  assert.equal((await scan(sns,'maintenance')).result,'unavailable')
})

test('bounded source reads fail closed, preserve previous matches and discard untrusted metadata', async () => {
  const last = await scan(phantom,launch)
  for (const bad of [()=>new Response('x',{status:503}),()=>new Response('x'.repeat(2*1024*1024+1)),
    ()=>new Response(launch,{headers:{'content-length':'999999999'}}),()=>Response.redirect('https://example.org/'),
    ()=>new Response('Vercel Security Checkpoint '+launch),()=>new Response(new Uint8Array([255]))]) {
    const calls=[]
    const result = await checkOfficial(phantom,{now,previous:{...last,raw:'private'},fetchImpl:async (url,options)=>{
      calls.push([url,options])
      return bad()
    }})
    assert.equal(calls.length,2)
    for (const [url,options] of calls) {
      assert.equal(new URL(url).hostname,'phantom.com')
      assert.equal(options.redirect,'error')
      assert.equal(options.credentials,'omit')
      assert.ok(options.signal instanceof AbortSignal)
    }
    assert.deepEqual(result,{...last,result:'unavailable'})
  }
  const fallbackOnly=await checkOfficial(phantom,{now, previous:last,
    fetchImpl:async url=>url.endsWith('/blog')?new Response('',{status:503}):new Response(plan)})
  assert.equal(fallbackOnly.result,'unavailable')
  assert.equal(fallbackOnly.firstSeen,last.firstSeen)
  assert.equal((await scan(phantom,plan,last)).result,'changed')
  const reviewed=record('agenc')
  const changed=await scan(reviewed,'Revised page')
  assert.equal(changed.result,'changed')
  assert.equal(viewPromise(reviewed,today,{...changed,at:now.toISOString()}).status,'Evidence recorded')
})

test('local checks add a dated automatic result without modifying personal proofs or following custom links', async () => {
  const original={...phantom,history:[],observations:[]}
  const updated=await updatePromise(original,'inspect',{}, {now,fetchImpl:response(launch)})
  const view=viewPromise(updated,today)
  assert.equal(view.status,'Automatic match')
  assert.equal(view.proofs[0].kind,'automatic')
  assert.equal(view.proofs[0].date,today)
  assert.equal(view.proofs[0].stage,phantom.target)
  assert.deepEqual(updated.proofs,[])
  const newer=await scan(phantom,plan,updated.sourceCheck)
  const next=viewPromise(updated,today,{...newer,at:today+'T10:40:00.000Z'})
  assert.equal(next.status,'Monitoring')
  assert.equal(next.automatic.result,'changed')
})

test('hosted data only supplies validated results, never URLs or arbitrary evidence', async () => {
  const official=await scan(phantom,launch)
  const checkpoint = { version:1, scannedAt:now.toISOString(), promises:{
    [phantom.id]:{ official:{ ...official,url:'https://example.org',raw:'secret' } },
    [sns.id]:{official}, unknown:{official},
  }}
  const fetchImpl=async()=>Response.json(checkpoint)
  const entries=await readPublicChecks({now,fetchImpl})
  assert.equal(entries.size,1)
  for (const first of [new Response('',{status:429}),Response.json({version:1,scannedAt:now.toISOString(),promises:{}})]) {
    const calls=[]
    const recovered = await readPublicChecks({now,fetchImpl:async url=>{
      calls.push(url)
      return calls.length===1 ? first : Response.json(checkpoint)
    }})
    assert.equal(calls.length,2)
    assert.equal(calls[1],'https://raw.githubusercontent.com/Blanksite/nalar/refs/heads/nalar-reports/state.json')
    assert.deepEqual(recovered,entries)
  }
  assert.deepEqual(entries.get(phantom.id),{...official,at:checkpoint.scannedAt})
  for(const invalid of [{firstSeen:'2030-01-02T00:00:00.000Z'},{key:'untrusted'},{index:91},{result:'forged'}]) {
    checkpoint.promises[phantom.id].official={...official,...invalid}
    await assert.rejects(readPublicChecks({now,fetchImpl}))
  }
})

test('the hourly monitor detects a new match, does not repeat it, and retries failures without losing evidence', async () => {
  const run = (at,text,previous) => scanPromises({
    now:new Date(at),previous, inspect:async p=>({evidence:p.proofs,errors:[]}),
    fetchImpl:async()=>Response.json([]),
    probe:(p,options)=>p.id===phantom.id ? checkOfficial(p,{...options,fetchImpl:response(text)}) :
      {result:p.proofs.length?'matched':'pending'},
  })
  const initial=await run(now,plan)
  const matched=await run(today+'T11:30:00Z',launch,initial.state)
  const later=await run(today+'T12:30:00Z',launch,matched.state)
  const cached=await run(today+'T13:30:00Z','unreachable',later.state)
  assert.equal(initial.state[phantom.id].status,'Monitoring')
  assert.equal(matched.state[phantom.id].status,'Automatic match')
  assert.equal(matched.state[phantom.id].changes.status,today+'T11:30:00.000Z')
  assert.deepEqual(later.state,matched.state)
  assert.match(matched.summary,/16 with reviewed evidence · 1 with automatic matches/)
  assert.match(matched.markdown,/Phantom Wallet.*Automatic match.*first seen 2026-12-16/)
  assert.equal(cached.errors.length,1)
  assert.equal(cached.state[phantom.id].status,'Automatic match')
  assert.match(cached.markdown,/Phantom Wallet.*Check unavailable/)
  assert.doesNotMatch(cached.markdown,/Manual review only|No configured checks|unreachable/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { stakingWatches } from '../src/watch-staking.mjs'

const sanctum = stakingWatches['watch-sanctum-reserve']
const marinade = stakingWatches['watch-marinade-liquid-staking']
const drift = stakingWatches['watch-drift-staked-sol']
const save = stakingWatches['watch-save']

test('Sanctum accepts only the reviewed Q3 PDF fingerprint', t=>{
  const doc = Buffer.from('%PDF-1.7\nsynthetic report\n%%EOF')
  assert.equal(sanctum.binary,true)
  assert.equal(sanctum.maxBytes,16*1024*1024)
  assert.equal(sanctum.match('162,000 SOL',doc),false)
  assert.throws(()=>sanctum.match('',Buffer.from('Unavailable')))
  // Exercise the expected digest without shipping a 15 MB report in the test suite.
  t.mock.method(crypto,'hash',(algo,raw)=>{
    assert.equal(algo,'sha256')
    assert.equal(raw,doc)
    return '4a0f167b22c2c698f80b00e3a556cc63c20efb82cd41e9b61145faebaab8e6c3'
  })
  assert.equal(sanctum.match('',doc),true)
})

test('Marinade ties the version, audit, commit and transaction to the same deployment', ()=>{
  const sig = 'A'.repeat(87)
  const text = '# Deployments\n## 2026-07-16 (v2.1.0): fix delinquent stakes and introduce deposit fees\n' +
    'commit: [\x600f031c4\x60](link)\ntx: ['+sig+'](https://solscan.io/tx/'+sig+')\naudits:\n* [Neodyme](link)'
  const check = value=>marinade.match('',Buffer.from(value))
  assert.equal(check(text),true)
  for (const [from,to] of [['07-16','07-17'],['v2.1.0','v2.0.0'],['0f031c4','d4e2023'],[sig,'TODO'],
    ['audits:','## 2026-08-01\naudits:'],['Neodyme','planned audit']]) assert.equal(check(text.replace(from,to)),false)
  assert.throws(()=>check('No deployment log'))
  const report = 'Marinade Q3 2026 quarterly report Jul 16 mSOL contract upgrade live Neodyme-audited upgrade of the liquid staking program, including improved handling of delinquent stake'
  assert.equal(marinade.fallback.match(report),true)
  assert.equal(marinade.fallback.match(report.replace('live','planned')),false)
})

test('Drift needs its dated release confirmation, including dSOL collateral', ()=>{
  const text = 'Drift in 2024: A Year In Review December 31, 2024. Liquid staking tokens like dSOL and BNSOL became available as collateral on Drift.'
  assert.equal(drift.match(text),true)
  for (const term of ['dSOL','December 31','became available','collateral on Drift']) {
    assert.equal(drift.match(text.replace(term,'planned')),false)
  }
})

const mint = 'SAVEDpx3nFNdzG3ymJfShYnrBuYy7LtQEABZQ3qtTFt'
const token = (symbol,mint)=>({liquidityToken:{symbol,mint}})
const collateral = token('saveSOL',mint), debt = token('SUSD','debtMint')
const pool = {name:'main',isPrimary:true,hidden:false,isPermissionless:false,reserves:[collateral,debt],
  description:'Users can now borrow SUSD against saveSOL.'}
const markets = pools=>save.match('',Buffer.from(JSON.stringify(pools)))

test('Save requires an explicit collateral pair in the same official pool', ()=>{
  assert.equal(markets([pool]),true)
  const main = {...pool,reserves:[collateral]}
  assert.equal(markets([main,{...pool,isPrimary:false,reserves:[debt]}]),false)
  for (const change of [{isPermissionless:true},{hidden:true},{reserves:[token('saveSOL','retired'),debt]},
    {description:''},{description:'Users will be able to use saveSOL as collateral for SUSD.'},
    {description:'Users can now borrow SUSD against saveSOL?'},{description:'SUSD and saveSOL are listed.'}]) {
    assert.equal(markets([main,{...pool,isPrimary:false,...change}]),false)
  }
})

test('Save treats invalid, truncated and unrecognizable data as unavailable', ()=>{
  for (const data of [null,[],{},[{}],[{...pool,reserves:[]}],[{...pool,reserves:[{}]}]]) {
    assert.throws(()=>markets(data),/market data unavailable/)
  }
  assert.throws(()=>save.match('',Buffer.from('503 Service unavailable')))
  assert.throws(()=>save.fallback.match('',Buffer.from('<rss></rss>')))
})

test('Save feed excludes the initial announcement, plans, quotes and other publishers', ()=>{
  const post = '<rss><channel><link>https://blog.save.finance/feed</link><item><link>https://blog.save.finance/new</link>' +
    '<pubDate>Mon, 01 Dec 2025 00:00:00 GMT</pubDate><content:encoded><![CDATA[<p>saveSOL is now accepted as collateral for SUSD.</p>]]></content:encoded></item></channel></rss>'
  const check = xml=>save.fallback.match('',Buffer.from(xml))
  assert.equal(check(post),true)
  for (const [from,to] of [['is now','will be'],['is now','is not'],['SUSD.','USDC.'],
    ['Mon, 01 Dec 2025','Wed, 24 Jul 2024'],['blog.save.finance/new','example.com/new']]) {
    assert.equal(check(post.replace(from,to)),false)
  }
  assert.equal(check(post.replaceAll('p>','blockquote>')),false)
  assert.throws(()=>check(post.replace('<pubDate>','<missing>')))
})

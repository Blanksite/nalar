import test from 'node:test'
import assert from 'node:assert/strict'
import { projects } from '../src/projects.mjs'
import { extract } from '../src/intent.mjs'
import { discoverPromises, discoveryView, feeds, renderDiscovery } from '../src/discovery.mjs'
import { github, rss } from '../src/feed-utils.mjs'
import { runScan } from '../src/monitor.mjs'
import sample from '../examples/watchlist.json' with {type:'json'}

const stamp='2026-12-16T03:00:00.000Z'
const next='2026-12-16T04:00:00.000Z'
const old='We will roll out limit orders for pools.'
const launch='We will deploy our new swap router on mainnet by January 15, 2027.'
const article='https://blog.orca.so/router/'
const feed = (body,url=article,date='Wed, 16 Dec 2026 01:00:00 GMT') =>
  '<rss><channel><item><title>Update</title><link>'+url+'</link><pubDate>'+date+'</pubDate><description><![CDATA[<p>'+body+'</p>]]></description></item></channel></rss>'
const read = (body, previous, time=next) => discoverPromises({
  now:new Date(time),previous,
  fetchImpl:async url=>url===feeds.orca.url && body ? new Response(body) : new Response('',{status:503}),
})

test('all project IDs have explicit HTTPS sources with no dynamic request targets',()=>{
  assert.deepEqual(Object.keys(feeds).sort(),Object.keys(projects).sort())
  for (const feed of Object.values(feeds)) {
    assert.equal(new URL(feed.url).protocol,'https:')
    assert.equal(typeof feed.parse,'function')
    if (feed.articlePrefix) {
      assert.equal(new URL(feed.articlePrefix).origin,new URL(feed.url).origin)
      assert.equal(typeof feed.article,'function')
    }
  }
})

test('classifies concrete future work, keeping dates precise and ignoring marketing, questions and cancellations',()=>{
  const [p]=extract(launch,'orca')
  assert.equal(p.target,'mainnet')
  assert.equal(p.due,'2027-01-15')
  assert.equal(extract("We'll merge the route planner by 2027-02-01.",'orca')[0].target,'code')
  assert.equal(extract('Orca plans to launch an order book next quarter.','orca')[0].due,'')
  assert.equal(extract('We will launch new vaults by February 30, 2027.','orca')[0].due,'')
  assert.equal(extract('We’re shipping new order types next month.','orca').length,1)
  assert.equal(extract('We’re going to enable new order types.','orca').length,1)
  assert.equal(extract('Mainnet deployment is scheduled for January 27, 2027.','orca')[0].due,'2027-01-27')
  for (const text of ['We launched a new swap router today.','Will we launch a new router?',
    'We will launch a router if the vote passes.','We will not roll out limit orders.',
    'We will launch the new router but the release was canceled.',
    'The community hopes to launch a new vault.', 'We will release a guide…',
    'We will launch rewards at https://unrelated.invalid', 'We will launch a giveaway.',
    'We will launch [a link](https://evil.invalid)', 'We might deploy a pool.']) {
    assert.deepEqual(extract(text,'orca'),[],text)
  }
})

test('headings and footer links stay separate from commitments in public channels and releases',()=>{
  const message='<div data-post="hylo_announcements/1"><div class="tgme_widget_message_text">Market news<br>'+
    'We plan to reopen the xZEC market next week.<br/>https://example.org</div>'+
    '<time datetime="2026-12-10T13:00:00Z"></time></div>'
  const [entry]=feeds.hylo.parse(message)
  assert.equal(extract(entry.text,'hylo').length,1)
  const [release]=github(JSON.stringify([{draft:false,html_url:article,published_at:stamp,
    body:'## Next\n- We will launch new vaults next month.\nhttps://example.org'}]))
  assert.equal(extract(release.text,'orca').length,1)
  const jupiter='jupiter-perpetual-exchange'
  assert.deepEqual(extract('Perps are unaffected. We will sunset Swap API V1 on January 20, 2027.',jupiter),[])
  assert.equal(extract('We will add new markets to Jupiter Perps next week.',jupiter).length,1)
})

test('RSS, Atom and release parsing skips scripts and recognizes only public items',()=>{
  assert.equal(rss(feed(launch+'<script>malicious()</script>'))[0].text,'Update. '+launch)
  const atom='<feed><entry><title>Guide</title><link href="'+article+'"/><updated>2026-12-16T01:00:00Z</updated><summary>We will add routing.</summary></entry></feed>'
  assert.deepEqual(rss(atom),[{url:article,text:'Guide. We will add routing.',date:'2026-12-16'}])
  assert.throws(()=>rss('<rss>broken'))
  assert.deepEqual(github('[{"draft":true}]'),[])
})

test('a first success establishes the baseline, outages retain it, and reposts do not duplicate announcements',async()=>{
  const empty=await read(null)
  assert.equal(empty.errors.length,20)
  const baseline=await read(feed(old),empty.state,stamp)
  assert.equal(baseline.state.entries.length,0)
  assert.equal(baseline.errors.length,19)
  const added=await read(feed(launch),baseline.state)
  const view=discoveryView(added.state,next)
  assert.equal(view.items.length,1)
  assert.equal(view.items[0].due,'2027-01-15')
  assert.equal(view.items[0].source,article)
  assert.equal(view.items[0].project,'Orca')
  assert.deepEqual(view.items[0].proofs,[])
  assert.match(renderDiscovery(added.state,next),/1 new in the last 24 hours/)
  const down=await read(null,added.state,'2026-12-16T05:00:00.000Z')
  assert.deepEqual(down.state,added.state)
  const repost=await read(feed(launch,article+'again/'),down.state,'2026-12-16T06:00:00.000Z')
  assert.deepEqual(repost.state.entries,added.state.entries)
  const later=await read(feed(old,article+'old/'),repost.state,'2026-12-17T06:00:00.000Z')
  assert.deepEqual(later.state.entries,added.state.entries)
  assert.match(renderDiscovery(later.state,'2026-12-17T06:00:00.000Z'),/0 new in the last 24 hours/)
})

test('invalid URLs, old stories, future posts, and modified checkpoints cannot manufacture evidence',async()=>{
  const baseline=await read(feed(old),null,stamp)
  for (const src of ['https://evil.invalid/article','https://malicious@blog.orca.so/post','javascript:alert(1)']) {
    assert.deepEqual((await read(feed(launch,src),baseline.state)).state.entries,[])
  }
  for (const day of ['2026-12-15','2026-12-17']) {
    assert.deepEqual((await read(feed(launch,article,day),baseline.state)).state.entries,[])
  }
  const raw={slug:'orca',title:launch.slice(0,-1),at:next,published:'2026-12-16',source:article}
  const data={version:1,entries:[
    {...raw,source:'https://untrusted.invalid'}, {...raw,title:'We will launch <script>alert(1)</script>'},
    {...raw,at:'2027-02-10T00:00:00.000Z'}, {...raw,slug:'constructor'},
    {...raw,proofs:[{stage:'mainnet'}],due:'2025-04-01',project:'Fake',status:'Evidence recorded',id:'votor'},
  ]}
  const {items}=discoveryView(data,next)
  assert.equal(items.length,1)
  assert.deepEqual(items[0].proofs,[])
  assert.equal(items[0].project,'Orca')
  assert.match(items[0].id,/^auto-/)
  assert.doesNotMatch(renderDiscovery(data,next),/untrusted|script|Fake|Evidence recorded/)
})

test('a newly linked article is fetched only within the pinned path and retried after an outage',async()=>{
  const calls=[]
  const article=feeds['phantom-wallet'].articlePrefix+'new-post'
  async function poll(slug,previous,ok=true) {
    return discoverPromises({now:new Date(next),previous,fetchImpl:async (url,options)=>{
      assert.equal(options.redirect,'error')
      assert.equal(options.credentials,'omit')
      if (url===feeds['phantom-wallet'].url) return new Response('<a href="/learn/blog/'+slug+'"><h2>Announcement</h2>Dec 16, 2026</a>')
      if (url.startsWith('https://x.com/') || Object.values(feeds).some(feed=>feed.url===url)) return new Response('',{status:503})
      calls.push(url)
      return ok ? new Response('<article><p>'+launch+'</p><a href="https://example.org">More</a></article>') :
        new Response('',{status:503})
    }})
  }
  const initial=await poll('old-post')
  assert.equal(calls.length,0)
  const missed=await poll('new-post',initial.state,false)
  assert.equal(missed.state.entries.length,0)
  const success=await poll('new-post',missed.state)
  assert.equal(success.state.entries.length,1)
  await poll('new-post',success.state)
  assert.deepEqual(calls,[article,article])
})

test('hourly and morning reports carry automatically detected entries without modifying the curated list',async()=>{
  const baseline=await read(feed(old),null,stamp)
  const run=await runScan({
    now:new Date(next),gather:async()=>sample,
    watch:async()=>({state:{},markdown:'## Promise Tracker',summary:'Curated list',errors:[]}),
    discover:async()=>read(feed(launch),baseline.state),
  })
  assert.equal(run.state.discovery.entries.length,1)
  assert.deepEqual(run.state.promises,{})
  for (const report of [run.brief,run.latest]) {
    assert.match(report,/Automatically detected promises/)
    assert.match(report,/Orca · \[We will deploy our new swap router/)
    assert.match(report,/Due 2027-01-15/)
  }
})

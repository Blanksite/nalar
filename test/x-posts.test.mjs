import assert from 'node:assert/strict'
import test from 'node:test'
import { discoverPromises, discoveryView, renderDiscovery, feeds, localProfiles } from '../src/discovery.mjs'
import { projects } from '../src/projects.mjs'
import { parseProfile, profiles, xSource } from '../src/x-posts.mjs'

const start='2026-12-16T03:00:00.000Z'
const hour='2026-12-16T04:00:00.000Z'
const later='2026-12-16T05:00:00.000Z'
const old='2026-12-16T02:00:00.000Z'
const fresh='2026-12-16T03:30:00.000Z'
const promise='We will launch limit orders on January 20, 2027.'
const profile=profiles.orca_so
const postId=time=>((BigInt(Date.parse(time))-1288834974657n)<<22n).toString()

function post(time,body,user=profile,extra={}) {
  const id=postId(time)
  const result={__typename:'Tweet',rest_id:id,
    core:{user_results:{result:{rest_id:user.author,core:{screen_name:user.handle}}}},
    details:{full_text:body,created_at_ms:Date.parse(time)},...extra}
  return {content:{itemContent:{tweet_results:{rest_id:id,result}}}}
}

function page(entries,pin) {
  const instructions=[{__typename:'TimelineAddEntries',entries}]
  if (pin) instructions.unshift({__typename:'TimelinePinEntry',entry:pin})
  const timeline={id:'ProfileOriginalsProduct-Timeline',instructions}
  const data={user_result_by_screen_name:{result:{profile_user_originals_timeline:{timeline}}}}
  return '<script>throw Error("Do not run page code")</script><script nonce="x">($R=>({kind:0,value:'+
    JSON.stringify(JSON.stringify({data}))+'}))()</script>'
}

async function scan(stamp,previous,html,options={}) {
  const requests=[]
  const result=await discoverPromises({previous,now:new Date(stamp),fetchImpl:async (url,init)=>{
    requests.push({url,init})
    if (url===(options.account??profile).url && html) return new Response(html)
    if (url===feeds.orca.url && options.article) {
      return new Response('<rss><channel><item><title>Update</title><link>https://blog.orca.so/new/</link>'+
        '<description>'+options.article+'</description></item></channel></rss>')
    }
    return new Response('',{status:503})
  }})
  for (const {url,init} of requests) {
    assert.equal(init.redirect,'error')
    assert.equal(init.credentials,'omit')
    assert.equal(init.headers.Authorization,undefined)
    assert.ok([...Object.values(profiles),...Object.values(feeds)].some(x=>x.url===url))
  }
  return result
}

test('pinned X identities cover the 19 projects with both marginfi and its successor',()=>{
  const all=Object.values(profiles)
  assert.equal(all.length,20)
  assert.deepEqual([...new Set(all.map(p=>p.slug))].sort(),Object.keys(projects).sort())
  assert.equal(new Set(all.map(p=>p.author)).size,all.length)
  for (const p of all) {
    assert.match(p.author,/^\d{18,19}$/)
    assert.match(p.url,/^https:\/\/x\.com\/[a-zA-Z0-9_]{1,15}$/)
  }
  assert.equal(profiles.marginfi.slug,profiles.project0.slug)
  assert.equal(profiles.VelocityDEX.slug,'drift-staked-sol')
})

test('only original text from the pinned author is eligible, even with quotes, pins and reposts',()=>{
  const quote=post(fresh,promise,profiles.phantom)
  const original=post(old,'Update\nWe will integrate @solana payments next month. https://t.co/AbCD',
    profile,{quoted_status_result:quote})
  const posts=parseProfile(page([
    original,quote,post(fresh,promise,{...profile,author:'1'}),
    post(fresh,promise,{...profile,handle:'other'}),
    post(fresh,'RT @someone: '+promise),post(fresh,promise,profile,{retweeted_status_results:quote}),
    post(fresh,promise,profile,{details:{created_at_ms:Date.parse(old),full_text:promise}}),
  ],original),profile)
  assert.equal(posts.length,1)
  assert.equal(posts[0].text,'Update\nWe will integrate solana payments next month.')
  assert.equal(posts[0].url,profile.url+'/status/'+postId(old))
  assert.equal(posts[0].postedAt,old)
  for (const bad of ['<h1>Login</h1>',page([]),page([quote]),'<script>ProfileOriginalsProduct-Timeline value:"broken"</script>']) {
    assert.throws(()=>parseProfile(bad,profile))
  }
})

test('initial scan skips the archive, then a new X commitment and blog copy become one linked entry',async()=>{
  const baseline=await scan(start,null,page([post(old,'Earlier news.')]),{article:'Initial blog.'})
  assert.equal(baseline.state.entries.length,0)
  const carried=await scan(hour,baseline.state,page([post(old,'Earlier news.'),post(fresh,promise)],
    post('2026-12-16T02:55:00.000Z','We will publish the older roadmap.')),{article:promise})
  const view=discoveryView(carried.state,hour)
  assert.equal(view.items.length,1)
  assert.equal(view.items[0].source,profile.url+'/status/'+postId(fresh))
  assert.equal(view.items[0].due,'2027-01-20')
  assert.deepEqual(view.items[0].proofs,[])
  assert.equal(view.checked,1)
  assert.equal(view.x.checked,1)
  assert.equal(view.x.total,20)
  assert.equal(view.x.profiles.find(p=>p.handle===profile.handle).postedAt,fresh)
  assert.match(renderDiscovery(carried.state,hour),/1\/20 public X profiles checked/)
  const outage=await scan(later,carried.state,null)
  const failed=discoveryView(outage.state,later)
  assert.equal(failed.x.checked,0)
  assert.deepEqual(failed.items,view.items)
  assert.deepEqual(outage.state.x,carried.state.x)
  assert.match(outage.errors.join(' '),/X profiles unavailable/)
  assert.match(renderDiscovery(outage.state,later),/2026-12-16 04:00 UTC/)
})

test('a rate limit stops the remaining X requests and keeps every previous profile',async()=>{
  const baseline=await scan(start,null,page([post(old,'Already available.')]))
  let requests=0
  const limited=await discoverPromises({now:new Date(hour),previous:baseline.state,fetchImpl:async url=>{
    if (url.startsWith('https://x.com/')) requests++
    return new Response('Do not include the response body in reports',{status:429})
  }})
  assert.ok(requests>=1 && requests<=2)
  assert.deepEqual(limited.state.x,baseline.state.x)
  assert.match(limited.errors.join(' '),/all accounts \(rate limit\)/)
  assert.doesNotMatch(limited.errors.join(' '),/response body/)
})

test('X can start after the original feeds and recover independently from an outage or a stale response',async()=>{
  const first=await scan(start,null,page([post(old,promise)]))
  const legacy={...first.state}
  delete legacy.x
  assert.equal(discoveryView(legacy,start).x,undefined)
  const baseline=await scan(start,legacy,page([post(old,promise)]))
  const outage=await scan(hour,baseline.state,'Please log in')
  const restored=await scan(later,outage.state,page([post(fresh,'We will release new vaults next month.')]))
  assert.equal(restored.state.entries.length,1)
  const again=await scan('2026-12-16T06:00:00.000Z',restored.state,page([post(old,promise)]))
  assert.equal(again.state.x.orca_so.latest,profile.url+'/status/'+postId(fresh))
  assert.deepEqual(again.state.entries,restored.state.entries)
})

test('Project 0 only supplies explicit marginfi commitments',async()=>{
  const account=profiles.project0
  const baseline=await scan(start,null,page([post(old,'Already live.',account)]),{account})
  const body='We will deploy new vaults. We will enable marginfi migrations next month.'
  const next=await scan(hour,baseline.state,page([post(fresh,body,account)]),{account})
  assert.deepEqual(next.state.entries.map(x=>x.title),['We will enable marginfi migrations next month'])
})

test('opt-in recent search replaces profile reads and never sends credentials to project feeds',async()=>{
  const baseline=await scan(start,null,page([post(old,'Earlier announcement.')]))
  const requests=[]
  const result=await discoverPromises({now:new Date(hour),previous:baseline.state,xToken:'offline-test-only',
    fetchImpl:async (url,init)=>{
      requests.push({url,auth:init.headers.Authorization})
      if (new URL(url).hostname!=='api.x.com') return new Response('',{status:503})
      return Response.json({meta:{result_count:1},data:[{
        id:postId(fresh),text:promise,created_at:fresh,author_id:profile.author,
      }]})
    }})
  assert.equal(requests.filter(r=>r.auth).length,1)
  assert.ok(requests.every(r=>!r.auth || new URL(r.url).hostname==='api.x.com'))
  assert.ok(!requests.some(r=>new URL(r.url).hostname==='x.com'))
  const view=discoveryView(result.state,hour)
  assert.equal(view.x.checked,20)
  assert.equal(view.items.length,1)
  assert.equal(view.items[0].source,profile.url+'/status/'+postId(fresh))
  assert.doesNotMatch(JSON.stringify(result),/offline-test-only/)
})

test('a local read fills a gap once per hour without changing the hosted report or duplicating later entries',async()=>{
  const supplement=localProfiles()
  const first=await scan(start,null,page([post(old,'Existing announcement.')]))
  const view=discoveryView(first.state,hour)
  const baseline=structuredClone(first.state.x)
  const other=view.x.profiles.filter(p=>p.handle!==profile.handle)
  for (const p of other) p.checked=true
  view.x.checked=19
  let requests=0
  const fetchImpl=async (url,init)=>{
    requests++
    assert.equal(url,profile.url)
    assert.equal(init.credentials,'omit')
    return new Response(page([post(fresh,promise)]))
  }
  const local=await supplement(view,baseline,fetchImpl,new Date(hour))
  assert.equal(local.x.checked,19)
  assert.equal(local.x.local,1)
  assert.equal(local.items[0].localDetection,true)
  assert.equal(local.items[0].source,profile.url+'/status/'+postId(fresh))
  assert.deepEqual(baseline,first.state.x)
  assert.equal(view.items.length,0)
  const again=await supplement(view,baseline,fetchImpl,new Date('2026-12-16T04:05:00Z'))
  assert.deepEqual(again,local)
  assert.equal(requests,1)
  const hosted=await scan(later,first.state,page([post(fresh,promise)]))
  const cloud=discoveryView(hosted.state,later)
  cloud.x.profiles.forEach(p=>{p.checked=true})
  const merged=await supplement(cloud,hosted.state.x,fetchImpl,new Date(later))
  assert.equal(merged.x.local,0)
  assert.equal(merged.items.length,1)
  assert.equal(merged.items[0].localDetection,undefined)
  assert.equal(requests,1)
})

test('untrusted report links cannot substitute another handle, a future post, or a spoofed URL',()=>{
  const url=profile.url+'/status/'+postId(fresh)
  const row={slug:'orca',title:promise.slice(0,-1),source:url,published:hour.slice(0,10),at:hour}
  assert.equal(xSource('orca',url).handle,profile.handle)
  const links=[url.replace('orca_so','phantom'),url.replace('x.com','x.com.invalid'),url+'?x=1',url+'/',
    url+'#extra',url.replace('orca_so','constructor'),profile.url+'/status/'+postId(later)]
  const entries=[...links.map(source=>({...row,source})),{...row,published:''}]
  const bad=discoveryView({version:1,entries,x:{orca_so:{latest:links[0],checkedAt:hour}}},hour)
  assert.deepEqual(bad.items,[])
  assert.equal(bad.x.checked,0)
  assert.ok(bad.x.profiles.every(p=>!p.latest))
})

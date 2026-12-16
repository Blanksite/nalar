import { projects } from './projects.mjs'
import { read } from './public-read.mjs'
import { digest, extract } from './intent.mjs'
import { marketFeeds } from './feeds-market.mjs'
import { stakingFeeds } from './feeds-staking.mjs'
import { productFeeds } from './feeds-products.mjs'
import { parseProfile, profiles, xSource, xView } from './x-posts.mjs'
import { searchX } from './x-api.mjs'

export const feeds = { ...marketFeeds, ...stakingFeeds, ...productFeeds }
const validDay = s => typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s
const validTime = (s,end) => typeof s==='string' && s <= end && Number.isFinite(Date.parse(s)) && new Date(s).toISOString()===s
const decode = bytes => new TextDecoder('utf8',{fatal:true}).decode(bytes)

// Publisher-supplied links are display-only. Restrict shared hosts to their
// exact project paths. Article requests below are rebuilt from pinned prefixes.
function sourceURL(value, feed) {
  if (typeof value!=='string' || !/^(https:\/\/|\/)/i.test(value) || value.length>750) return
  const url = URL.parse(value,feed.url)
  const origin = new URL(feed.url)
  if (!url || url.protocol!=='https:' || url.username || url.password || url.port ||
    ![origin.hostname,...(feed.hosts ?? [])].includes(url.hostname)) return
  if (url.hostname==='t.me') {
    const channel=origin.pathname.split('/')[2]
    if (url.pathname.split('/')[1].toLowerCase()!==channel?.toLowerCase() || !/^\/\w+\/\d+$/.test(url.pathname)) return
  }
  if (url.hostname==='github.com') {
    const parts = origin.pathname.split('/').filter(Boolean)
    const base = '/'+parts.slice(parts[0]==='repos'?1:0,parts[0]==='repos'?3:2).join('/').toLowerCase()
    if (url.pathname.toLowerCase()!==base && !url.pathname.toLowerCase().startsWith(base+'/')) return
  }
  url.search=''
  if (/[<>()\[\]|\\\s]/.test(url.href)) return
  return url.href
}

function articleURL(feed, url) {
  if (!url.startsWith(feed.articlePrefix)) return
  const slug = url.slice(feed.articlePrefix.length)
  if (/^[a-z0-9][a-z0-9-]{0,220}\/?$/i.test(slug)) return feed.articlePrefix+slug
}

// Only data verified by these rules crosses the public checkpoint boundary.
// The tracker never inherits a proof, private field, deadline or status from a post.
function record(entry, stamp) {
  if (typeof entry?.slug!=='string' || !Object.hasOwn(projects,entry.slug) || !validTime(entry.at,stamp)) return
  const {slug,title,at,published}=entry
  if (published!=='' && (!validDay(published) || published>at.slice(0,10))) return
  const social=xSource(slug,entry.source)
  if (social && (social.postedAt>at || published!==social.postedAt.slice(0,10) ||
    (social.handle==='project0' && !/\bmarginfi\b/i.test(title)))) return
  const source=social ? entry.source : sourceURL(entry.source,feeds[slug])
  if (!source || source!==entry.source || typeof title!=='string' || title.length>180) return
  const match=extract(title,slug).find(x=>x.title===title)
  if (!match) return
  const announced=published || at.slice(0,10)
  if (match.due && match.due<announced) return
  return { ...match, project:projects[slug], source, announced, discoveredAt:at,
    undated:!published, proofs:[] }
}

export function discoveryView(data, stamp) {
  if (data?.version!==1 || !Array.isArray(data.entries)) return
  const records = new Map()
  for (const entry of data.entries) {
    const item = record(entry,stamp)
    if (item && !records.has(item.id)) records.set(item.id,item)
  }
  const checked = Object.keys(projects).filter(id=>data.feeds?.[id]?.checkedAt===stamp).length
  const items = [...records.values()].sort((a,b)=>b.discoveredAt.localeCompare(a.discoveredAt))
  return { items, checked, total:Object.keys(projects).length, at:stamp, x:xView(data.x,stamp) }
}

function priorFeed(previous, key, stamp) {
  if (previous?.key!==key || !validTime(previous.since,stamp) || !validTime(previous.checkedAt,stamp) ||
    !Array.isArray(previous.seen) || !previous.seen.every(s=>typeof s==='string' && /^[\da-f]{20}$/.test(s))) return
  return { key, since:previous.since, checkedAt:previous.checkedAt, seen:previous.seen.slice(0,160) }
}

async function readFeed(url,fetchImpl,limit) {
  try {
    return await read(url,fetchImpl,limit,15000)
  } catch (error) {
    if (error.name!=='TimeoutError' && !['UND_ERR_CONNECT_TIMEOUT','ECONNRESET','EAI_AGAIN'].includes(error.cause?.code)) throw error
    return read(url,fetchImpl,limit,15000)
  }
}

async function inspect(slug, previous, stamp, fetchImpl) {
  const feed=feeds[slug]
  const key=digest(feed.url+'|'+(feed.articlePrefix??''))
  const prior=priorFeed(previous,key,stamp)
  const entries=[]
  try {
    const raw=await readFeed(feed.url,fetchImpl,feed.maxBytes ?? 2*1024*1024)
    const posts=feed.parse(decode(raw))
    if (!Array.isArray(posts)) throw new Error('Unreadable announcement list')
    const seen=new Set(prior?.seen)
    const current=new Set()
    let valid=0, partial=false, downloads=0
    // Index pages may include an unsorted archive. Prefer recent, dated posts.
    const latest=posts.slice().sort((a,b)=>(b.date || '').localeCompare(a.date || '')).slice(0,60)
    for (const post of latest) {
      const source=sourceURL(post?.url,feed)
      if (!source || !post.text || typeof post.text!=='string' ||
        (post.date && (!validDay(post.date) || post.date>stamp.slice(0,10)))) continue
      valid++
      const link=feed.articlePrefix && articleURL(feed,source)
      const fingerprint=digest(link || source+'|'+post.text)
      if (current.has(fingerprint)) continue
      let text=post.text
      if (prior && !seen.has(fingerprint) && (!post.date || post.date>=prior.since.slice(0,10)) && link) {
        // Only new posts on a fixed host and path, never links inside a post.
        if (downloads++ >= 3) { partial=true; continue }
        try {
          const html=decode(await readFeed(link,fetchImpl,3*1024*1024))
          const article=feed.article(html)
          if (!article || typeof article!=='string') throw new Error('No article')
          text+='. '+article
        } catch { partial=true; continue }
      }
      current.add(fingerprint)
      if (seen.has(fingerprint) || (prior && post.date && post.date<prior.since.slice(0,10))) continue
      for (const candidate of extract(text,slug)) {
        const signature=candidate.id.slice(5)
        current.add(signature)
        if (prior && !seen.has(signature)) entries.push({slug,title:candidate.title,source,published:post.date || '',at:stamp})
      }
    }
    if (posts.length && !valid) throw new Error('No validated article links')
    const state={key,since:prior?.since ?? stamp,checkedAt:partial?prior.checkedAt:stamp,
      seen:[...new Set([...current,...seen])].slice(0,160)}
    return {state,entries,partial}
  } catch {
    return {state:prior,entries:[],partial:true}
  }
}

// Each account starts independently. A missing, rate-limited or unrecognized
// public timeline must never replace a good baseline with an empty one.
async function inspectProfile(profile, previous, stamp, fetchImpl, batch) {
  const {slug,handle,url,author}=profile
  const key=digest(url+'|'+author)
  const prior=priorFeed(previous,key,stamp)
  const last=xSource(slug,previous?.latest)
  if (prior && last?.handle===handle && last.postedAt<=prior.checkedAt) prior.latest=previous.latest
  const unavailable=reason=>({state:prior,entries:[],reason})
  if (batch.paused) return unavailable('rate limit')
  let received=false
  try {
    if (batch.error) throw batch.error
    let posts=batch.posts?.[handle]
    if (!posts) {
      const html=decode(await read(url,fetchImpl,1600000,15000,'text/html'))
      received=true
      posts=parseProfile(html,profile).filter(p=>p.postedAt<=stamp)
      if (!posts.length) throw new Error('No dated posts')
    }
    const entries=[], seen=new Set()
    for (const post of posts) {
      const id=digest(post.url)
      seen.add(id)
      for (const candidate of extract(post.text,slug)) {
        if (handle==='project0' && !/\bmarginfi\b/i.test(candidate.title)) continue
        const signature=candidate.id.slice(5)
        seen.add(signature)
        if (!prior || post.postedAt<prior.since || prior.seen.includes(id) || prior.seen.includes(signature)) continue
        entries.push({slug,title:candidate.title,source:post.url,published:post.date,at:stamp})
      }
    }
    const latest=prior?.latest && (!posts.length || last.postedAt>posts[0].postedAt) ? prior.latest : posts[0]?.url ?? ''
    return {state:{key,since:prior?.since ?? stamp,checkedAt:stamp,latest,
      ...(batch.posts ? {api:true} : {}),
      seen:[...new Set([...seen,...(prior?.seen ?? [])])].slice(0,160)},entries}
  } catch (error) {
    if (error?.status===429) {
      batch.paused=true
      return unavailable('rate limit')
    }
    if (Number.isInteger(error?.status) && error.status>=300 && error.status<=599) return unavailable('HTTP '+error.status)
    if (error?.name==='TimeoutError') return unavailable('timeout')
    return unavailable(received?'no verifiable public posts':'request failed')
  }
}

async function poll(sources, concurrency, inspectOne) {
  const queue=sources.entries(), results=[]
  await Promise.all(Array.from({length:concurrency},async()=>{
    for (const [i,source] of queue) results[i]=await inspectOne(source)
  }))
  return results
}

// A dashboard's own public reads stay on that machine. Never mark them as
// successful cloud checks or send local records to the report branch.
export function localProfiles() {
  const cache=new Map(), detections=new Map()
  return async function supplement(view, baseline, fetchImpl, now=new Date()) {
    if (!view?.x) return view
    const stamp=now.toISOString()
    const batch={paused:false}
    const timeout=AbortSignal.timeout(18000)
    const request=(url,init)=>fetchImpl(url,{...init,signal:AbortSignal.any([timeout,init.signal])})
    const list=await poll(view.x.profiles,2,async p=>{
      if (p.checked) return p
      const previous=cache.get(p.handle)
      if (previous && now.getTime()-previous.time<3600000) return previous.profile.checkedAt>p.checkedAt ? previous.profile : p
      const prior=previous?.state?.checkedAt>p.checkedAt ? previous.state : baseline?.[p.handle]
      const result=await inspectProfile(profiles[p.handle],prior,stamp,request,batch)
      let profile=p
      if (!result.reason) {
        const {latest}=result.state
        const {postedAt}=xSource(profiles[p.handle].slug,latest)
        profile={...p,latest,postedAt,localAt:stamp,checkedAt:stamp}
        for (const entry of result.entries) {
          const item=record(entry,stamp)
          if (item && !detections.has(item.id)) detections.set(item.id,{...item,localDetection:true})
        }
      }
      cache.set(p.handle,{time:now.getTime(),state:result.state,profile})
      return profile
    })
    for (const item of view.items) detections.delete(item.id)
    return {...view,items:[...view.items,...detections.values()],
      x:{...view.x,profiles:list,local:list.filter(p=>p.localAt).length}}
  }
}

export async function discoverPromises({now=new Date(),previous,fetchImpl=fetch,xToken}={}) {
  const stamp=now.toISOString()
  const items=new Map()
  const remember=entry=>{
    const item=record(entry,stamp)
    if (item && !items.has(item.id)) items.set(item.id,{
      slug:entry.slug,title:item.title,source:item.source,published:entry.published,at:item.discoveredAt,
    })
  }
  if (previous?.version===1 && Array.isArray(previous.entries)) previous.entries.forEach(remember)
  const slugs=Object.keys(projects)
  const accounts=Object.values(profiles)
  const batch={paused:false}
  if (xToken) {
    try {
      batch.posts=await searchX({token:xToken,now,previous:previous?.x,fetchImpl})
    } catch (error) {
      batch.error=error
    }
  }
  const [results,social]=await Promise.all([
    poll(slugs,4,slug=>inspect(slug,previous?.feeds?.[slug],stamp,fetchImpl)),
    poll(accounts,2,p=>inspectProfile(p,previous?.x?.[p.handle],stamp,fetchImpl,batch)),
  ])
  const errors=[]
  const states={}, x={}, missing=new Map()
  // Prefer a direct post over a copy in an announcement channel in this scan.
  // Entries already recorded on a previous scan keep their original source.
  for (const [i,{handle}] of accounts.entries()) {
    const result=social[i]
    if (result.state) x[handle]=result.state
    result.entries.forEach(remember)
    if (result.reason) {
      if (!missing.has(result.reason)) missing.set(result.reason,[])
      missing.get(result.reason).push(handle)
    }
  }
  for (const [reason,handles] of missing) {
    const names=handles.length===accounts.length?'all accounts':handles.join(', ')
    errors.push('X profiles unavailable for '+names+' ('+reason+'). Nalar will retry.')
  }
  for (const [i,slug] of slugs.entries()) {
    const result=results[i]
    if (result.state) states[slug]=result.state
    result.entries.forEach(remember)
    if (result.partial) errors.push(projects[slug]+' announcement check incomplete. Nalar will retry.')
  }
  return {state:{version:1,feeds:states,x,entries:[...items.values()]},errors}
}

export function renderDiscovery(data, stamp) {
  const view=discoveryView(data,stamp)
  if (!view) return ''
  const recent = item => Date.parse(stamp)-Date.parse(item.discoveredAt)<86400000
  const fresh=view.items.filter(recent).length
  const coverage=view.x ? view.x.checked+'/'+view.x.total+' public X profiles checked · ' : ''
  const lastChecks=view.x?.profiles.filter(p=>!p.checked && p.checkedAt).map(p=>p.checkedAt).sort()
  const previous=lastChecks?.length ? ['Last successful check for '+lastChecks.length+' unavailable X '+
    (lastChecks.length===1?'profile':'profiles')+' was at or after '+lastChecks[0].slice(0,16).replace('T',' ')+' UTC.',''] : []
  const intro=view.checked+'/'+view.total+' announcement sources checked · '+coverage+fresh+' new in the last 24 hours · '+view.items.length+' detected in total.'
  const lines=view.items.map(item=>{
    const title=item.title.replace(/([_*~])/g,'\\$1')
    const timing=item.due ? ' · '+(item.due<stamp.slice(0,10)?'Past deadline ':'Due ')+item.due : ''
    return '- '+(recent(item)?'**New** · ':'')+item.project+' · ['+title+']('+item.source+') · First seen '+item.discoveredAt.slice(0,10)+timing
  })
  return ['### Automatically detected promises','',intro,'',...previous,...lines,
    ...(lines.length ? ['', 'These announcements are leads. Detection does not establish delivery.'] : [])].join('\n')
}

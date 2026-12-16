import { projects } from './projects.mjs'

// The public handle and stable author ID must both match. Keep IDs as strings.
// The project sources for this mapping are linked in docs/MONITOR.md.
const accounts = [
  ['agenc','a_g_e_n_c','2019068192891547648'],
  ['hylo','hylo_so','1759922066122215424'],
  ['orca','orca_so','1308560600532803584'],
  ['raydium','Raydium','1358454920299433985'],
  ['meteora-damm-v2','MeteoraAG','1384042881808166924'],
  ['jupiter-perpetual-exchange','JupiterExchange','1446489618208067586'],
  ['pumpfun','Pumpfun','1622243071806128131'],
  ['jito-liquid-staking','jito','1552378476560355331'],
  ['sanctum-reserve','sanctumso','1679030141140504576'],
  ['marinade-liquid-staking','MarinadeFinance','1375046230858993664'],
  ['drift-staked-sol','VelocityDEX','1395713029593989121'],
  ['save','save_finance','1389662605149573122'],
  ['marginfi-lending','marginfi','1432814058831429635'],
  ['marginfi-lending','project0','1886899288174661632'],
  ['streamflow','streamflow_fi','1393137074979713024'],
  ['phantom-wallet','phantom','1379053041995890695'],
  ['debridge','debridge','1382059360130588674'],
  ['dex-screener','dexscreener','1452480311405727751'],
  ['ondo-yield-assets','Ondo','1368671059906469889'],
  ['solana-name-service','sns','1280715218947989506'],
]

export const profiles = Object.fromEntries(accounts.map(([slug,handle,author])=>[
  handle, {slug,handle,author,url:'https://x.com/'+handle},
]))

// X status IDs encode the creation time in the high bits. Never derive a
// publication date from the order of the posts, which can include pins.
function postTime(id) {
  if (typeof id!=='string' || !/^[1-9]\d{17,18}$/.test(id)) return
  return new Date(Number(BigInt(id)>>22n)+1288834974657).toISOString()
}

export function xSource(slug,url) {
  if (typeof url!=='string' || url.length>90) return
  const match=url.match(/^https:\/\/x\.com\/(\w{1,15})\/status\/([1-9]\d{17,18})$/)
  if (!match || !Object.hasOwn(profiles,match[1])) return
  const profile=profiles[match[1]]
  if (profile.slug!==slug || url!==profile.url+'/status/'+match[2]) return
  return {handle:profile.handle,postedAt:postTime(match[2])}
}

// Only read the profile's public original posts. Decode JSON string literals
// as data. Never execute scripts, traverse quoted posts, or open linked URLs.
function timeline(html) {
  for (const [,block] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (!block.includes('ProfileOriginalsProduct-Timeline')) continue
    for (const [,value] of block.matchAll(/\bvalue:\s*("(?:[^"\\]|\\.)*")/g)) {
      if (!value.includes('ProfileOriginalsProduct-Timeline')) continue
      const result=JSON.parse(JSON.parse(value)).data?.user_result_by_screen_name?.result
      const feed=result?.profile_user_originals_timeline?.timeline
      if (feed?.id==='ProfileOriginalsProduct-Timeline' && Array.isArray(feed.instructions)) return feed.instructions
    }
  }
  throw new Error('Public X timeline unavailable')
}

// Drop only trailing media links. A URL in the middle of a sentence still
// triggers the normal reject rule. Never follow shortened links.
export function postText(body) {
  return body.replace(/(?:[ \t]+https:\/\/t\.co\/[a-zA-Z0-9]+)+[ \t]*$/gm,'')
    .replace(/(^|\s)@([a-zA-Z0-9_]{1,15})\b/g,'$1$2').trim()
}

export function parseProfile(html, profile) {
  const posts=new Map()
  for (const instruction of timeline(html)) {
    const entries=instruction.__typename==='TimelinePinEntry' ? [instruction.entry] :
      instruction.__typename==='TimelineAddEntries' ? instruction.entries : []
    for (const entry of entries) {
      const item=entry?.content?.itemContent?.tweet_results
      const post=item?.result
      const user=post?.core?.user_results?.result
      if (post?.__typename!=='Tweet' || user?.rest_id!==profile.author ||
        user.core?.screen_name?.toLowerCase()!==profile.handle.toLowerCase() ||
        post.rest_id!==item.rest_id || post.retweeted_status_results || post.legacy?.retweeted_status_id_str) continue
      const postedAt=postTime(post.rest_id)
      const body=post.details?.full_text
      if (!postedAt || !Number.isSafeInteger(post.details?.created_at_ms) ||
        Math.abs(Date.parse(postedAt)-post.details.created_at_ms)>2000 || typeof body!=='string' ||
        !body.trim() || /^\s*RT\s+@/i.test(body)) continue
      const url=profile.url+'/status/'+post.rest_id
      const text=postText(body)
      posts.set(url,{url,text,date:postedAt.slice(0,10),postedAt})
    }
  }
  if (!posts.size) throw new Error('No verified X posts')
  return [...posts.values()].sort((a,b)=>b.postedAt.localeCompare(a.postedAt))
}

export function xView(data,stamp) {
  if (!data) return
  const list=Object.values(profiles).map(({slug,handle})=>{
    const feed=data[handle]
    const link=xSource(slug,feed?.latest)
    const known=link?.handle===handle && typeof feed.checkedAt==='string' &&
      Number.isFinite(Date.parse(feed.checkedAt)) && new Date(feed.checkedAt).toISOString()===feed.checkedAt &&
      link.postedAt<=feed.checkedAt && feed.checkedAt<=stamp
    const emptySearch=feed?.api===true && feed.latest==='' && feed.checkedAt===stamp
    return {project:projects[slug],handle,checked:emptySearch || (known && feed.checkedAt===stamp),
      latest:known ? feed.latest : '',postedAt:known ? link.postedAt : '',checkedAt:known ? feed.checkedAt : ''}
  })
  return {checked:list.filter(p=>p.checked).length,total:list.length,profiles:list}
}

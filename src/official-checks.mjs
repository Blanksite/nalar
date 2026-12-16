import { createHash } from 'node:crypto'
import records from '../config/promises.json' with { type: 'json' }
import { marketWatches } from './watch-market.mjs'
import { productWatches } from './watch-products.mjs'
import { stakingWatches } from './watch-staking.mjs'
import { rolloutWatches } from './watch-rollouts.mjs'

// Source URLs come exclusively from code. Neither form data, pages nor
// checkpoints can supply a destination, even if a local copy was edited.
const rules = new Map()
for (const [id, spec] of Object.entries({ ...marketWatches, ...productWatches, ...stakingWatches, ...rolloutWatches })) {
  const p = records.find(item => item.id === id)
  const sources = [spec, spec.fallback].filter(Boolean)
  const key = createHash('sha256').update(JSON.stringify([id, p.title, p.source, p.target, sources.map(s => s.url)])).digest('hex').slice(0,16)
  rules.set(id, { p, sources, key, historical: p.proofs.some(x => x.stage === p.target && !x.withdrawn) })
}

function ruleFor(p) {
  const rule = rules.get(p.id)
  if (rule && ['source','announced','project','title','target'].every(k => rule.p[k] === p[k])) return rule
}

export const watchesOfficial = p => Boolean(ruleFor(p))

async function read(url, fetchImpl, limit, timeout, accept='*/*') {
  const response = await fetchImpl(url, {
    redirect:'error', credentials:'omit', signal:AbortSignal.timeout(timeout),
    headers:{ Accept:accept, 'User-Agent':'Nalar/1.0 (+https://github.com/Blanksite/nalar)'},
  })
  if (response.status !== 200 || response.redirected || !response.body || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel()
    throw new Error('Source unavailable')
  }
  let size = 0
  const parts = []
  for await (const part of response.body) {
    size += part.byteLength
    if (size > limit) throw new Error('Source too large')
    parts.push(part)
  }
  if (!size) throw new Error('Empty source')
  return Buffer.concat(parts, size)
}

function visibleText(bytes) {
  const html = new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  const entities = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ', rsquo:'’', lsquo:'‘', rarr:'→', ndash:'–', mdash:'—' }
  return html.replace(/<!--[\s\S]*?-->/g,' ')
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
    .replace(/<[^>]*>/g,' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code) => {
      if (code[0] !== '#') return Object.hasOwn(entities,code) ? entities[code] : all
      const n = code[1].toLowerCase()==='x' ? parseInt(code.slice(2),16) : Number(code.slice(1))
      return n <= 0x10ffff ? String.fromCodePoint(n) : ' '
    }).replace(/\s+/g,' ').trim()
}

const validTime = (t, start, end) => typeof t === 'string' && Number.isFinite(Date.parse(t)) &&
  new Date(t).toISOString() === t && t >= start && t <= end

// Emit a fixed schema. No page text, exception messages, links or other
// properties from the previous scan are trusted as report content.
function clean(rule, entry, end) {
  if (entry?.key !== rule.key || !['matched','pending','changed','unavailable'].includes(entry.result)) return
  const { result, key, firstSeen, index } = entry
  if (result === 'pending' && rule.historical) return
  const validMatch = validTime(firstSeen, rule.p.announced, end) && Number.isInteger(index) && rule.sources[index]
  if (result === 'matched' && !validMatch) return
  const matched = validMatch && ['matched','unavailable'].includes(result)
  return { key, result, ...(Number.isInteger(index) && rule.sources[index] ? { index } : {}), ...(matched ? { firstSeen } : {}) }
}

export async function checkOfficial(p, { now=new Date(), fetchImpl=fetch, previous }={}) {
  const rule = ruleFor(p)
  if (!rule) return
  const stamp = now.toISOString()
  const last = clean(rule, previous, stamp)
  let readIndex
  let priorSourceRead = false
  for (const [index, source] of rule.sources.entries()) {
    try {
      const raw = await read(source.url, fetchImpl, source.maxBytes ?? 2*1024*1024, source.binary ? 35000 : 15000)
      const text = source.binary ? '' : visibleText(raw)
      if (!source.binary && (!text || /just a moment\.\.\.|vercel security checkpoint|captcha challenge/i.test(text.slice(0,250)))) continue
      const hit = source.match(text, raw)
      if (hit === true) return { key:rule.key, result:'matched', firstSeen:last?.firstSeen ?? stamp, index }
      if (hit === false) {
        if (last?.index === index || source.authoritative) priorSourceRead = true
        readIndex ??= index
        if (source.authoritative) break
      }
    } catch {
      // An outage is never evidence that the project failed to deliver.
    }
  }
  // A silent secondary feed cannot invalidate a match from a source that is down.
  if (readIndex === undefined || (last?.firstSeen && !priorSourceRead)) return { ...last, key:rule.key, result:'unavailable' }
  return { key:rule.key, index:readIndex, result:rule.historical || last?.firstSeen || last?.result==='changed' ? 'changed' : 'pending' }
}

export function officialView(p, check, end) {
  const rule = ruleFor(p)
  if (!rule || !validTime(check?.at, p.announced, end)) return
  const entry = clean(rule, check, check.at)
  if (!entry) return
  const url = rule.sources[entry.index ?? 0].url
  const confirmed = Boolean(!rule.historical && entry.firstSeen && !p.due)
  return { at:check.at, result:entry.result, firstSeen:entry.firstSeen, url, confirmed }
}

function parseCheckpoint(raw, now) {
  const data = JSON.parse(raw.toString('utf8'))
  const stamp = now.toISOString()
  if (data?.version !== 1 || !validTime(data.scannedAt, '2025-01-01', stamp)) throw new Error('Invalid report')
  const results = new Map()
  for (const [id, rule] of rules) {
    const entry = clean(rule, data.promises?.[id]?.official, data.scannedAt)
    if (entry) results.set(id, { ...entry, at:data.scannedAt })
  }
  if (!results.size) throw new Error('Missing checks')
  return results
}

// The Contents API has a shorter cache lifetime. Use GitHub's raw host if
// the API rate limits this IP or the returned checkpoint is incomplete.
// The same fixed request covers every project. No local record is uploaded.
export async function readPublicChecks({ fetchImpl=fetch, now=new Date() }={}) {
  const api = 'https://api.github.com/repos/Blanksite/nalar/contents/state.json?ref=nalar-reports'
  const raw = 'https://raw.githubusercontent.com/Blanksite/nalar/refs/heads/nalar-reports/state.json'
  const load = async url => parseCheckpoint(await read(url,fetchImpl,512*1024,8000,'application/vnd.github.raw+json'),now)
  try {
    return await load(api)
  } catch {
    return load(raw)
  }
}

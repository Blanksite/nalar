import { github, plain, rss } from './feed-utils.mjs'

const sanctumPrefix = 'https://sanctum.so/blog/'
const driftPrefix = 'https://www.drift.trade/updates/'

function required(rows) {
  if (!rows.length) throw new Error('Missing public announcements')
  return rows
}

// Both indexes publish their article metadata in Next.js JSON chunks. Parse
// the serialized data only. Never evaluate JavaScript or follow embedded URLs.
function indexData(raw, field) {
  const chunks = []
  for (const [,script] of raw.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    const json = script.trim().match(/^self\.__next_f\.push\((\[1,[\s\S]*\])\);?$/)
    if (json) chunks.push(JSON.parse(json[1])[1])
  }
  const data = Buffer.from(chunks.join(''))
  const bodies = new Map()
  let records = [], pos = 0
  while (pos < data.length) {
    // Text records use a hexadecimal UTF-8 byte count and can span lines.
    const header = data.toString('utf8',pos,pos+24).match(/^([a-f0-9]+):T([a-f0-9]+),/)
    if (header) {
      pos += header[0].length
      const end = pos + parseInt(header[2],16)
      if (end > data.length) throw new Error('Incomplete article text')
      bodies.set('$'+header[1], data.toString('utf8',pos,end))
      pos = end
      continue
    }
    const newline = data.indexOf('\n',pos)
    const row = data.toString('utf8',pos,newline < 0 ? data.length : newline)
    pos = newline < 0 ? data.length : newline+1
    if (row.includes('"'+field+'":[')) {
      JSON.parse(row.slice(row.indexOf(':')+1), (key,value)=>{
        if (key === field && Array.isArray(value)) records = value
        return value
      })
    }
  }
  return { records:required(records), bodies }
}

const slug = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(value)
const day = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) ? value : ''
function sanctum(raw) {
  const { records } = indexData(raw,'posts')
  return required(records.filter(p=>slug(p?._meta?.path) && p.title && !p.isDraft)
    .map(p=>({ url:sanctumPrefix+p._meta.path, date:day(p.date),
      text:plain([p.title,p.description].filter(Boolean).join('. ')) })))
}

function marinade(raw) {
  const { records, bodies } = indexData(raw,'articles')
  return required(records.filter(p=>slug(p?.slug) && p.title && p.isDraft===false && p.isGlossary!==true).map(p=>{
    const body = bodies.get(p.body) ?? (/^\$[a-f\d]+$/.test(p.body) ? '' : p.body)
    const source = body || p.excerpt || ''
    const text = plain(source.replace(/^ *\|.*$/gm,' ').replace(/\[([^\]\n]+)\]\([^\n)]*\)/g,'$1')
      .replace(/\*+|\x60|^#+ /gm,''))
    return { url:'https://marinade.finance/learn/'+p.slug+'/', date:day(p.createdAt), text:plain(p.title)+'. '+text }
  }))
}

function drift(raw) {
  const rows = []
  const cards = /<div\b[^>]*class="learn-date[^"]*"[^>]*>([^<]+)<\/div>\s*<a\b[^>]*href="\/updates\/([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/gi
  for (const [,label,path,heading] of raw.matchAll(cards)) {
    const stamp = plain(label)
    const time = /^[A-Za-z]+ \d{1,2}, \d{4}$/.test(stamp) ? Date.parse(stamp+' UTC') : NaN
    const text = plain(heading)
    if (text) rows.push({ url:driftPrefix+path, text, date:Number.isFinite(time) ? new Date(time).toISOString().slice(0,10) : '' })
  }
  return required(rows)
}

function articleText(html) {
  const text = plain(html ?? '')
  if (!text) throw new Error('Missing article content')
  return text
}

// Webflow articles can contain nested figures and tables. Stop at the end
// of the rich text container, before unrelated recommended stories.
function driftArticle(raw) {
  const start = /<div\b[^>]*class="[^"]*\barticle-rich-text\b[^"]*"[^>]*>/i.exec(raw)
  if (start) {
    const body = raw.slice(start.index+start[0].length)
    let depth = 1
    for (const tag of body.matchAll(/<\/?div\b[^>]*>/gi)) {
      depth += tag[0][1] === '/' ? -1 : 1
      if (!depth) return articleText(body.slice(0,tag.index))
    }
  }
  throw new Error('Incomplete Drift article')
}

export const stakingFeeds = {
  'jito-liquid-staking': {
    url:'https://api.github.com/repos/jito-foundation/stakenet/releases?per_page=10',
    hosts:['github.com'], parse:github,
  },
  'sanctum-reserve': {
    url:'https://sanctum.so/blog', parse:sanctum, articlePrefix:sanctumPrefix,
    article:raw=>articleText(raw.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]),
  },
  'marinade-liquid-staking': {
    url:'https://marinade.finance/learn/', parse:marinade, maxBytes:5*1024*1024,
  },
  'drift-staked-sol': {
    url:'https://www.drift.trade/updates', parse:drift, articlePrefix:driftPrefix, article:driftArticle,
  },
  save: {
    url:'https://blog.save.finance/feed',
    parse:raw=>rss(raw).map(post=>({ ...post, url:post.url.split('?source=rss')[0] })),
  },
  'marginfi-lending': {
    url:'https://api.github.com/repos/0dotxyz/marginfi-v2/releases?per_page=10',
    hosts:['github.com'], parse:github,
  },
}

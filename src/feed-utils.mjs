import { plain } from './public-read.mjs'
export { plain }

// A heading, commitment and footer link often occupy separate lines.
export const lines = html => html.split(/<br\s*\/?>|\r?\n/gi).map(plain).filter(Boolean).join('\n')

// Keep day precision and use an empty date if a source offers no publication time.
function day(value) {
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0,10) : ''
}

function content(value) {
  const decoded = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
  return plain(plain(decoded.replace(/<\/(?:p|li|h[1-6])>/gi,'. '))).replace(/([.?!])(?:\s*\.)+/g,'$1')
}

export function rss(raw) {
  if (!/<(?:rss|feed)\b/i.test(raw) || !/<\/(?:rss|feed)>/i.test(raw)) throw new Error('Invalid feed')
  const rows = []
  for (const [,body] of raw.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi)) {
    const field = name => body.match(new RegExp('<'+name+'\\b[^>]*>([\\s\\S]*?)</'+name+'>','i'))?.[1] ?? ''
    const href = body.match(/<link\b(?![^>]*rel=["'](?:self|enclosure)["'])[^>]*\bhref=["']([^"']+)["']/i)?.[1]
    const url = content(href || field('link') || field('guid'))
    const title = content(field('title'))
    const article = content(field('content:encoded') || field('content') || field('description') || field('summary'))
    const date = day(content(field('pubDate') || field('published') || field('dc:date') || field('updated')))
    if (url && (title || article)) rows.push({url, text:[title,article].filter(Boolean).join('. '),date})
  }
  if (!rows.length) throw new Error('Missing feed posts')
  return rows
}

export function github(raw) {
  const data = JSON.parse(raw)
  if (!Array.isArray(data)) throw new Error('Invalid release feed')
  return data.filter(item=>item?.draft===false && item.published_at && item.html_url)
    .map(item=>({url:item.html_url,date:day(item.published_at),
      text:[item.name,lines(String(item.body ?? '').replace(/```[\s\S]*?```/g,' '))].filter(Boolean).join('. ')}))
}

export function telegram(raw) {
  const rows = []
  for (const post of raw.split(/\bdata-post="/).slice(1)) {
    const key = post.match(/^([a-zA-Z0-9_]+\/\d+)"/)?.[1]
    const body = post.match(/<div\b[^>]*class="tgme_widget_message_text\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1]
    const date = day(post.match(/<time\b[^>]*datetime="([^"]+)"/i)?.[1])
    if (key && body && date) rows.push({url:'https://t.me/'+key,text:lines(body),date})
  }
  if (!rows.length) throw new Error('Missing channel posts')
  return rows.reverse()
}

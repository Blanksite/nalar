import { plain, rss } from './feed-utils.mjs'

const apple = 'https://apps.apple.com/us/app/dex-screener/id1631840457'
const sns = 'https://www.sns.id/blog'
const dateLabel = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}, \d{4}\b/

function published(text) {
  const label = text.match(dateLabel)?.[0]
  return label ? new Date(label + ' UTC').toISOString().slice(0, 10) : ''
}

function posts(rows) {
  if (!rows.length) throw new Error('Missing announcement posts')
  return rows
}

// Do not include page chrome, related posts or embedded scripts in the text
// used for intent detection. Keep sentence breaks between titles and paragraphs.
function body(html) {
  if (!html || !/<p\b/i.test(html)) throw new Error('Missing article body')
  const text = plain(html.replace(/<\/(?:p|li|h[1-6])>/gi, '. ')).replace(/([.?!])(?:\s*\.)+/g, '$1')
  if (!text) throw new Error('Empty article body')
  return text
}

function article(raw) {
  return body(raw.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1])
}

function streamflowArticle(raw) {
  // Framer also uses lowercase "content" for the site navigation.
  const section = raw.match(/<div\b[^>]*data-framer-name="Content"[^>]*>([\s\S]*?)<div\b[^>]*data-framer-name="Next"/)
  return body(section?.[1])
}

// The three indexes link their headline and publication date in a single card.
function blog(url, read = article) {
  const articlePrefix = url + '/'
  return {
    url, articlePrefix, article: read,
    parse(raw) {
      const rows = new Map()
      for (const [, href, card] of raw.matchAll(/<a\b[^>]*\shref=["'](\.?\/(?:learn\/)?blog\/[a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
        const link = new URL(href, url).href
        const text = plain(card.match(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i)?.[1] ?? '')
        if (text && link.startsWith(articlePrefix)) rows.set(link, { url: link, text, date: published(plain(card)) })
      }
      return posts([...rows.values()])
    },
  }
}

// SNS serves the article cards as public Next.js data. Read only JSON records
// from the response, never execute the scripts or request their linked assets.
function snsIndex(raw) {
  const rows = []
  function visit(node, card) {
    if (!Array.isArray(node)) return
    if (node[0] !== '$') {
      for (const child of node) visit(child, card)
      return
    }
    const [, tag, , props] = node
    if (!props) return
    const children = props.children
    if (tag === 'article') {
      const item = { url: '', text: '', date: '' }
      visit(children, item)
      if (item.url && item.text) rows.push(item)
      return
    }
    if (card) {
      if (typeof props.href === 'string' && /^\/blog\/[a-z0-9-]+$/i.test(props.href)) card.url = new URL(props.href, sns).href
      if ((tag === 'h2' || tag === 'p') && typeof children === 'string') card.text = [card.text, plain(children)].filter(Boolean).join('. ')
      if (Array.isArray(children) && typeof children[0] === 'string') card.date ||= published(children[0])
    }
    visit(children, card)
  }
  const chunks = []
  for (const [, data] of raw.matchAll(/self\.__next_f\.push\((\[1,.*?\])\)<\/script>/g)) {
    const [, content] = JSON.parse(data)
    if (typeof content === 'string') chunks.push(content)
  }
  for (const line of chunks.join('').split('\n')) {
    if (/^[\da-f]+:\[/i.test(line) && line.includes('"article"')) visit(JSON.parse(line.slice(line.indexOf(':') + 1)))
  }
  return posts(rows)
}

function dexHistory(raw) {
  if (!/\bDeveloper DEX Screener, Inc\./i.test(plain(raw))) throw new Error('Unexpected iOS publisher')
  const history = raw.match(/>\s*Version History\s*<\/h[1-6]>[\s\S]*?<ul\b[^>]*>([\s\S]*?)<\/ul>/i)?.[1] ?? ''
  const rows = []
  for (const [, item] of history.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
    const metadata = item.match(/<span\b[^>]*>\s*(\d+(?:\.\d+)+)\s*<\/span>\s*<time\b[^>]*\sdatetime=["'](\d{4}-\d\d-\d\d)["']/i)
    const notes = plain(item.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? '').replace(/\s+([.,!?])/g, '$1')
    if (metadata && notes) rows.push({ url: apple, text: 'DEX Screener iOS ' + metadata[1] + '. ' + notes, date: metadata[2] })
  }
  return posts(rows)
}

export const productFeeds = {
  streamflow: blog('https://streamflow.finance/blog', streamflowArticle),
  'phantom-wallet': blog('https://phantom.com/learn/blog'),
  debridge: { url: 'https://debridge.com/learn/blog/rss/', parse: rss },
  'dex-screener': { url: apple, parse: dexHistory },
  'ondo-yield-assets': blog('https://ondo.finance/blog'),
  'solana-name-service': {
    url: sns, articlePrefix: sns + '/', parse: snsIndex,
    article(raw) {
      return body(raw.match(/<main\b[^>]*>([\s\S]*?)(?:<div\b[^>]*id="newsletter-block"|<footer\b|<\/main>)/i)?.[1])
    },
  },
}

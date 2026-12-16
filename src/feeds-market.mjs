import { lines, plain, rss, telegram } from './feed-utils.mjs'

const roadmap = 'https://agenc.ag/docs/roadmap'

function agenc(raw) {
  const article = raw.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]
  if (!article || !/<h1\b[^>]*>\s*Roadmap\s*<\/h1>/i.test(article)) throw new Error('Invalid AgenC roadmap')
  const rows = []
  for (const section of article.split(/<h2\b/i).slice(1)) {
    const heading = section.match(/^[^>]*\bid="([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/h2>/i)
    if (!heading) continue
    const status = plain(heading[2]).match(/^(building|upcoming|planned|in progress)\b/i)?.[1]
    if (!status) continue
    // The introduction may describe shipped prerequisites. Each listed item
    // inherits the in-progress status of its section, without a launch date.
    for (const [,body] of section.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
      const item = plain(body).replace(/\s+:/g, ':')
      if (item) rows.push({ url:roadmap + '#' + heading[1], text:status + ': ' + item, date:'' })
    }
  }
  if (!rows.length && !/<h2\b[^>]*id="live-today"/i.test(article)) throw new Error('Missing roadmap sections')
  return rows
}

// Telegram sometimes carries only a link. Include the locally embedded excerpt
// solely for the project's own X account. No linked content is fetched.
function announcements(channel, account) {
  return raw => {
    const entries = telegram(raw).filter(row => row.url.toLowerCase().startsWith('https://t.me/' + channel + '/'))
    if (!entries.length) throw new Error('Unexpected Telegram channel')
    const previews = new Map()
    for (const post of raw.split(/\bdata-post="/).slice(1)) {
      const key = post.match(/^([a-zA-Z0-9_]+\/\d+)"/)?.[1]
      const link = post.match(/<a\b[^>]*class="tgme_widget_message_link_preview"[^>]*href="https:\/\/(?:x|twitter)\.com\/([a-z0-9_]+)\/status\/\d+(?:\?[^"]*)?"[^>]*>([\s\S]*?)<\/a>/i)
      if (!key || link?.[1].toLowerCase() !== account) continue
      const excerpt = link[2].match(/<div class="link_preview_description"[^>]*>([\s\S]*?)<\/div>/i)?.[1]
      if (excerpt) previews.set('https://t.me/' + key, lines(excerpt))
    }
    for (const entry of entries) {
      const preview = previews.get(entry.url)
      if (preview && !entry.text.includes(preview)) entry.text += '. ' + preview
    }
    return entries
  }
}

const jupiter = announcements('jup_dev', 'jupiterexchange')

function pump(raw) {
  // The README prepends notices and keeps old migrations indefinitely. Use
  // only the newest notices. Dates in the headings are often cutoffs, and
  // lack a year, so they cannot be treated as publication dates.
  if (!/^# pump-public-docs\s*$/m.test(raw)) throw new Error('Invalid pump.fun bulletin')
  const sections = raw.replace(/^`{3}[\s\S]*?^`{3}.*$/gm,'').split(/^# /m).slice(2,5)
  const rows = []
  for (const section of sections) {
    const [title, ...body] = section.split(/\r?\n/)
    const text = lines(body.join('\n').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\*\*|`/g,''))
    if (!title.trim() || !text) continue
    const anchor = title.trim().toLowerCase().replace(/[^a-z0-9 _-]/g,'').replace(/ /g,'-')
    rows.push({ url:'https://github.com/pump-fun/pump-public-docs#' + anchor, text:plain(title) + '. ' + text, date:'' })
  }
  if (!rows.length) throw new Error('Missing pump.fun announcements')
  return rows
}

export const marketFeeds = {
  agenc: { url:roadmap, parse:agenc },
  hylo: { url:'https://t.me/s/hylo_announcements', parse:announcements('hylo_announcements', 'hylo_so') },
  orca: { url:'https://blog.orca.so/rss/', parse:rss },
  raydium: { url:'https://t.me/s/raydium', parse:announcements('raydium', 'raydium') },
  'meteora-damm-v2': { url:'https://docs.meteora.ag/developer-guides/damm-v2/changelog/rss.xml', parse:rss },
  'jupiter-perpetual-exchange': {
    url:'https://t.me/s/jup_dev?q=perps',
    parse:raw => jupiter(raw).filter(row => /\b(?:perps?|perpetuals?)\b/i.test(row.text)),
  },
  pumpfun: {
    url:'https://raw.githubusercontent.com/pump-fun/pump-public-docs/main/README.md',
    hosts:['github.com'], parse:pump,
  },
}

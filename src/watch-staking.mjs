import crypto from 'node:crypto'

// The July 10 withdrawal is on page 11. A revised PDF requires a fresh review.
const sanctumDigest = '4a0f167b22c2c698f80b00e3a556cc63c20efb82cd41e9b61145faebaab8e6c3'

function deployments(_, raw) {
  const readme = raw.toString('utf8')
  if (!/^# Deployments\s*$/m.test(readme)) throw new Error('Deployment log unavailable.')
  const entry = readme.split(/^## /m).find(section => section.startsWith('2026-07-16 (v2.1.0):'))
  return Boolean(entry && /fix delinquent stakes/i.test(entry) && /commit:\s*\[\x600f031c4\x60\]/.test(entry) &&
    /tx:\s*\[([1-9A-HJ-NP-Za-km-z]{80,90})\]\(https:\/\/solscan\.io\/tx\/\1\)/.test(entry) && /\[Neodyme\]/.test(entry))
}

// Both a retired token and its successor have the symbol saveSOL. The retired
// reserve has a zero deposit limit. Only accept the current mint in Save pools.
const saveMint = 'SAVEDpx3nFNdzG3ymJfShYnrBuYy7LtQEABZQ3qtTFt'
function confirmsPair(text) {
  // Require a complete affirmative sentence, excluding plans and questions.
  const statement = /^(?:saveSOL is (?:now )?(?:accepted|enabled|supported|available) as collateral for SUSD|(?:you|users|borrowers) can (?:now )?use saveSOL as collateral (?:for SUSD|to (?:borrow|mint) SUSD)|(?:you|users|borrowers) can (?:now )?(?:borrow|mint) SUSD (?:against saveSOL|using saveSOL as collateral)|Save (?:now )?accepts saveSOL as collateral for SUSD)$/i
  return text.replace(/\s+/g,' ').split(/[.!]\s+|[.!]$/).some(sentence => statement.test(sentence.trim()))
}

function checkMarkets(_, raw) {
  const invalid = () => { throw new Error('Save market data unavailable.') }
  let pools
  try { pools = JSON.parse(raw.toString('utf8')) } catch { invalid() }
  if (!Array.isArray(pools)) invalid()
  let main = false, confirmed = false
  for (const pool of pools) {
    if (typeof pool?.hidden !== 'boolean' || typeof pool.isPermissionless !== 'boolean') invalid()
    if (pool.hidden || pool.isPermissionless) continue
    if (typeof pool.description !== 'string' || !Array.isArray(pool.reserves)) invalid()
    const tokens = pool.reserves.map(r=>r?.liquidityToken)
    if (tokens.some(t=>typeof t?.symbol !== 'string' || typeof t.mint !== 'string' || !t.mint)) invalid()
    if (pool.isPrimary === true && pool.name === 'main' && tokens.length) main = true
    if (tokens.some(t=>t.symbol === 'saveSOL' && t.mint === saveMint) &&
        tokens.some(t=>t.symbol === 'SUSD' && t.mint !== saveMint) && confirmsPair(pool.description)) confirmed = true
  }
  if (!main) invalid()
  return confirmed
}

function checkFeed(_, raw) {
  const feed = raw.toString('utf8')
  const items = feed.split('<item>').slice(1)
  if (!feed.includes('https://blog.save.finance/feed') || !items.length || !/<\/rss>\s*$/.test(feed)) {
    throw new Error('Save announcement feed unavailable.')
  }
  return items.some(item=>{
    const link = item.match(/<link>([^<]+)<\/link>/)?.[1]
    const date = Date.parse(item.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1])
    const body = item.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/)?.[1]
    if (!link || !Number.isFinite(date) || !body || !item.includes('</item>')) {
      throw new Error('Save announcement is unreadable.')
    }
    if (!link.startsWith('https://blog.save.finance/') || date <= Date.parse('2024-07-24T23:59:59Z')) return false
    return body.replace(/<(script|style|blockquote)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
      .split(/<\/(?:p|li|h[1-6])>/i).some(block=>confirmsPair(block.replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ')))
  })
}

export const stakingWatches = {
  'watch-sanctum-reserve': {
    url: 'https://files.sanctum.so/2026q3.pdf',
    binary: true,
    maxBytes: 16*1024*1024,
    match(_,raw) {
      if (raw.toString('ascii',0,5) !== '%PDF-') throw new Error('Sanctum report unavailable.')
      return crypto.hash('sha256',raw) === sanctumDigest
    },
  },
  'watch-marinade-liquid-staking': {
    url: 'https://raw.githubusercontent.com/marinade-finance/liquid-staking-program/main/README.md',
    match: deployments,
    fallback: {
      url: 'https://marinade.finance/learn/marinade-q3-2026-quarterly-report/',
      match(text) {
        return /Marinade Q3 2026 quarterly report/i.test(text) &&
          /\bJul 16 mSOL contract upgrade live Neodyme-audited upgrade of the liquid staking program, including improved handling of delinquent stake\b/i.test(text)
      },
    },
  },
  'watch-drift-staked-sol': {
    url: 'https://www.drift.trade/updates/drift-in-2024-a-year-in-review',
    match(text) {
      return /Drift in 2024: A Year In Review December 31, 2024/i.test(text) &&
        /\bLiquid staking tokens like dSOL and BNSOL became available as collateral on Drift\./i.test(text)
    },
  },
  'watch-save': {
    url: 'https://api.solend.fi/v1/markets/configs?scope=all&deployment=production',
    match: checkMarkets,
    fallback: { url: 'https://blog.save.finance/feed', match: checkFeed },
  },
}

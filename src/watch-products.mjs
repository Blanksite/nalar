// These checks look for published records of specific releases. A match does
// not establish current availability, adoption or a completed transaction.
function dexRelease(text, raw) {
  if (!/\bDeveloper DEX Screener, Inc\./i.test(text) || !/\biPhone\b/i.test(text) ||
      !/\bVersion History\b/i.test(text) || !Buffer.isBuffer(raw)) return false
  // The rendered date can omit the year. Pair the exact version with its own
  // machine-readable date in Apple's history, even after newer builds appear.
  const html = raw.toString('utf8')
  const start = html.search(/>\s*Version History\s*<\/h[1-6]>/i)
  if (start < 0) return false
  const end = html.indexOf('</ul>', start)
  if (end < 0) return false
  return /<span\b[^>]*>\s*2\.10\.2\s*<\/span>\s*<time\b[^>]*\sdatetime=["']2026-12-03["']/i.test(html.slice(start, end))
}

function usdyIntegration(text) {
  // The launch article spells out USDY. The monthly recap uses its ticker.
  return /\bAlchemy Pay(?:, [^,.]{1,90},)? integrated (?:Ondo Finance['’]s US Dollar Yield \(USDY\) token|USDY) on Solana into (?:Alchemy Pay['’]s|its) (?:extensive )?fiat on-ramp\b/i.test(text)
}

export const productWatches = {
  'watch-streamflow': {
    url: 'https://streamflow.finance/blog/nft-locks',
    match(text) {
      return /\bJul(?:y)? 20, 2026\b/i.test(text) && /\bStreamflow\b/i.test(text) &&
        /\bNFT Locks let (?:any |a )?Solana NFT be locked on-chain\b/i.test(text) &&
        /\bset an unlock date\b/i.test(text)
    },
    fallback: {
      url: 'https://docs.streamflow.finance/en/articles/15971011-nfts-lock',
      match(text) {
        return /\bAug(?:ust)? 31, 2026\b/i.test(text) && /\bStreamflow\b/i.test(text) &&
          /\bNFT Lock lets you lock a Metaplex-native NFT until a chosen unlock date\b/i.test(text)
      },
    },
  },
  'watch-dex-screener': {
    url: 'https://apps.apple.com/us/app/dex-screener/id1631840457',
    match: dexRelease,
    fallback: {
      url: 'https://apps.apple.com/ca/app/dex-screener/id1631840457',
      match: dexRelease,
    },
  },
  'watch-ondo-yield-assets': {
    url: 'https://ondo.finance/blog/alchemy-pay-adds-support-for-usdy',
    match(text) {
      return /\bJul(?:y)? 22, 2025\b/i.test(text) && usdyIntegration(text)
    },
    fallback: {
      url: 'https://ondo.finance/blog/ondo-monthly-spotlight-july-2025',
      match(text) {
        return /\bAug(?:ust)? 1, 2025\b/i.test(text) && /\bOndo Monthly Spotlight: July 2025\b/i.test(text) &&
          usdyIntegration(text)
      },
    },
  },
}

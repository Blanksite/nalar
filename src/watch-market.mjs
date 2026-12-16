// Match the dated event, including the action and product, on each fixed page.
// Hylo's publication dates are in the HTML metadata rather than the post body.
function reopened(text) {
  return /\bxZEC market has been (?:successfully )?unpaused\.\s*Minting and redemptions are now operational for this market\b/i.test(text)
}

export const marketWatches = {
  'watch-agenc': {
    url: 'https://agenc.ag/docs',
    match(text) {
      return /\bruns the 106-instruction revision 9 surface,\s*live on mainnet\s*\(\s*surface_revision\s*=\s*9\s*,\s*deployed 2026-11-21\s*\)/i.test(text)
    },
    fallback: {
      url: 'https://agenc.ag/docs/roadmap',
      match(text) {
        return /\bmainnet runs the 106-instruction surface_revision\s*=\s*9 surface\s*\(\s*deployed 2026-11-21\s*\)/i.test(text)
      },
    },
  },
  'watch-hylo': {
    url: 'https://x.com/hylo_so/status/2132973385911062693',
    match(text, raw) {
      return /\bHylo on X\b/i.test(text) && reopened(text) &&
        /<meta\s+property=["']article:published_time["']\s+content=["']2026-12-15T/i.test(raw.toString('utf8'))
    },
    fallback: {
      url: 'https://t.me/hylo_announcements/175?embed=1',
      match(text, raw) {
        return text.includes('https://x.com/hylo_so/status/2132973385911062693') && reopened(text) &&
          /<time\b[^>]*\bdatetime=["']2026-12-15T/i.test(raw.toString('utf8'))
      },
    },
  },
  'watch-orca': {
    url: 'https://blog.orca.so/orca-expands-real-world-asset-infrastructure-on-solana-streamex-inaugural-issuer/',
    match(text) {
      return /\b27 May 2026\b.{0,400}\btoday announced the launch of permissioned pools\b/i.test(text) &&
        /\bOrca['’]s permissioned pool infrastructure is now available to regulated asset issuers\b.{0,120}\bon Solana\b/i.test(text)
    },
  },
  'watch-raydium': {
    url: 'https://docs.raydium.io/products/stable/instructions',
    match(text) {
      return /\binstructions removed in the 2026-06-22 upgrade\b.{0,150}\bStable AMM is an independent program\b/i.test(text) &&
        /\bSmaller account layouts\.\s*SwapBaseIn\s*\/\s*SwapBaseOut\s*\(\s*18\s*→\s*9\s*\).{0,140}\bOld layouts still parse\b/i.test(text)
    },
  },
}

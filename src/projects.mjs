export const demoProjects = Object.freeze({
  agenc: 'AgenC',
  hylo: 'Hylo',
  orca: 'Orca',
  raydium: 'Raydium',
})

// Each fee source must return this exact name and a Solana breakdown.
// Track individual products without also counting their parent protocol.
export const projects = Object.freeze({
  ...demoProjects,
  'meteora-damm-v2': 'Meteora DAMM V2',
  'jupiter-perpetual-exchange': 'Jupiter Perpetual Exchange',
  pumpfun: 'pump.fun',
  'jito-liquid-staking': 'Jito Liquid Staking',
  'sanctum-reserve': 'Sanctum Reserve',
  'marinade-liquid-staking': 'Marinade Liquid Staking',
  'drift-staked-sol': 'Drift Staked SOL',
  save: 'Save',
  'marginfi-lending': 'marginfi Lending',
  streamflow: 'Streamflow',
  'phantom-wallet': 'Phantom Wallet',
  debridge: 'deBridge',
  'dex-screener': 'DEX Screener',
  'ondo-yield-assets': 'Ondo Yield Assets',
  'solana-name-service': 'Solana Name Service',
})

export const settlementLimit = 500

export function projectUrl(id) {
  if (typeof id !== 'string' || !Object.hasOwn(projects, id)) throw new Error('Unsupported project.')
  if (id === 'agenc') return 'https://api.agenc.ag/api/settlements?limit=' + settlementLimit
  const slug = id === 'pumpfun' ? 'pump.fun' : id
  return 'https://api.llama.fi/summary/fees/' + slug + '?dataType=dailyFees'
}

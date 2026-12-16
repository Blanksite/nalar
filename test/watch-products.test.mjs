import assert from 'node:assert/strict'
import test from 'node:test'
import { productWatches } from '../src/watch-products.mjs'

const stream = productWatches['watch-streamflow']
const dex = productWatches['watch-dex-screener']
const ondo = productWatches['watch-ondo-yield-assets']

test('Streamflow needs the dated Solana NFT feature and an unlock date', () => {
  const text = 'Streamflow • Jul 20, 2026. NFT Locks let a Solana NFT be locked on-chain. Set an unlock date.'
  assert.equal(stream.match(text), true)
  for (const miss of [
    text.replace('let a', 'will let a'), text.replace('Solana', 'Ethereum'),
    text.replace('Set an unlock date', 'See the asset'), text.replace('2026', '2025'),
    'Streamflow Jul 20, 2026. Token Locks now let you set an unlock date.',
  ]) assert.equal(stream.match(miss), false)
})

test('the Streamflow help article has a separate date and describes the available Metaplex lock', () => {
  const text = 'Streamflow. August 31, 2026. NFT Lock lets you lock a Metaplex-native NFT until a chosen unlock date.'
  assert.equal(stream.fallback.match(text), true)
  assert.equal(stream.fallback.match(text.replace('lets', 'will let')), false)
  assert.equal(stream.fallback.match(text.replace('Metaplex-native NFT', 'fungible token')), false)
  assert.equal(stream.fallback.match(text.replace('August 31', 'July 20')), false)
})

const app = 'DEX Screener for iPhone. Developer DEX Screener, Inc. Version History'
const item = (version, date) =>
  '<li><span class="build">' + version + '</span> <time datetime="' + date + '">Dec 3</time></li>'
const history = (...items) => Buffer.from('<h1>Version History</h1><ul>' + items.join('') + '</ul>')
const target = item('2.10.2', '2026-12-03')

test('both Apple listings match the historical iOS release even when a newer build leads', () => {
  for (const source of [dex, dex.fallback]) {
    assert.equal(source.match(app, history(item('2.11.0', '2026-12-13'), target)), true)
    assert.equal(source.match(app.replace('DEX Screener, Inc.', 'Other Developer'), history(target)), false)
    assert.equal(source.match(app.replace('iPhone', 'Android'), history(target)), false)
  }
})

test('the matching Apple date must belong to that exact build inside Version History', () => {
  for (const raw of [
    history(item('2.10.20', '2026-12-03')),
    history(item('2.10.2', '2025-12-03'), item('2.10.1', '2026-12-03')),
    history(item('2.10.2-beta', '2026-12-03')),
    Buffer.from('<p>Current version</p>' + target),
    Buffer.concat([history(item('2.10.1', '2026-12-01')), Buffer.from(target)]),
    Buffer.from('<h1>Version History</h1><ul><li>Coming soon 2.10.2</li></ul>'),
    undefined,
  ]) assert.equal(dex.match(app, raw), false)
})

test('Ondo requires the completed Alchemy Pay fiat integration for USDY on Solana', () => {
  const text = 'Jul 22, 2025. Alchemy Pay, a provider, integrated Ondo Finance’s US Dollar Yield (USDY) token on Solana into Alchemy Pay’s fiat on-ramp.'
  assert.equal(ondo.match(text), true)
  assert.equal(ondo.match(text.replaceAll('’', "'")), true)
  for (const miss of [
    text.replace('integrated', 'will integrate'), text.replace('integrated', 'never integrated'),
    text.replace('Solana', 'Ethereum'), text.replace('USDY', 'USDC'),
    text.replace('fiat on-ramp', 'off-ramp'), text.replace('2025', '2026'),
    'Jul 22, 2025. Alchemy Pay and Ondo plan a fiat on-ramp for USDY on Solana.',
  ]) assert.equal(ondo.match(miss), false)
})

test('the dated Ondo monthly recap confirms the same launch in shorter terms', () => {
  const recap = 'Aug 1, 2025. Ondo Monthly Spotlight: July 2025. Alchemy Pay integrated USDY on Solana into its fiat on-ramp.'
  assert.equal(ondo.fallback.match(recap), true)
  assert.equal(ondo.fallback.match(recap.replace('integrated', 'plans to integrate')), false)
  assert.equal(ondo.fallback.match(recap.replace('July', 'June')), false)
  assert.equal(ondo.fallback.match(recap.replace('USDY', 'USDC')), false)
})

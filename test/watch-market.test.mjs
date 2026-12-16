import assert from 'node:assert/strict'
import test from 'node:test'
import { marketWatches } from '../src/watch-market.mjs'

test('AgenC requires the dated revision 9 deployment on mainnet on either source', () => {
  const watch = marketWatches['watch-agenc']
  const docs = 'Runs the 106-instruction revision 9 surface, live on mainnet ( surface_revision = 9 , deployed 2026-11-21).'
  const roadmap = 'Mainnet runs the 106-instruction surface_revision = 9 surface (deployed 2026-11-21).'
  for (const [source, text] of [[watch, docs], [watch.fallback, roadmap]]) {
    assert.equal(source.match(text), true)
    assert.equal(source.match(text.replace('= 9', '= 10')), false)
    assert.equal(source.match(text.replace(/mainnet/i, 'devnet')), false)
    assert.equal(source.match(text.replace('deployed', 'scheduled')), false)
    assert.equal(source.match(text.replace('11-21', '11-22')), false)
  }
})

test('Hylo requires the dated xZEC reopening plus both operations in the visible post', () => {
  const watch = marketWatches['watch-hylo']
  const event = 'The $xZEC market has been successfully unpaused. Minting and redemptions are now operational for this market.'
  const post = 'Hylo on X ' + event
  const meta = '<meta property="article:published_time" content="2026-12-15T22:57:38.000Z"/>'
  const embed = '<time datetime="2026-12-15T22:58:38+00:00">'
  const copy = watch.url + ' ' + event
  for (const [source, text, html] of [[watch, post, meta], [watch.fallback, copy, embed]]) {
    const raw = Buffer.from(html)
    assert.equal(source.match(text, raw), true)
    assert.equal(source.match(text.replace('xZEC', 'xBTC'), raw), false)
    assert.equal(source.match(text.replace('has been', 'will be'), raw), false)
    assert.equal(source.match(text.replace('and redemptions', 'only'), raw), false)
    assert.equal(source.match(text.replace('now operational', 'not operational'), raw), false)
    assert.equal(source.match(text, Buffer.from(html.replace('12-15', '12-13'))), false)
    assert.equal(source.match('Hylo', Buffer.from(html + '<script>' + text + '</script>')), false)
  }
  assert.equal(watch.fallback.match(event, Buffer.from(embed)), false)
})

test('Orca requires a dated launch and actual availability of the permissioned pools', () => {
  const { match } = marketWatches['watch-orca']
  const launch = '27 May 2026. Orca today announced the launch of permissioned pools.'
  const offered = 'Orca’s permissioned pool infrastructure is now available to regulated asset issuers on Solana.'
  const text = launch + ' ' + offered
  assert.equal(match(text), true)
  assert.equal(match(text.replace('27 May', '27 June')), false)
  assert.equal(match(text.replace('is now', 'will be')), false)
  assert.equal(match(text.replace('permissioned pools', 'permissionless pools')), false)
  assert.equal(match(text.replace('Solana', 'Ethereum')), false)
  assert.equal(match(offered), false)
})

test('Raydium requires both swaps and the exact change in the dated Stable AMM upgrade', () => {
  const { match } = marketWatches['watch-raydium']
  const change = 'Instructions removed in the 2026-06-22 upgrade. Stable AMM is an independent program.'
  const text = change + ' Smaller account layouts. SwapBaseIn / SwapBaseOut ( 18 → 9 ). Old layouts still parse.'
  assert.equal(match(text), true)
  assert.equal(match(text.replace('removed', 'proposed')), false)
  assert.equal(match(text.replace('06-22', '06-23')), false)
  assert.equal(match(text.replace('Stable AMM', 'AMM v4')), false)
  assert.equal(match(text.replace('SwapBaseOut', 'Deposit')), false)
  assert.equal(match(text.replace('18 → 9', '9 → 18')), false)
  assert.equal(match('Stable AMM instructions. New 9-account layout.'), false)
})

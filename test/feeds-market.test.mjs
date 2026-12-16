import assert from 'node:assert/strict'
import test from 'node:test'
import { marketFeeds } from '../src/feeds-market.mjs'

test('AgenC separates features in progress and skips shipped prerequisites', () => {
  const source = marketFeeds.agenc
  const rows = source.parse(
    '<article><h1>Roadmap</h1><h2 id="live-today">Live today</h2><ul><li>Old service</li></ul>' +
    '<h2 id="building-widget">Building: new components</h2><p>The SDK is already live.</p>' +
    '<ol><li><strong>Widget</strong>: useful for buyers.</li><li>Tools &amp; shortcuts</li></ol>' +
    '<h2 id="older">Archive</h2><ul><li>Previous plan</li></ul></article>')
  assert.deepEqual(rows, [
    { url:source.url + '#building-widget', text:'Building: Widget: useful for buyers.', date:'' },
    { url:source.url + '#building-widget', text:'Building: Tools & shortcuts', date:'' },
  ])
  assert.throws(() => source.parse('<article><h1>Login</h1></article>'))
})

function post(channel, id, text, account) {
  return '<div data-post="' + channel + '/' + id + '">' +
    '<div class="tgme_widget_message_text js-message_text">' + text + '</div>' +
    '<a class="tgme_widget_message_link_preview" href="https://x.com/' + account + '/status/55">' +
    '<div class="link_preview_description">We plan to roll out alerts.</div></a>' +
    '<time datetime="2026-12-10T13:00:00Z"></time></div>'
}

test('Telegram uses the correct channel and only that project’s own X preview', () => {
  const channel = 'hylo_announcements'
  const link = 'https://x.com/hylo_so/status/55'
  const rows = marketFeeds.hylo.parse(post(channel, 1, link, 'hylo_so') +
    post(channel, 2, 'Other article', 'hylo_so_other') + post('not_hylo', 3, 'Fake', 'hylo_so'))
  assert.deepEqual(rows, [
    { url:'https://t.me/hylo_announcements/2', text:'Other article', date:'2026-12-10' },
    { url:'https://t.me/hylo_announcements/1', text:link + '. We plan to roll out alerts.', date:'2026-12-10' },
  ])
  assert.throws(() => marketFeeds.raydium.parse(post(channel, 1, link, 'hylo_so')))
  assert.match(marketFeeds.raydium.parse(post('raydium', 2, 'Update', 'Raydium'))[0].text, /alerts/)
})

test('Jupiter dev announcements stay specific to Perps', () => {
  const rows = marketFeeds['jupiter-perpetual-exchange'].parse(
    post('jup_dev', 1, 'Jupiter Perps update', 'JupiterExchange') +
    post('jup_dev', 2, 'Swap API only', 'JupiterExchange'))
  assert.deepEqual(rows.map(row => row.url), ['https://t.me/jup_dev/1'])
})

test('pump.fun retains future language and leaves month-only headings undated', () => {
  const rows = marketFeeds.pumpfun.parse('# pump-public-docs\n\n# We will add tools (May 1)\n\n' +
    'A **new** [option](https://example.org) is coming.\n' +
    '# Old update\n\nOlder feature.\n# Update three\n\nNotice.\n# Archived\n\nExpired.')
  assert.equal(rows.length, 3)
  assert.deepEqual(rows[0], {
    url:'https://github.com/pump-fun/pump-public-docs#we-will-add-tools-may-1',
    text:'We will add tools (May 1). A new option is coming.', date:'',
  })
  assert.throws(() => marketFeeds.pumpfun.parse('# pump-public-docs\n'))
})

test('all seven market feeds reject generic HTML and empty responses', () => {
  assert.equal(Object.keys(marketFeeds).length, 7)
  for (const feed of Object.values(marketFeeds)) {
    assert.throws(() => feed.parse(''))
    assert.throws(() => feed.parse('<html><h1>Temporarily unavailable</h1></html>'))
  }
})

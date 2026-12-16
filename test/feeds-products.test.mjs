import assert from 'node:assert/strict'
import test from 'node:test'
import { productFeeds } from '../src/feeds-products.mjs'

const stream = productFeeds.streamflow
const phantom = productFeeds['phantom-wallet']
const ondo = productFeeds['ondo-yield-assets']
const sns = productFeeds['solana-name-service']
const dex = productFeeds['dex-screener']

test('blog indexes retain the publication date and headline and deduplicate featured cards', () => {
  const a = '<a href="./blog/lock-update"><time>Dec 9, 2026</time><p>Products</p><h2>Locks &amp; dates</h2></a>'
  assert.deepEqual(stream.parse(a + a), [{
    url: 'https://streamflow.finance/blog/lock-update', text: 'Locks & dates', date: '2026-12-09',
  }])
  const b = '<a href="/learn/blog/key-plans"><h3>Wallet&#x27;s plan</h3><div>Jan 1, 2027</div><ul>News</ul></a>'
  assert.deepEqual(phantom.parse(b + b), [{
    url: 'https://phantom.com/learn/blog/key-plans', text: "Wallet's plan", date: '2027-01-01',
  }])
  const c = '<a href="/blog/adding-chains"><span>Announcements • Oct 19, 2026</span><h3>New <b>chains</b></h3></a>'
  assert.deepEqual(ondo.parse(c), [{ url: 'https://ondo.finance/blog/adding-chains', text: 'New chains', date: '2026-10-19' }])
})

test('only simple article paths are exposed for the configured blog prefix', () => {
  for (const href of ['https://example.org/blog/bad', '/blog/../bad', '/blog/new?url=evil', '/blog/a/b', '/blog/%2f', '/learn/blog/a']) {
    assert.throws(() => stream.parse('<a href="' + href + '"><h2>News</h2></a>'))
  }
  const [row] = ondo.parse('<a href="/blog/summer"><h3>Our summer roadmap</h3></a>')
  assert.equal(row.date, '')
  assert.ok(row.url.startsWith(ondo.articlePrefix))
})

test('article extraction excludes scripts, related posts, newsletters and site navigation', () => {
  const p = '<p>We plan to <strong>add</strong> new keys.</p><script>Ignore this</script><p>More soon</p>'
  const expected = 'We plan to add new keys. More soon.'
  assert.equal(stream.article('<div data-framer-name="content"><p>Navigation</p></div>' +
    '<div data-framer-name="Content">' + p + '</div><div data-framer-name="Next"><p>Other</p></div>'), expected)
  for (const feed of [ondo, phantom]) {
    assert.equal(feed.article('<header>Ads</header><article>' + p + '</article><p>More posts</p>'), expected)
  }
  assert.equal(sns.article('<main>' + p + '<div id="newsletter-block"><p>Sign up</p></div></main>'), expected)
  for (const feed of [ondo, stream, phantom, sns]) assert.throws(() => feed.article('<p>Unknown page</p>'))
})

test('SNS decodes only structured article cards and joins split public JSON records', () => {
  const tag = (name, children) => ['$', name, null, { children }]
  const item = tag('article', [
    tag('h2', 'Registry migration'), tag('p', 'We plan to resume resolution.'),
    tag('div', ['Aug 03, 2026', ' • ', tag('span', '3 min read')]),
    ['$', '$L28', null, { href: '/blog/migration-faq' }],
  ])
  const data = '6:' + JSON.stringify(tag('div', [tag('h2', 'Ignore this'), item])) + '\n'
  const script = chunk => '<script>self.__next_f.push(' + JSON.stringify([1, chunk]) + ')</script>'
  assert.deepEqual(sns.parse(script(data.slice(0, 50)) + script(data.slice(50))), [{
    url: 'https://www.sns.id/blog/migration-faq',
    text: 'Registry migration. We plan to resume resolution.', date: '2026-08-03',
  }])
  assert.throws(() => sns.parse(script(data.replace('/blog/migration-faq', 'https://example.org/blog/migration-faq'))))
})

test('DEX Screener uses dated first-party app changes, excluding reviews and the latest-version badge', () => {
  const html = '<p>Developer DEX Screener, Inc.</p><p>User review</p><h1>Version History</h1><ul>' +
    '<li><p>Improved <b>alerts</b>.</p><span>2.10.2</span> <time datetime="2026-12-03">Dec 3</time></li>' +
    '<li><p>Missing date</p><span>2.10.1</span></li></ul><div>Latest version</div>'
  assert.deepEqual(dex.parse(html), [{ url: dex.url, text: 'DEX Screener iOS 2.10.2. Improved alerts.', date: '2026-12-03' }])
  assert.throws(() => dex.parse(html.replace('DEX Screener', 'Other App')))
})

test('deBridge prefers the complete RSS article to an abbreviated description', () => {
  const feed = '<rss><channel><item><title>Update</title><link>https://debridge.com/learn/blog/update/</link>' +
    '<pubDate>Wed, 16 Sep 2026 10:00:00 GMT</pubDate><description>Teaser</description>' +
    '<content:encoded><![CDATA[<p>We will add a feature</p>]]></content:encoded></item></channel></rss>'
  const [post] = productFeeds.debridge.parse(feed)
  assert.equal(post.date, '2026-09-16')
  assert.match(post.text, /We will add a feature/)
  assert.doesNotMatch(post.text, /Teaser/)
})

test('a non-feed page must not silently count as an empty scan', () => {
  for (const feed of Object.values(productFeeds)) {
    assert.throws(() => feed.parse('<html><title>Unavailable</title></html>'))
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { stakingFeeds } from '../src/feeds-staking.mjs'

const sanctum = stakingFeeds['sanctum-reserve']
const marinade = stakingFeeds['marinade-liquid-staking']
const drift = stakingFeeds['drift-staked-sol']
const chunk = text => '<script>self.__next_f.push('+JSON.stringify([1,text])+')</script>'
const index = data => 'a:'+JSON.stringify(['$','widget',null,data])+'\n'

test('Marinade joins split chunks and reads UTF-8 byte lengths, dates and inline posts', ()=>{
  const body = 'A holder’s **mSOL**.\nWe will publish [details](https://example.org).'
  const text = 'b:T'+Buffer.byteLength(body).toString(16)+','+body
  const article = { title:'Network &amp; pool', slug:'pool-update', body:'$b', createdAt:'2026-11-02', isDraft:false }
  const items = index({ articles:[
    article, {...article,slug:'other',body:'Inline text',createdAt:null},
    {...article,isDraft:true}, {...article,isGlossary:true}, {...article,slug:'../bad'},
  ] })
  const raw = chunk(text.slice(0,18))+chunk(text.slice(18)+items)
  assert.deepEqual(marinade.parse(raw), [
    { url:'https://marinade.finance/learn/pool-update/', date:'2026-11-02',
      text:'Network & pool. A holder’s mSOL. We will publish details.' },
    { url:'https://marinade.finance/learn/other/', date:'', text:'Network & pool. Inline text' },
  ])
  assert.throws(()=>marinade.parse(chunk('b:Tff,truncated')))
})

test('Sanctum maps only published, local blog slugs and isolates the article', ()=>{
  const post = { title:'Update', description:'A &amp; B', _meta:{path:'reserve-2'}, date:'2026-10-01' }
  const raw = chunk(index({posts:[post,{...post,isDraft:true},{...post,_meta:{path:'https://bad.example'}}]}))
  assert.deepEqual(sanctum.parse(raw),[
    { url:sanctum.articlePrefix+'reserve-2', date:'2026-10-01', text:'Update. A & B' },
  ])
  assert.equal(sanctum.article('<nav>menu</nav><article class="prose"><b>Body</b><script>unrelated</script></article>footer'),'Body')
  assert.throws(()=>sanctum.article('<div>Unavailable</div>'))
})

test('Drift pairs publication dates with titles and keeps nested article content only', ()=>{
  const raw = '<a href="/updates/news"><img></a><div class="learn-date-2025">October 1, 2026</div>' +
    '<a href="/updates/news" class="content-card-heading-link"><div>Update &amp; plans</div></a>'
  assert.deepEqual(drift.parse(raw),[
    { url:drift.articlePrefix+'news', text:'Update & plans', date:'2026-10-01' },
  ])
  assert.equal(drift.parse(raw.replace(', 2026',''))[0].date,'')
  const body = '<div class="article-rich-text w-richtext"><p>First</p><figure><div>Details</div></figure>Last</div>'
  assert.equal(drift.article('menu'+body+'footer'),'First Details Last')
  assert.throws(()=>drift.article(body.slice(0,-6)))
})

test('Save preserves the post and drops the Medium feed tracking suffix', ()=>{
  const base = 'https://blog.save.finance/test'
  const raw = '<rss><channel><item><title>Announcement</title><link>'+base+'?source=rss----abcd</link>' +
    '<content:encoded><![CDATA[<p>We plan to add support.</p>]]></content:encoded></item></channel></rss>'
  assert.deepEqual(stakingFeeds.save.parse(raw),[
    {url:base,text:'Announcement. We plan to add support.',date:''},
  ])
})

test('unrecognized pages cannot count as successful feeds', ()=>{
  for (const source of Object.values(stakingFeeds)) assert.throws(()=>source.parse('<html>No data</html>'))
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { searchX } from '../src/x-api.mjs'
import { profiles } from '../src/x-posts.mjs'

const now = new Date('2026-12-16T05:00:00.000Z')
const token = 'fixture-only%2Babc'
const profile = profiles.orca_so
const first = '2026-12-16T04:15:00.000Z'
const second = '2026-12-16T04:30:00.125Z'
const post = (at, user = profile) => ({
  id:((BigInt(Date.parse(at)) - 1288834974657n) << 22n).toString(),
  author_id:user.author, created_at:at, text:'Release details.',
})
const result = (...data) => ({ meta:{result_count:data.length}, data })

async function scan(page, previous) {
  const calls = []
  const posts = await searchX({ token, now, previous, fetchImpl:async (url,init) => {
    calls.push({url,init})
    return Response.json(page)
  } })
  assert.equal(calls.length, 1)
  return { posts, ...calls[0] }
}

test('one pinned GET covers all accounts and returns verified original posts newest first', async () => {
  const note = 'We will release @Solana integrations tomorrow. https://t.co/abc'
  const { posts, url, init } = await scan(result(
    { ...post(first), created_at:'2026-12-16T04:15:00Z' },
    { ...post(second), text:'Short version', note_tweet:{text:note}, url:'https://example.org/' },
    post('2026-12-16T04:40:00.000Z', profiles.project0),
  ))
  const search = new URL(url)
  assert.equal(search.origin + search.pathname, 'https://api.x.com/2/tweets/search/recent')
  assert.ok(!url.includes(token))
  assert.equal(init.method, 'GET')
  assert.equal(init.redirect, 'error')
  assert.equal(init.credentials, 'omit')
  assert.equal(init.headers.Authorization, 'Bearer ' + token)
  assert.ok(init.signal instanceof AbortSignal)
  const params = search.searchParams
  assert.equal(params.get('start_time'), '2026-12-16T04:00:00Z')
  assert.equal(params.get('max_results'), '100')
  assert.equal(params.get('tweet.fields'), 'created_at,author_id,note_tweet')
  assert.equal(params.get('query'), '(' + Object.keys(profiles).map(h => 'from:' + h).join(' OR ') +
    ') -is:retweet -is:reply')
  assert.deepEqual(Object.keys(posts), Object.keys(profiles))
  assert.deepEqual(posts.orca_so.map(x => x.postedAt), [second,first])
  assert.deepEqual(posts.orca_so[0], {
    url:profile.url + '/status/' + post(second).id, date:'2026-12-16', postedAt:second,
    text:'We will release Solana integrations tomorrow.',
  })
  assert.equal(posts.project0.length, 1)
  assert.deepEqual(posts.marginfi, [])
})

test('an empty search succeeds and overlaps the earliest valid prior check for up to one day', async () => {
  const checks = {
    orca_so:{checkedAt:'2026-12-16T02:00:00.000Z'}, phantom:{checkedAt:'2026-12-16T04:00:00.000Z'},
    hylo_so:{checkedAt:'2026-12-16T06:00:00.000Z'}, marginfi:{checkedAt:'2026-02-31T00:00:00Z'},
    unrelated:{checkedAt:'2026-01-01T00:00:00Z'},
  }
  const { posts, url } = await scan({meta:{result_count:0}}, checks)
  assert.equal(new URL(url).searchParams.get('start_time'), '2026-12-16T01:58:00Z')
  assert.equal(Object.keys(posts).length, 20)
  assert.ok(Object.values(posts).every(list => list.length === 0))
  const old = await scan(result(), { hylo_so:{checkedAt:'2026-12-01T00:00:00.000Z'} })
  assert.equal(new URL(old.url).searchParams.get('start_time'), '2026-12-15T05:00:00Z')
})

function failed(fetchImpl, status, value = token) {
  return assert.rejects(searchX({token:value, now, fetchImpl}), error => {
    assert.equal(error.status, status)
    assert.equal(error.message, 'X recent search unavailable or incomplete')
    assert.equal(error.cause, undefined)
    assert.ok(!JSON.stringify(error).includes(token))
    return true
  })
}

test('partial results and invalid authors or timestamps reject the entire search without a retry', async () => {
  const one = post(first)
  for (const page of [
    {}, {meta:{result_count:1}}, {meta:{result_count:0}, data:null},
    { ...result(one), errors:[{detail:token}] }, { meta:{result_count:0,next_token:token} },
    result(one,one), result({...one,id:'bad'}), result({...one,author_id:'123'}),
    result(one,{...post(second),author_id:Number(profile.author)}),
    result({...one,created_at:second}), result({...one,created_at:'not a time'}),
    result(post('2026-12-16T05:00:01Z')), result(post('2026-12-16T03:59:59Z')),
    result({...one,text:'RT @other: hijacked'}), result({...one,note_tweet:{text:''}}),
    result({...one,referenced_tweets:[{type:'replied_to'}]}),
  ]) {
    let calls = 0
    await failed(async () => { calls++; return Response.json(page) })
    assert.equal(calls, 1)
  }
})

test('transport, HTTP, validation and byte-limit failures never disclose the credential or response', async () => {
  for (const status of [302,401,403,429,503]) await failed(async () => new Response(token,{status}), status)
  await failed(async () => { throw Object.assign(new Error(token),{status:400}) })
  await failed(async () => new Response(token))
  await failed(async () => new Response(new Uint8Array([0xff])))
  await failed(async () => new Response(' '.repeat(2*1024*1024) + '{"meta":{"result_count":0}}'))
  let calls = 0
  for (const value of ['',null,'bad\ntoken']) await failed(async () => { calls++ }, undefined, value)
  assert.equal(calls, 0)
})

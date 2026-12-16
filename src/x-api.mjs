import { read } from './public-read.mjs'
import { postText, profiles, xSource } from './x-posts.mjs'

const endpoint = 'https://api.x.com/2/tweets/search/recent'
const accounts = Object.values(profiles)
const byAuthor = new Map(accounts.map(profile => [profile.author, profile]))
const query = '(' + accounts.map(p => 'from:' + p.handle).join(' OR ') + ') -is:retweet -is:reply'
const hour = 3_600_000

function utc(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) return NaN
  const ms = Date.parse(value)
  const normalized = value.length === 20 ? value.slice(0,-1) + '.000Z' : value
  return Number.isFinite(ms) && new Date(ms).toISOString() === normalized ? ms : NaN
}

function startTime(previous, end) {
  const valid = accounts.map(p => utc(previous?.[p.handle]?.checkedAt)).filter(t => t <= end)
  // A short overlap catches delayed indexing. Discovery deduplicates by status URL.
  const start = valid.length ? Math.min(...valid) - 120_000 : end - hour
  return Math.max(Math.ceil((end - 24 * hour) / 1000), Math.floor(start / 1000)) * 1000
}

function parse(page, start, end) {
  const { data = [], meta, errors = [] } = page
  if (!Array.isArray(errors) || errors.length || !Array.isArray(data) || data.length > 100 ||
      meta?.result_count !== data.length || 'next_token' in meta || 'pagination_token' in meta) {
    throw new Error('Incomplete search')
  }
  const posts = Object.fromEntries(accounts.map(p => [p.handle, []]))
  const seen = new Set()
  for (const row of data) {
    const profile = byAuthor.get(row.author_id)
    if (!profile || typeof row.id !== 'string' || seen.has(row.id)) throw new Error('Unexpected post')
    const url = profile.url + '/status/' + row.id
    const source = xSource(profile.slug, url)
    const created = utc(row.created_at)
    if (source?.handle !== profile.handle || !Number.isFinite(created) || created > end ||
        Math.abs(Date.parse(source.postedAt) - created) > 2000 ||
        Date.parse(source.postedAt) < start || Date.parse(source.postedAt) > end) throw new Error('Unexpected date')
    const note = row.note_tweet ?? row.note_post
    const body = note === undefined ? row.text : note?.text
    if (typeof body !== 'string' || !body.trim() || /^\s*RT\s+@/i.test(body) || row.in_reply_to_user_id ||
        row.referenced_tweets?.some(ref => ['retweeted', 'replied_to'].includes(ref.type))) {
      throw new Error('Unexpected post')
    }
    // Keep identical text and millisecond timestamps to the public profile reader.
    const text = postText(body)
    const { postedAt } = source
    posts[profile.handle].push({ url, text, date:postedAt.slice(0,10), postedAt })
    seen.add(row.id)
  }
  for (const rows of Object.values(posts)) rows.sort((a,b) => b.postedAt.localeCompare(a.postedAt))
  return posts
}

export async function searchX({ token, now = new Date(), previous, fetchImpl = fetch }) {
  let status
  try {
    if (typeof token !== 'string' || !/^[\x21-\x7e]{1,4096}$/.test(token)) throw new Error('Invalid token')
    const end = now.getTime()
    const start = startTime(previous, end)
    const params = new URLSearchParams({
      query, max_results:'100', 'tweet.fields':'created_at,author_id,note_tweet',
      start_time:new Date(start).toISOString().replace('.000Z','Z'),
    })
    // Only this fixed endpoint receives the caller's credential. No page
    // retries, pagination requests, redirects or links from API responses.
    const bytes = await read(endpoint + '?' + params, async (url, init) => {
      const response = await fetchImpl(url, {
        ...init, method:'GET', headers:{ ...init.headers, Authorization:'Bearer ' + token },
      })
      status = response.status
      return response
    }, 2 * 1024 * 1024, 15_000, 'application/json')
    const page = JSON.parse(new TextDecoder('utf-8', { fatal:true }).decode(bytes))
    return parse(page, start, end)
  } catch {
    // Never propagate provider messages, request headers, or transport causes.
    const error = new Error('X recent search unavailable or incomplete')
    if (Number.isInteger(status) && status >= 300 && status <= 599) error.status = status
    throw error
  }
}

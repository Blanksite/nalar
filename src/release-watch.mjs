const FEED = 'https://api.github.com/repos/anza-xyz/agave/releases?per_page=20'
const RELEASES = 'https://github.com/anza-xyz/agave/releases'
const patterns = {
  rotor: /\brotor\b/i,
  'post-quantum': /\b(?:post[ -]?quantum|quantum[ -](?:safe|resistant)|(?:ml|slh)[ -]?dsa)\b/i,
}
// Only version tags may enter the public state. Never reuse HTML links from
// an API response or a cached record. Also reject paths, mentions and long IDs.
const version = tag => typeof tag === 'string' && tag.length <= 32 &&
  /^v?\d{1,5}(?:\.\d{1,5}){0,3}(?:-(?:alpha|beta|rc|dev|preview|pre|canary|hotfix)[.-]?\d{0,5})?$/.test(tag)

export const watchesReleases = p => p.project === 'Solana' && Object.hasOwn(patterns, p.id)

// Fetch one shared page for both commitments. Return only sanitized metadata
// and matching rule IDs, never the release text or account details.
export async function readReleases(fetchImpl) {
  const response = await fetchImpl(FEED, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Nalar-evidence' },
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok || response.redirected || !response.body) {
    await response.body?.cancel()
    throw new Error('Agave release feed unavailable.')
  }
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.byteLength
    if (size > 2 * 1024 * 1024) throw new Error('Agave release feed exceeded 2 MiB.')
    chunks.push(chunk)
  }
  const items = JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(Buffer.concat(chunks, size)))
  if (!Array.isArray(items) || items.length > 20) throw new Error('Invalid Agave release feed.')
  const releases = []
  for (const item of items) {
    if (item?.draft !== false || !version(item.tag_name) || typeof item.prerelease !== 'boolean') continue
    const timestamp = item.published_at
    if (typeof timestamp !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(timestamp) ||
        !Number.isFinite(Date.parse(timestamp)) || new Date(timestamp).toISOString().slice(0,10) !== timestamp.slice(0,10)) continue
    const text = [item.name, item.body].filter(s => typeof s === 'string').join('\n')
      .replace(/https?:\/\/\S+|@[\w-]+/gi, ' ').replace(/[\u2010-\u2015]/g, '-')
    const matches = Object.keys(patterns).filter(id => patterns[id].test(text))
    releases.push({ tag: item.tag_name, prerelease: item.prerelease, time: Date.parse(timestamp), matches })
  }
  if (items.length && !releases.length) throw new Error('No usable Agave release data.')
  return releases.sort((a, b) => b.time - a.time)
}

function cachedHits(input, announced, today) {
  if (!Array.isArray(input)) return []
  return input.slice(0, 20).filter(x => version(x?.tag) && typeof x.prerelease === 'boolean' &&
    typeof x.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.date) && x.date >= announced && x.date <= today &&
    Number.isFinite(Date.parse(x.date)) && new Date(x.date).toISOString().slice(0, 10) === x.date)
    .map(({ tag, date, prerelease }) => ({ tag, date, prerelease }))
}

export function releaseSignals(p, releases, now, previous) {
  const prior = cachedHits(previous, p.announced, now.toISOString().slice(0, 10))
  const eligible = releases?.filter(x => x.time >= Date.parse(p.announced) && x.time <= now.getTime())
  const hits = eligible ? eligible.filter(x => x.matches.includes(p.id))
    .map(x => ({ tag: x.tag, date: new Date(x.time).toISOString().slice(0, 10), prerelease: x.prerelease })) : prior
  const changed = !!eligible && Array.isArray(previous) && hits.some(hit => !prior.some(old =>
    old.tag === hit.tag && old.date === hit.date && old.prerelease === hit.prerelease))
  const links = hits.slice(0, 3).map(hit =>
    '[' + (hit.prerelease ? 'Pre-release' : 'Release') + ' lead · ' + hit.date + '](' +
    RELEASES + '/tag/' + encodeURIComponent(hit.tag) + ')')
  const coverage = ['[Agave releases](' + RELEASES + ')']
  if (!eligible) coverage.push(hits.length ? 'Check unavailable (cached leads)' : 'Check unavailable')
  else if (!eligible.length) coverage.push('No eligible releases in sample')
  else if (!hits.length) coverage.push('No matches (' + eligible.length + ' checked)')
  else coverage.push(hits.length + ' of ' + eligible.length + ' matched')
  if (links.length) coverage.push(...links)
  return { coverage, changed, hits: eligible || Array.isArray(previous) ? hits : undefined }
}

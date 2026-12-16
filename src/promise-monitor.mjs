import { createHash } from 'node:crypto'
import promises from '../config/promises.json' with { type: 'json' }
import { inspectEvidence, validateTargets } from './evidence.mjs'
import { stages, viewPromise } from './tracker.mjs'
import { checkOfficial, watchesOfficial } from './official-checks.mjs'
import { readReleases, releaseSignals, watchesReleases } from './release-watch.mjs'

const day = 86_400_000
const labels = {
  status: 'Status', deadline: 'Deadline', review: 'Reviewed evidence', targets: 'Sources',
  code: 'PR', release: 'Release', mainnet: 'Program', usage: 'Activity sample', mention: 'Release mention',
}
const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16)
const validDate = (date, start, end) => typeof date === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(date) && date >= start && date <= end &&
  Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date

// Only the reviewed config supplies public links. Never copy RPC addresses,
// transaction signatures, error text or external Markdown into the report.
function connectors(p) {
  const checks = []
  if (p.pr) checks.push(['code', 'PR #' + p.pr, 'https://github.com/' + p.repo + '/pull/' + p.pr])
  if (p.tag) checks.push(['release', p.tag, 'https://github.com/' + p.repo + '/releases/tag/' + encodeURIComponent(p.tag)])
  if (p.programId) {
    checks.push(['mainnet', 'Program', 'https://explorer.solana.com/address/' + p.programId])
    checks.push(['usage', 'Activity sample', null])
  }
  return checks
}

function recentChanges(previous, now) {
  const changes = {}
  for (const key of Object.keys(labels)) {
    const at = previous?.changes?.[key]
    if (typeof at !== 'string') continue
    const time = Date.parse(at)
    if (time > now.getTime() - day && time <= now.getTime()) changes[key] = new Date(time).toISOString()
  }
  return changes
}

async function scanOne(p, prior, now, inspect, fetchImpl, releases, probe) {
  validateTargets(p)
  const stamp = now.toISOString()
  const today = stamp.slice(0, 10)
  const proofs = p.proofs.filter(x => x.kind === 'reference' && !x.withdrawn && validDate(x.date, p.announced, today))
  const official = watchesOfficial(p) ? await probe(p, { now, fetchImpl, previous:prior?.official }) : null
  const view = viewPromise({ ...p, proofs }, today, official ? { ...official, at:stamp } : undefined)
  const { status, automatic } = view
  const checks = connectors(p)
  const changes = recentChanges(prior, now)
  const state = {
    status, deadline: p.due, targets: fingerprint(checks), leads: {}, changes,
    // Editing display copy must not register as a new review.
    review: fingerprint(proofs.map(({ stage, date, url, kind }) => ({ stage, date, url, kind }))),
  }
  if (prior) {
    for (const key of ['status', 'deadline', 'review', 'targets']) {
      if (prior[key] !== state[key]) changes[key] = stamp
    }
  }

  const coverage = []
  let incomplete = false
  if (official) {
    state.official = official
    const { result } = official
    const messages = {
      matched: 'Matched the published evidence',
      pending: 'Monitoring for confirmation',
      changed: 'Source no longer matches',
      unavailable: 'Check unavailable',
    }
    incomplete = result === 'unavailable' || result === 'changed'
    if (prior?.official && prior.official.result !== result) changes.targets = stamp
    const link = '[Official source](' + (automatic?.url ?? p.source) + ')'
    const first = automatic?.confirmed ? (result === 'unavailable' ? ' · cached match' : '') + ' · first seen ' + automatic.firstSeen.slice(0,10) : ''
    coverage.push(link + ' · ' + messages[result] + first)
  }
  if (checks.length) {
    let result
    try {
      result = await inspect(structuredClone(p), { now, fetchImpl })
    } catch {
      // A failed probe cannot retract a previous finding or a reviewed proof.
    }
    const observations = Array.isArray(result?.evidence) ? result.evidence : []
    incomplete ||= !Array.isArray(result?.errors) || result.errors.length > 0
    for (const [key, label, url] of checks) {
      const last = prior?.targets === state.targets && prior.leads?.[key]
      const saved = validDate(last?.date, p.announced, today)
      const hit = observations.find(x => x?.stage === key && validDate(x.date, p.announced, today) &&
        (key === 'usage' ? typeof x.url === 'string' && /^https:\/\/explorer\.solana\.com\/tx\/[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(x.url) : x.url === url))
      const link = key === 'code' || key === 'release' ? '[' + label + '](' + url + ')' : label
      if (!hit) incomplete = true
      if (!hit && !saved) {
        coverage.push(link + ' unconfirmed')
        continue
      }
      const lead = { date: hit ? hit.date : last.date }
      if (key === 'release') lead.prerelease = (hit || last).prerelease === true
      state.leads[key] = lead
      // Repeated mainnet observations and fresh transaction samples are not milestones.
      if (prior && hit && (!saved || (key === 'code' || key === 'release') &&
          (last.date !== lead.date || last.prerelease !== lead.prerelease))) changes[key] = stamp
      const finding = { code: 'merged', release: lead.prerelease ? 'pre-release' : 'published',
        mainnet: 'executable', usage: 'address referenced' }[key]
      coverage.push(link + ' ' + finding + ' ' + lead.date + (hit ? '' : ' (cached)'))
    }
  }
  if (watchesReleases(p)) {
    const signal = releaseSignals(p, releases, now, prior?.mentions)
    if (signal.hits) state.mentions = signal.hits
    if (signal.changed) changes.mention = stamp
    coverage.push(...signal.coverage)
    if (!releases) incomplete = true
  } else if (!official && !checks.length) coverage.push('No configured checks')
  const proof = proofs.filter(x => x.stage === p.target).sort((a, b) => a.date.localeCompare(b.date))[0]
  const details = status === 'Automatic match' ? '[Automatic match](' + automatic.url + ') · ' + automatic.firstSeen.slice(0,10) :
    proof ? '[' + status + '](' + proof.url + ') · ' + proof.date : status
  const title = '[' + p.project + ' · ' + p.title + '](' + p.source + ')'
  const delta = Object.keys(changes).map(key => labels[key]).join(', ') || (prior ? '—' : 'Baseline')
  if (p.reference) coverage.push('[Related source](' + p.reference + ')')
  const row = '| ' + [title, stages[p.target] + ' · ' + details, p.due || 'Unspecified', delta, coverage.join(' · ')].join(' | ') + ' |'
  return { state, row, supported:Boolean(proof), incomplete, changed: Object.keys(changes).length > 0 }
}

export async function scanPromises({ now = new Date(), previous = {}, inspect = inspectEvidence, fetchImpl = fetch, probe = checkOfficial } = {}) {
  const state = {}
  const errors = []
  const rows = []
  const list = promises.filter(p => p.announced <= now.toISOString().slice(0, 10))
  // One network read shared across both text watches, in parallel with the PR probes.
  const releases = list.some(watchesReleases) ? readReleases(fetchImpl).catch(() => null) : null
  const deadlines = []
  let supported = 0
  let automatic = 0
  let changed = 0
  let hasBaseline = false
  // Bound parallel downloads while preserving the configured order in the report.
  const results = []
  const queue = list.entries()
  await Promise.all(Array.from({ length:4 }, async () => {
    for (const [i,p] of queue) {
      results[i] = await scanOne(p, previous?.[p.id], now, inspect, fetchImpl,
        watchesReleases(p) ? await releases : null, probe)
    }
  }))
  for (const [i,p] of list.entries()) {
    if (previous?.[p.id]) hasBaseline = true
    const result = results[i]
    state[p.id] = result.state
    rows.push(result.row)
    if (result.state.status === 'Overdue' || result.state.status === 'Due today') {
      deadlines.push(result.state.status + ' — ' + p.project + ' · ' + p.title + ' (' + p.due + ')')
    }
    if (result.supported) supported++
    if (result.state.status === 'Automatic match') automatic++
    if (result.changed) changed++
    if (result.incomplete) errors.push(p.project + ' — automated checks incomplete. The next scan will retry.')
  }
  const summary = (deadlines.length ? deadlines.join(' · ') + ' · ' : '') +
    rows.length + ' promises tracked · ' + supported + ' with reviewed evidence · ' +
    (automatic ? automatic + ' with automatic matches · ' : '') +
    (hasBaseline ? changed + ' with changes observed in 24h' : 'Initial baseline') +
    (errors.length ? ' · ' + errors.length + ' with incomplete checks' : '')
  const markdown = [
    '## Promise Tracker', '',
    '| Commitment | Target and status | Deadline (UTC) | Changes (24h) | Coverage |',
    '|---|---|---|---|---|', ...rows, '',
    'Automatic matches use specific official statements or market data for Save, Phantom and SNS. The date is when Nalar first saw the match. It may differ from the rollout date.',
    'Other official checks verify previously reviewed evidence. A changed or inaccessible source leaves that review intact. Missing evidence after a deadline means the target remains unverified.',
    'Rotor and post-quantum checks search the latest 20 Agave release titles and notes, including pre-releases, from each announcement date. Mentions need manual review. A missing match says nothing about deployment.',
    'The first scan sets a baseline. Changes use the time first observed. Cached findings could not be rechecked this time.',
  ].join('\n')
  return { state, markdown, summary, errors }
}

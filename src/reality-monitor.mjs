import { check, day, formatDay, formatTimestamp, methodology, projects } from './checks.mjs'
import { reality } from './reality.mjs'
import { analyse } from './report.mjs'

const labels = { holds: 'Holds up', fragile: 'Fragile claim', flat: 'Small change', insufficient: 'Zero baseline' }
const percent = n => n == null ? 'N/A' : `${n > 0 ? '+' : ''}${n.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`
const changes = row => `${percent(row.raw)} → ${percent(row.adjusted)}`
const isDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && day(s) === s

// Keep only public aggregates used by compare() and the two-day display.
// Never copy a source row, a series or a chain of older baselines.
function snapshot(row, id) {
  if (row?.id !== id || row.methodology !== methodology || !isDay(row.end) || row.problem) return null
  if (![row.before, row.after, row.adjustedBefore, row.adjustedAfter].every(Number.isFinite)) return null
  const result = { id, methodology, end: row.end }
  for (const key of ['before', 'after', 'adjustedBefore', 'adjustedAfter', 'count', 'creators', 'returning',
    'priorCreators', 'priorCount', 'topCount', 'latest', 'nextNeeded', 'carried', 'nextBase', 'raw', 'adjusted', 'share']) {
    if (Number.isFinite(row[key]) || row[key] === null) result[key] = row[key]
  }
  if (isDay(row.peakDate)) result.peakDate = row.peakDate
  if (typeof row.verdict === 'string' && Object.hasOwn(labels, row.verdict)) result.verdict = row.verdict
  if (typeof row.breadth === 'string' && /^[\d,]+ (?:of|→) [\d,]+$/.test(row.breadth)) result.breadth = row.breadth
  return result
}

function rates(row) {
  return { raw: Number.isFinite(row?.raw) ? row.raw : null, adjusted: Number.isFinite(row?.adjusted) ? row.adjusted : null }
}

function history(previous, observedAt) {
  const state = {}
  const now = Date.parse(observedAt)
  for (const id of Object.keys(projects)) {
    const saved = snapshot(previous?.[id], id)
    if (!saved) continue
    state[id] = { ...saved, baseline: snapshot(previous[id].baseline, id) }
    const revision = previous[id].revision
    if (typeof revision?.detectedAt !== 'string') continue
    const detected = Date.parse(revision.detectedAt)
    const age = (Number.isFinite(now) ? now : detected) - detected
    if (age >= 0 && age < 86_400_000 && isDay(revision.end)) {
      state[id].revision = {
        detectedAt: new Date(revision.detectedAt).toISOString(), end: revision.end,
        before: rates(revision.before), after: rates(revision.after),
      }
    }
  }
  return state
}

// collect() covers at most 90 full UTC days. A fee window needs 14 consecutive
// observations, including the same weekday in each week. A reported zero counts.
function latestWindow(data, id, end) {
  const target = check(data, id, end)
  if (!target.problem || id === 'agenc' || !data.fees[id]?.length) return { end }
  for (let offset = 1; offset <= 90 - 14; offset++) {
    const date = day(end, -offset)
    if (!check(data, id, date).problem) return { end: date, delay: target.problem }
  }
  return { end }
}

function revisionNote(revision, fresh) {
  const before = changes(revision.before)
  const after = changes(revision.after)
  const detail = before === after ? 'The displayed percentages are unchanged.' : `Previously ${before}. Now ${after}.`
  const label = fresh ? 'Data revision' : 'Earlier revision'
  return `${label} for ${formatDay(revision.end)} detected ${formatTimestamp(revision.detectedAt)}. ${detail} Verify the earlier figures before reuse.`
}

export function scanReality({ data, previous = {}, ids = Object.keys(projects) }) {
  const state = history(previous, data?.observedAt)
  const errors = []
  const notes = []
  if (typeof data?.observedAt !== 'string' || !Number.isFinite(Date.parse(data.observedAt))) {
    const summary = 'No valid collection time. The last full UTC day is unknown.'
    return { state, markdown: `## Reality Check\n\n${summary}`, summary, errors: [summary] }
  }
  const observedAt = new Date(data.observedAt).toISOString()
  const target = day(observedAt.slice(0, 10), -1)
  const input = { observedAt, fees: data.fees ?? {}, agenc: data.agenc }
  const table = [
    '| Project | Through (UTC) | Original → adjusted | Prior day (same test) | Concentration | Breadth | Finding |',
    '|---|---|---|---|---|---|---|',
  ]
  let current = 0
  let fragile = 0
  for (const id of ids) {
    const name = projects[id]
    const { end, delay } = latestWindow(input, id, target)
    const saved = state[id]
    const { current: c, previous: p, correction, priority, flag } = analyse(input, end, state, [id])[0]
    const link = `[${name}](${c.url})`
    if (c.problem) {
      if (saved?.revision) notes.push(`- **${name}** · ${revisionNote(saved.revision, false)}`)
      errors.push(`${name} — ${c.problem} No complete window available.`)
      table.push(`| ${link} | — | — | — | — | — | Unavailable |`)
      continue
    }
    const item = reality(input, id, end)
    const [, , concentration, breadth] = item.checks
    const prior = [saved, saved?.baseline].find(row => row?.end === p.end)
    const baseline = snapshot(p, id) ?? snapshot(prior, id)
    // A temporary feed regression must not roll back a more recent good checkpoint.
    if (!saved || end >= saved.end) {
      state[id] = { ...snapshot(c, id), verdict: item.verdict, breadth: breadth.value, baseline }
    }
    if (delay) errors.push(`${name} — Late coverage. ${delay} Showing the last complete window through ${formatDay(end)} UTC.`)
    else current++
    if (p.problem) {
      const fallback = baseline ? 'Showing the saved comparison.' : 'No saved comparison.'
      errors.push(`${name} — Cannot refresh the prior day (${formatDay(p.end)}). ${p.problem} ${fallback}`)
    }
    const findings = []
    // A redistribution between weekdays can change breadth without changing totals.
    const breadthChanged = saved?.end === end && saved.breadth && saved.breadth !== breadth.value
    const changed = Boolean(correction || breadthChanged)
    const revision = changed ? {
      end: correction?.saved.end ?? end, detectedAt: observedAt,
      before: rates(correction?.saved ?? saved), after: rates(correction?.refreshed ?? c),
    } : saved?.revision
    if (revision) {
      state[id].revision = revision
      findings.push(revisionNote(revision, changed))
    }
    if (!delay) {
      if (priority && !correction) findings.push(flag === 'Concentrated spike' ?
        `The total at least doubled. One ${id === 'agenc' ? 'creator address' : 'day'} accounts for at least 90%.` :
        `Review the change since ${formatDay(p.end)} before quoting the earlier trend.`)
      if (item.verdict === 'fragile') {
        fragile++
        findings.push(item.headline, id === 'agenc' ? 'Check demand from other creators.' :
          `Recheck on ${formatDay(day(c.peakDate, 7))} when the peak leaves the week.`)
      } else if (priority && !correction) findings.push(item.headline)
    }
    if (findings.length) notes.push(`- **${name}** · ${findings.join(' ')}`)
    const earlier = baseline ? `${changes(baseline)}${p.problem ? ' (saved)' : ''}` : 'Unavailable'
    table.push(`| ${link} | ${formatDay(end)}${delay ? ' (late)' : ''} | ${changes(c)} | ${earlier} | ${concentration.label} ${concentration.value} | ${breadth.label} ${breadth.value} | ${labels[item.verdict]} |`)
  }
  const revisions = Object.values(state).filter(row => row.revision).length
  const summary = `${current}/${ids.length} current, ${fragile} fragile claim${fragile === 1 ? '' : 's'}, ${revisions} project${revisions === 1 ? '' : 's'} revised in 24h.`
  const lines = ['## Reality Check', '', `Last full UTC day was ${formatDay(target)}.`, '',
    ...notes, ...errors.map(error => `- ${error}`), '', ...table, '',
    'Fee changes compare two weeks, then exclude the peak day and the same weekday a week earlier. AgenC compares two 30-day SOL settlement totals, then excludes the latest top creator from both. The prior day uses windows ending one day earlier. N/A indicates a zero baseline.']
  return { state, markdown: lines.join('\n'), summary, errors }
}

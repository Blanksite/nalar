import { check, day, formatDay, formatTimestamp, range } from './checks.mjs'

const labels = {
  fragile: 'Fragile claim', holds: 'Holds up', flat: 'Small change', insufficient: 'Insufficient evidence',
}
const number = (x, digits = 1) => x.toLocaleString('en-US', { maximumFractionDigits: digits })
const money = (x, unit) => unit === 'SOL' ? `${number(x, 9)} SOL` : `US$${number(x, 2)}`
const percent = x => x == null ? 'N/A' : `${x > 0 ? '+' : ''}${number(x)}%`
const change = x => x === 0 ? 'held steady' : `${x > 0 ? 'rose' : 'fell'} ${number(Math.abs(x))}%`
const share = x => x == null ? 'N/A' : number(x) + '%'
const pair = (before, after, unit) => `${money(before, unit)} → ${money(after, unit)}`
const isDay = date => typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) && day(date) === date

function fees(points, c, direction) {
  const daily = new Map(points.map(row => [row.date, row.usd]))
  const series = range(c.end, 14).map(date => ({ date, value: daily.get(date) }))
  const rest = series.slice(7).filter(row => row.date !== c.peakDate)
  const matching = rest.filter(row => Math.sign(row.value - daily.get(day(row.date, -7))) === direction).length
  const median = rows => rows.map(row => row.value).sort((a, b) => a - b)[3]
  const movement = direction > 0 ? 'higher' : direction < 0 ? 'lower' : 'unchanged'
  const days = matching === 6 ? 'all 6 remaining days' : `${matching} of the 6 remaining days`
  const breadth = `Compared with the previous week, fees were ${movement} on ${days}.`
  return {
    series, broad: matching >= 4, breadth,
    excluded: `${formatDay(c.peakDate)} and ${formatDay(c.pairedDate)}`,
    concentration: {
      label: 'Peak day share', value: share(c.share),
      note: c.share == null ? 'Fees totaled US$0 in the latest week.' : `${money(c.peak, 'USD')} on ${formatDay(c.peakDate)}.`,
    },
    spread: {
      label: direction === 0 ? 'Unchanged days' : 'Days matching trend', value: `${matching} of 6`,
      note: `Median daily fees by week ${pair(median(series.slice(0, 7)), median(series.slice(7)), 'USD')}.`,
    },
  }
}

function settlements(book, c, direction) {
  const daily = new Map(range(c.end, 60).map(date => [date, 0n]))
  const totals = new Map()
  const previousCounts = new Map()
  for (const row of book.rows) {
    if (!daily.has(row.date)) continue
    const amount = BigInt(row.lamports)
    daily.set(row.date, daily.get(row.date) + amount)
    if (row.date >= c.start) totals.set(row.creator, (totals.get(row.creator) ?? 0n) + amount)
    else previousCounts.set(row.creator, (previousCounts.get(row.creator) ?? 0) + 1)
  }
  // Follow check()'s deterministic tie break, even if the leader had no previous tasks.
  let leader
  for (const [key, value] of totals) {
    if (leader == null || value > totals.get(leader) || (value === totals.get(leader) && key < leader)) leader = key
  }
  const prior = c.priorCount - (previousCounts.get(leader) ?? 0)
  const current = c.count - c.topCount
  const breadth = prior === current ? `The task count for other addresses stayed at ${number(current)}.` :
    `The task count for other addresses ${current > prior ? 'rose' : 'fell'} from ${number(prior)} to ${number(current)}.`
  return {
    series: [...daily].map(([date, value]) => ({ date, value: Number(value) / 1e9 })),
    broad: direction * (current - prior) > 0, breadth,
    excluded: 'the latest period’s top creator address from both periods',
    concentration: {
      label: 'Top creator share', value: share(c.share),
      note: c.share == null ? 'Settled tasks totaled 0 SOL in the latest period.' :
        `${money(c.top, 'SOL')} across ${number(c.topCount)} ${c.topCount === 1 ? 'task' : 'tasks'}. The same address accounted for ${money(c.priorTop, 'SOL')} in the previous period.`,
    },
    spread: {
      label: 'Other creators’ tasks', value: `${number(prior)} → ${number(current)}`,
      note: `Total tasks ${number(c.priorCount)} → ${number(c.count)}. Creator addresses ${number(c.priorCreators)} → ${number(c.creators)}. ${number(c.returning)} ${c.returning === 1 ? 'address' : 'addresses'} appeared in both periods.`,
    },
  }
}

/** A directional claim is supported only when both the value and breadth tests agree. */
export function reality(data, id, end) {
  if (!isDay(end)) throw new Error('Enter a valid end date in YYYY-MM-DD format.')
  const market = id === 'agenc'
  const unit = market ? 'SOL' : 'USD'
  const subject = market ? 'The value of settled tasks' : 'Weekly fees'
  const observedAt = data?.observedAt
  const validTime = typeof observedAt === 'string' && Number.isFinite(Date.parse(observedAt))
  const book = data?.agenc
  const points = data?.fees?.[id]
  // Missing coverage is different from a complete index containing zero rows.
  const usableBook = market && isDay(book?.from) && Array.isArray(book.rows) && book.rows.every(row =>
    isDay(row?.date) && row.creator && typeof row.lamports === 'string' && /^\d{1,20}$/.test(row.lamports))
  const c = check({
    observedAt: validTime ? observedAt : end,
    agenc: usableBook ? book : null,
    fees: { [id]: Array.isArray(points) && points.every(row => row?.date) ? points : undefined },
  }, id, end)
  const item = {
    id, name: c.name, end, source: c.url, unit, observedAt: validTime ? observedAt : null,
    start: c.start ?? null, prior: c.prior ?? null, peakDate: c.peakDate ?? null,
    raw: c.raw ?? null, adjusted: c.adjusted ?? null, share: c.share ?? null,
    claim: market ? 'The change in AgenC task value was widespread across creators.' : `${c.name} fees moved consistently throughout the week.`,
    verdict: 'insufficient', headline: 'There is too little evidence to assess this claim.',
    explanation: validTime ? c.problem : 'The data collection time is missing.',
    caveat: market ? 'Only indexed tasks settled in SOL are included. Addresses and individual customers may not match one to one.' :
      'Protocol fees on Solana cannot tell us how many people used the protocol or why fees changed.',
    checks: [], series: [],
  }
  if (!validTime || c.problem) return item
  const direction = Math.sign(c.after - c.before)
  const test = market ? settlements(book, c, direction) : fees(points, c, direction)
  const verb = direction > 0 ? 'rose' : 'fell'
  if (direction) item.claim = market
    ? `AgenC’s settled task value ${verb}, and so did the task count excluding the largest creator.`
    : `${c.name} fees ${verb} on most days compared with the same days last week.`
  item.series = test.series
  item.checks = [
    { label: market ? '30-day change' : '7-day change', value: percent(c.raw), note: pair(c.before, c.after, unit) },
    { label: market ? 'Excluding top creator' : 'Excluding peak day', value: percent(c.adjusted),
      note: `${pair(c.adjustedBefore, c.adjustedAfter, unit)} after excluding ${test.excluded}.` },
    test.concentration, test.spread,
  ]
  if (c.raw == null || c.adjusted == null) {
    item.explanation = c.raw == null ? 'The previous period totaled zero, so the percentage change cannot be calculated.' :
      'The previous period totaled zero after the exclusion, so the adjusted percentage change cannot be calculated.'
    return item
  }
  const strong = direction * c.adjusted >= 10
  if (Math.abs(c.raw) < 10) {
    item.verdict = 'flat'
    item.headline = 'The original change was below the 10% threshold.'
  } else if (!strong || !test.broad) {
    item.verdict = 'fragile'
    item.headline = direction * c.adjusted < 0 ? 'The trend reversed after adjustment.' :
      !strong ? 'The change fell below 10% after adjustment.' :
        market ? 'The task count for other creators did not follow the trend.' : 'Fewer than four other days followed the trend.'
  } else {
    item.verdict = 'holds'
    item.headline = `${subject} still ${verb} after adjustment.`
  }
  item.explanation = `${subject} ${change(c.raw)}. Excluding ${test.excluded}, ${market ? 'the value' : 'fees'} ${change(c.adjusted)}. ${test.breadth}`
  return item
}

export function renderReality(items) {
  const lines = ['# Nalar · Reality Check', '',
    'A claim holds up if the original and adjusted changes point in the same direction and each reaches at least 10%. Fees must also move in that direction on at least 4 of the 6 days outside the peak. For AgenC, the task count for other creator addresses must follow the same trend.', '']
  for (const item of items) {
    lines.push(`## ${item.name} · ${labels[item.verdict]}`, '', `> ${item.claim}`, '',
      `**${item.headline}** ${item.explanation}`, '')
    for (const { label, value, note } of item.checks) lines.push(`- ${label} **${value}**. ${note}`)
    const dates = item.start
      ? `${formatDay(item.prior)} to ${formatDay(day(item.start, -1))} vs. ${formatDay(item.start)} to ${formatDay(item.end)}`
      : `Through ${formatDay(item.end)}`
    const asOf = item.observedAt ? ` Data collected ${formatTimestamp(item.observedAt)}.` : ''
    lines.push('', item.caveat, '', `[${item.name} data](${item.source}) · ${dates} (UTC).${asOf}`, '')
  }
  return lines.join('\n')
}

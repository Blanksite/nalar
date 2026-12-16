import { compare, day, formatDay, projects } from './checks.mjs'

const num = (x, digits = 1) => x.toLocaleString('en-US', { maximumFractionDigits: digits })
const pct = x => x == null ? 'n/a' : `${x > 0 ? '+' : ''}${num(x)}%`
const share = x => x == null ? 'n/a' : `${num(x)}%`
const money = (c, x) => c.id === 'agenc' ? `${num(x, 5)} SOL` : `US$${num(x, 2)}`
const signal = c => c.status === 'direction reversed' ? (c.raw > 0 ? 'rise turns into a decline' : 'decline turns into a rise') : c.status
const metric = c => `${pct(c.raw)} → ${pct(c.adjusted)}`

export function analyse(data, end, saved = {}, ids = Object.keys(projects), guard = true, archive = {}) {
  return ids.map(id => {
    const info = compare(data, id, end, saved[id])
    const { current: c, previous: p, correction } = info
    const reversal = c.status === 'direction reversed' && Math.abs(c.raw) >= 10 && Math.abs(c.adjusted) >= 10
    const wasReversal = p.status === 'direction reversed' && Math.abs(p.raw) >= 10 && Math.abs(p.adjusted) >= 10
    const material = !c.problem && !p.problem &&
      (reversal !== wasReversal || (reversal && signal(c) !== signal(p)) ||
       (['up after adjustment','down after adjustment'].includes(c.status) &&
        ['up after adjustment','down after adjustment'].includes(p.status) && c.status !== p.status))
    const concentrated = row => row.raw >= 100 && row.share >= 90
    // Keep a spectacular one-day spike visible even when the adjusted change
    // is small. Only the first day crossing both limits gets this flag.
    const spike = guard && !p.problem && concentrated(c) && !concentrated(p)
    const flag = correction ? 'Data revision' : spike ? 'Concentrated spike' : material ? 'Review' : c.problem ? 'Incomplete data' :
      p.problem ? 'No comparison' : 'Monitor'
    const prior = archive[id]
    const recorded = prior?.end === p.end && prior.methodology === c.methodology &&
      !prior.problem && Number.isFinite(prior.nextNeeded)
    const target = recorded ? prior : p
    const review = c.problem || target.problem ? null : {
      recorded, threshold: target.nextNeeded, reached: c.latest >= target.nextNeeded,
    }
    return { ...info, flag, review, priority: Boolean(correction || material || spike) }
  }).sort((a, b) => Number(b.priority) - Number(a.priority))
}

function draft(c) {
  if (c.problem) return `Nalar could not assess ${c.name}. ${c.problem}`
  if (c.raw == null || c.adjusted == null) return 'A zero baseline makes the percentage comparison undefined.'
  const market = c.id === 'agenc'
  const subject = market ? 'the value of completed AgenC tasks' : `${c.name}’s protocol fees on Solana`
  const test = market ? 'the latest period’s top creator address excluded from both periods' :
    `the peak on ${formatDay(c.peakDate)} and its counterpart on ${formatDay(c.pairedDate)} excluded`
  const change = x => x === 0 ? 'held steady' : `${x > 0 ? 'rose' : 'fell'} ${num(Math.abs(x))}%`
  return `In the ${market ? 30 : 7} days ending ${formatDay(c.end)}, ${subject} ${change(c.raw)}. With ${test}, the total ${change(c.adjusted)}.`
}

function detail({current: c, previous: p, flag, correction, review}) {
  const lines = [`### ${c.name} · ${flag}`, '']
  if (correction) {
    const { saved, refreshed } = correction
    lines.push(`**Data revision for ${formatDay(saved.end)}**. The saved result was ${metric(saved)}. The same dates now yield ${metric(refreshed)}. Figures are rounded. Check the JSON file for changes to individual values.`, '')
  }
  if (c.problem) return [...lines, c.problem, '', `[Check the source](${c.url})`]
  lines.push('> ' + draft(c), '')
  if (!p.problem) lines.push(`- ${formatDay(p.end)} · ${metric(p)} (**${signal(p)}**). ${formatDay(c.end)} · **${signal(c)}**.`)
  if (review) {
    const note = review.recorded ? 'saved' : 'reconstructed'
    const result = review.threshold === 0 ? 'The carryover already met the threshold.' :
      review.reached ? 'The total met the threshold.' : 'The total fell short.'
    lines.push(`- Yesterday’s ${note} threshold was ${money(c,review.threshold)}. The daily total on ${formatDay(c.end)} was ${money(c,c.latest)}. ${result}`)
  }
  lines.push(`- Original totals ${money(c,c.before)} → ${money(c,c.after)}. Adjusted totals ${money(c,c.adjustedBefore)} → ${money(c,c.adjustedAfter)}.`)
  if (c.id === 'agenc') {
    lines.push(`- The top creator address accounted for ${share(c.share)} of the latest total (${c.topCount} of ${c.count} tasks). Its task value went from ${money(c,c.priorTop)} to ${money(c,c.top)}.`,
      `- Completed tasks ${c.priorCount} → ${c.count}. Creator addresses ${c.priorCreators} → ${c.creators}. ${c.returning === 0 ? 'No addresses appeared' : c.returning === 1 ? 'One address appeared' : c.returning + ' addresses appeared'} in both periods.`,
      '- Check whether other creators return. Several people can share an address, and one person can use several. The index may include internal activity.')
  } else {
    lines.push(`- The peak on ${formatDay(c.peakDate)} accounted for ${share(c.share)} of the week’s fees (${money(c,c.peak)}). Fees on the same weekday a week earlier totaled ${money(c,c.matched)}.`,
      `- Check again on ${formatDay(day(c.peakDate,7))}, when the peak leaves the latest window. Fees do not measure unique users.`)
  }
  lines.push('', `[Source](${c.url}) · ${formatDay(c.prior)} through ${formatDay(day(c.start,-1))} vs. ${formatDay(c.start)} through ${formatDay(c.end)} (UTC).`)
  return lines
}

export function render(data, end, results, demo = false) {
  const important = results.filter(r => r.priority)
  const errors = data.errors.filter(s => results.some(r => s.startsWith(r.current.name)))
  const lines = [
    `# Nalar · ${formatDay(end)}`, '',
    demo ? '**Sample data replay.**' : '**Public data check.**',
    `Data retrieved at ${data.observedAt}. Days start at midnight UTC.`, '',
    '## What needs review before publication?', '',
    ...(!important.length ? [results.every(r => r.current.problem || r.previous.problem)
      ? 'Insufficient data to compare consecutive days. Check the sources.'
      : 'No new flags among projects with complete comparisons. The table still shows which conclusions change after adjustment.'] :
      important.map(r => `- **${r.current.name}** · ${r.flag}. ${draft(r.current)}`)), '',
    '| Project | Original change | Adjusted change | Status |', '|---|---:|---:|---|',
    ...results.map(({current:c}) => `| [${c.name}](${c.url}) | ${pct(c.raw)} | ${pct(c.adjusted)} | ${c.problem ? 'Incomplete data' : signal(c)} |`),
    '', 'For AgenC, Nalar excludes the top creator address by value in the latest period from both 30-day windows. For protocol fees, it excludes the latest week’s peak day and the same weekday in the previous week.',
    '', '## What to check next', '',
    `How much does each project need on ${formatDay(day(end,1))} for its rolling total to match or exceed the next baseline? The minimum equals the shortfall after carrying over the remaining days. Source revisions can change it.`, '',
    '| Project | Carryover | Next baseline | Minimum for the next day |',
    '|---|---:|---:|---:|',
    ...results.map(({current:c}) => c.problem ? `| ${c.name} | — | — | Insufficient data |` :
      `| ${c.name} | ${money(c,c.carried)} | ${money(c,c.nextBase)} | ${c.nextNeeded === 0 ? 'Already covered' : money(c,c.nextNeeded)} |`),
    '', '## Evidence and suggested wording',
    ...results.flatMap(r => ['', ...detail(r)]),
    ...(errors.length ? ['', ...errors.map(s => `- Source unavailable. ${s}`)] : []),
    '', 'Nalar recalculates yesterday’s comparison from the latest data. Detecting revisions requires a prior local record. A reversal shows how much the result depends on the excluded day or address. Establishing the cause takes further research.', '',
  ]
  return lines.join('\n')
}

import data from '../examples/observations.json' with { type: 'json' }
import { range, day, formatDay } from './checks.mjs'
import { demoProjects as projects } from './projects.mjs'
import { analyse } from './report.mjs'

const dates = range(day(data.observedAt.slice(0,10), -1),28)
const rows = dates.map(date => ({date, checks:analyse(data,date,{},Object.keys(projects))}))
const all = rows.flatMap(row => row.checks)
const any = rows.filter(row => row.checks.some(r=>r.priority))
const ids = Object.keys(projects)
const baseline = dates.flatMap(date => analyse(data,date,{},ids,false)).filter(r=>r.priority)
const report = [
  '# 28-day replay · November 18–December 15, 2026', '',
  'This replay uses one snapshot taken at ' + data.observedAt + '. Figures available on each original date may have differed.',
  '', `Of ${all.length} checks, ${all.filter(r=>r.current.problem || r.previous.problem).length} lacked enough data for comparison. Nalar recorded ${all.filter(r=>r.transition).length} status changes and flagged **${all.filter(r=>r.priority).length} checks across ${any.length} days** for review.`,
  '', `The original rules flagged ${baseline.length} checks. After seeing Hylo’s December 11 spike, we added a rule that flags the first day a total rises by at least 100% and one day or creator accounts for at least 90% of it. We then replayed November 18–December 1. Its rolling windows share some data with December 2–15.`,
  '', 'Each cell shows the original percentage change → the adjusted change. **Bold** marks checks that merit review. Adjacent windows overlap.',
  '', '| Date (UTC) | ' + ids.map(id=>projects[id]).join(' | ') + ' |',
  '|---|' + '---:|'.repeat(ids.length),
  ...rows.map(({date,checks}) => '| ' + formatDay(date) + ' | ' + ids.map(id=>{
    const {current:c,priority} = checks.find(r=>r.current.id===id)
    if (c.raw == null || c.adjusted == null) return 'n/a'
    const metric = [c.raw,c.adjusted].map(n=>n.toLocaleString('en-US',{maximumFractionDigits:1})+'%').join(' → ')
    return priority ? '**'+metric+'**' : metric
  }).join(' | ')+' |'),
  '', 'A reversal counts when the original and adjusted changes point in opposite directions and both have a magnitude of at least 10%. Nalar flags the start, end, or change in direction of a reversal. It also flags a direct switch between a rise and a fall when both survive adjustment. Detecting source revisions requires two snapshots for the same date, so this replay excludes them.',
  '', 'These results measure how often Nalar flags a check in this sample. Accuracy, customer demand, and retention still need separate tests.', '',
]
process.stdout.write(report.join('\n'))

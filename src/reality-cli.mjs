import { pathToFileURL } from 'node:url'
import demo from '../examples/observations.json' with { type: 'json' }
import { day, formatDay, projects } from './checks.mjs'
import { reality, renderReality } from './reality.mjs'
import { collect } from './sources.mjs'

const lastDemoDay = day(demo.observedAt.slice(0, 10), -1)
const help = `Nalar · Reality Check

node src/reality-cli.mjs [--demo | --live] [--date YYYY-MM-DD] [project ...]

  --demo   Use the offline sample data (default).
  --live   Fetch fresh data through the last complete UTC day.
  --date   Set the demo end date to ${formatDay(lastDemoDay)} (UTC) or earlier.
  --help   Show this help.

Choose one or more projects from ${Object.keys(projects).join(', ')}.
Omit the project names to check all of them.

Examples
  node src/reality-cli.mjs --date ${lastDemoDay} agenc hylo
  node src/reality-cli.mjs --live orca raydium

Exit codes
  0  Complete report
  1  Invalid arguments
  2  Insufficient evidence
`

function parse(args) {
  let mode, date
  const ids = new Set()
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--demo' || arg === '--live') {
      if (mode) throw new Error('Specify only one mode, either --demo or --live.')
      mode = arg
    } else if (arg === '--date') {
      if (date) throw new Error('Use --date only once.')
      date = args[++i]
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || day(date) !== date) {
        throw new Error('Enter a valid date in YYYY-MM-DD format.')
      }
    } else if (Object.hasOwn(projects, arg)) {
      ids.add(arg)
    } else {
      throw new Error(arg.startsWith('-') ? 'Unknown option.' : 'Unsupported project.')
    }
  }
  if (date && mode === '--live') throw new Error('The --date option is only available in demo mode.')
  if (date && date > lastDemoDay) throw new Error(`The latest demo date is ${formatDay(lastDemoDay)} (UTC).`)
  return { live: mode === '--live', date, ids: ids.size ? [...ids] : Object.keys(projects) }
}

export async function runReality(args, collectData = collect) {
  if (args.includes('--help') || args.includes('-h')) return { code: 0, out: help }
  let options
  try {
    options = parse(args)
  } catch (error) {
    return { code: 1, err: `${error.message}\n\n${help}` }
  }
  const { live, date, ids } = options
  let data = demo
  if (live) {
    try {
      data = await collectData()
    } catch {
      return { code: 2, err: 'Could not fetch live data. Try again or use --demo.\n' }
    }
  }
  const end = date ?? day(data.observedAt.slice(0, 10), -1)
  const items = ids.map(id => reality(data, id, end))
  const out = renderReality(items) + (live ? '\n_Live data._\n' : '\n_Demo data from examples/observations.json._\n')
  const errors = data.errors.filter(error => items.some(item => error.startsWith(item.name + ' — ')))
  return {
    code: items.some(item => item.verdict === 'insufficient') ? 2 : 0,
    out,
    err: errors.length ? errors.join('\n') + '\n' : '',
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { code, out, err } = await runReality(process.argv.slice(2))
  if (out) process.stdout.write(out)
  if (err) process.stderr.write(err)
  process.exitCode = code
}

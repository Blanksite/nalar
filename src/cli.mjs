import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { collect } from './sources.mjs'
import { day } from './checks.mjs'
import { projects, demoProjects } from './projects.mjs'
import { analyse, render } from './report.mjs'

const root = fileURLToPath(new URL('../',import.meta.url))
const history = join(root,'.nalar','history')
const [mode,...args] = process.argv.slice(2)
const available = mode === '--demo' ? demoProjects : projects
const ids = args.length ? [...new Set(args)] : Object.keys(available)
if (!['--live','--demo'].includes(mode) || ids.some(id => !Object.hasOwn(available,id))) {
  console.error('Run `npm run demo` for sample data or `npm run brief -- agenc hylo` for a live report.')
  process.exit(1)
}

const demo = mode === '--demo'
const data = demo ? JSON.parse(await readFile(join(root,'examples','observations.json'),'utf8')) : await collect({ids})
const end = day(data.observedAt.slice(0,10), -1)
const saved = {}
const archive = {}
if (!demo) {
  await mkdir(history, {recursive:true})
  const files = (await readdir(history)).filter(n=>n.endsWith('.json') &&
    [day(end,-1),end].includes(n.slice(0,10))).sort().reverse()
  for (const file of files) {
    const record = JSON.parse(await readFile(join(history,file),'utf8'))
    for (const row of record.results) {
      const c = row.current
      if (!c.problem && ids.includes(c.id) && !saved[c.id]) saved[c.id] = c
      if (!c.problem && ids.includes(c.id) && c.end === day(end,-1) && !archive[c.id]) archive[c.id] = c
    }
    if (Object.keys(archive).length === ids.length) break
  }
}

const results = analyse(data,end,saved,ids,true,archive)
const report = render(data,end,results,demo)
process.stdout.write(report)
if (!demo) {
  const stem = join(history,end + '_' + data.observedAt.replaceAll(':','-'))
  await writeFile(stem + '.json',JSON.stringify({data,results},null,2)+'\n',{flag:'wx'})
  await writeFile(stem + '.md',report,{flag:'wx'})
  console.error('Saved the report to ' + stem + '.md')
  if (results.some(r=>r.current.problem)) process.exitCode = 2
}

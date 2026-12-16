import { pathToFileURL } from 'node:url'
import demo from '../examples/observations.json' with { type: 'json' }
import { day, projects } from './checks.mjs'
import { reality, renderReality } from './reality.mjs'
import { collect } from './sources.mjs'

const lastDemoDay = day(demo.observedAt.slice(0, 10), -1)
const help = `Nalar · Uji klaim

node src/reality-cli.mjs [--demo | --live] [--date YYYY-MM-DD] [proyek ...]

  --demo   Baca data contoh tanpa internet. Ini mode bawaan.
  --live   Ambil data terbaru hingga hari UTC terakhir yang sudah selesai.
  --date   Pilih hari terakhir untuk demo, paling akhir ${lastDemoDay} (UTC).
  --help   Tampilkan bantuan ini.

Pilih satu atau beberapa proyek dari ${Object.keys(projects).join(', ')}.
Tanpa pilihan proyek, Nalar memeriksa semuanya.

Contoh
  node src/reality-cli.mjs --date ${lastDemoDay} agenc hylo
  node src/reality-cli.mjs --live orca raydium

Kode keluar 0 untuk laporan lengkap, 1 untuk argumen keliru, 2 untuk bukti yang belum cukup.
`

function parse(args) {
  let mode, date
  const ids = new Set()
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--demo' || arg === '--live') {
      if (mode) throw new Error('Pilih satu mode saja, --demo atau --live.')
      mode = arg
    } else if (arg === '--date') {
      if (date) throw new Error('Berikan --date sekali saja.')
      date = args[++i]
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || day(date) !== date) {
        throw new Error('Gunakan tanggal kalender yang valid dalam format YYYY-MM-DD.')
      }
    } else if (Object.hasOwn(projects, arg)) {
      ids.add(arg)
    } else {
      throw new Error(arg.startsWith('-') ? 'Opsi tidak dikenali.' : 'Proyek tidak didukung.')
    }
  }
  if (date && mode === '--live') throw new Error('--date hanya tersedia untuk demo.')
  if (date && date > lastDemoDay) throw new Error(`Tanggal terakhir untuk demo adalah ${lastDemoDay} UTC.`)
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
      return { code: 2, err: 'Data terbaru gagal diambil. Coba lagi atau gunakan --demo.\n' }
    }
  }
  const end = date ?? day(data.observedAt.slice(0, 10), -1)
  const items = ids.map(id => reality(data, id, end))
  const out = renderReality(items) + (live ? '\n_Data langsung._\n' : '\n_Data demo dari examples/observations.json._\n')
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

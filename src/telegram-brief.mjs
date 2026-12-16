import { day, formatDay, projects } from './checks.mjs'

const archive = 'https://github.com/Blanksite/nalar/blob/nalar-reports/daily/'
const commitments = new Map([
  ['Solana · Votor activation on mainnet', 'Votor'],
  ['Solana · Rotor to replace Turbine', 'Rotor'],
  ['Solana · Post-quantum asset protection', 'Perlindungan aset pascakuantum'],
])
const changes = new Map([
  ['Status', 'status'], ['Deadline', 'tenggat'], ['Reviewed evidence', 'bukti yang ditinjau'],
  ['Sources', 'sumber'], ['PR', 'PR'], ['Release', 'rilis'], ['Program', 'program'],
  ['Activity sample', 'sampel aktivitas'], ['Release mention', 'penyebutan di catatan rilis'],
])
const dateID = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const localDay = date => dateID.format(new Date(date))
const validDay = date => typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) && day(date) === date

function requireData(condition) {
  if (!condition) throw new Error('Invalid or incomplete Nalar daily brief.')
}

// Only use the monitor's typed cells. No URLs, error messages, prose or other
// untrusted Markdown from the archive are forwarded to Telegram.
function rows(section, columns) {
  const lines = section.split('\n').filter(line => line.startsWith('| ['))
  return lines.map(line => {
    const cells = line.slice(2, -2).split(' | ').map(cell => cell.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'))
    requireData(line.endsWith(' |') && cells.length === columns)
    return cells
  })
}

function percent(value) {
  if (value === 'N/A') return '—'
  requireData(value?.length <= 30 && /^[+-]?\d{1,3}(?:,\d{3})*(?:\.\d+)?%$/.test(value))
  return value.replace(/[,.]/g, c => c === ',' ? '.' : ',')
}

function projectInfo([name, through, values, prior, share, breadth, verdict], cutoff, signals) {
  requireData(!/[@:\/]/.test(name) && (Object.values(projects).includes(name) || /^[A-Za-z0-9][A-Za-z0-9 -]{0,39}$/.test(name)))
  if (verdict === 'Unavailable') {
    return { text: '• ' + name + ' — data tidak tersedia', unavailable: true, priority: -2, impact: 0 }
  }
  const late = through.endsWith(' (late)')
  const date = through.replace(/ \(late\)$/, '')
  const utc = Date.parse(date + ' UTC')
  requireData(Number.isFinite(utc) && formatDay(utc) === date &&
    (late ? utc < Date.parse(cutoff) : date === formatDay(cutoff)))
  const pair = values.split(' → ')
  requireData(pair.length === 2)
  const [raw, adjusted] = pair.map(percent)
  const [a, b] = pair.map(value => value === 'N/A' ? null : Number(value.replace(/[%,]/g, '')))
  const comparable = a != null && b != null
  const reversal = comparable && a * b < 0
  const fragile = verdict === 'Fragile claim'
  const impact = comparable ? Math.max(Math.abs(a), Math.abs(b), Math.abs(a - b)) : -1
  const signal = signals.get(name) ?? ''
  const revision = /^(Earlier|Data) revision/.test(signal)
  const changed = /Review the change|The total at least doubled/.test(signal)
  const priority = late ? -1 : revision || changed ? 3 : fragile && reversal ? 2 : fragile ? 1 : 0
  let text = '• ' + name + ' ' + raw + ' → ' + adjusted
  if (revision) text += ' · data direvisi'
  else if (changed) text += ' · sinyal berubah'
  if (late) text += ' (terlambat, hingga ' + localDay(utc) + ' UTC)'
  if (verdict === 'Zero baseline') text += ' (nilai pembanding nol)'
  else if (fragile) {
    text += reversal ? ' · arah berbalik' : ' · tren rapuh'
    const market = name === 'AgenC'
    const part = percent(share.replace(market ? /^Top creator share / : /^Peak day share /, ''))
    if (market) {
      const counts = breadth.match(/^Other creators’ tasks ([\d,]{1,12}) → ([\d,]{1,12})$/)
      requireData(counts)
      text += part === '—' ? '\n  Nilai tugas periode ini nol.' : '\n  Satu alamat menyumbang ' + part + ' nilai tugas.'
      text += ' Jumlah tugas dari alamat lain ' +
        counts[1].replaceAll(',', '.') + ' → ' + counts[2].replaceAll(',', '.') + '.'
    } else {
      const days = breadth.match(/^Days matching trend ([0-6]) of 6$/)
      requireData(days)
      text += part === '—' ? '\n  Total biaya pekan ini nol.' : '\n  Satu hari menyumbang ' + part + ' biaya.'
      text += ' ' + days[1] + ' dari 6 hari lain searah.'
    }
  } else requireData(verdict === 'Holds up' || verdict === 'Small change')
  if (prior === 'Unavailable') text += '\n  Perbandingan hari sebelumnya tidak tersedia.'
  if (prior.endsWith(' (saved)')) text += '\n  Pembanding hari sebelumnya dari arsip.'
  return { name, text, late, impact, priority }
}

function promiseLine([title, target, deadline, delta, coverage], index) {
  const name = commitments.get(title) ?? 'Komitmen ' + (index + 1)
  const [stage, status, proof] = target.split(' · ')
  const due = deadline === 'Unspecified' ? '' : deadline
  requireData(!due || validDay(due))
  const limit = due ? ' ' + localDay(due) + ' UTC' : ''
  let text = '• ' + name + ' — '
  if (status === 'Automatic match') {
    requireData(validDay(proof))
    text += 'sumber resmi cocok saat diperiksa pada ' + localDay(proof)
  } else if (status === 'Evidence recorded' || status === 'Evidence after deadline') {
    requireData(validDay(proof))
    text += 'bukti ' + (stage === 'Mainnet' ? 'mainnet ' : '') + localDay(proof) + ' sudah ditinjau'
    if (status === 'Evidence after deadline') text += ', setelah tenggat' + limit
  } else if (status === 'Overdue') text += 'lewat tenggat' + limit + ', belum ada bukti yang ditinjau'
  else if (status === 'Due today') text += 'jatuh tempo hari ini,' + limit
  else {
    requireData(status === 'Monitoring')
    text += 'masih dipantau' + (due ? ', tenggat' + limit : '')
  }
  if (delta !== '—' && delta !== 'Baseline') {
    const updates = delta.split(', ').map(key => changes.get(key))
    requireData(updates.every(Boolean))
    text += '. Perubahan dalam 24 jam meliputi ' + updates.join(', ')
  }
  if (coverage.includes('cached')) text += '. Temuan lama belum bisa dicek ulang'
  else if (/unconfirmed|Check unavailable/.test(coverage)) text += '. Pemeriksaan sumber belum lengkap'
  else if (coverage.includes(' lead · ') && !delta.includes('Release mention')) text += '. Ada petunjuk di catatan rilis'
  return text + '.'
}

export function telegramBrief({ date, markdown, scan }) {
  requireData(validDay(date) && typeof markdown === 'string' && markdown.length > 0)
  const body = markdown.replaceAll('\r\n', '\n').trim()
  const checked = body.match(/^Checked (.+?) at ((?:[01]\d|2[0-3]):[0-5]\d) WIB \(Asia\/Jakarta\)\. (.*)$/m)
  if (scan !== undefined) requireData(typeof scan === 'string' && /^[a-f0-9]{40}$/.test(scan))
  const header = scan ? '# Nalar · Latest scan' : '# Nalar · Daily brief · ' + formatDay(date)
  if (!body.startsWith(header + '\n') || checked?.[1] !== formatDay(date)) {
    throw new Error('Nalar daily brief date or header mismatch.')
  }
  const cutoff = day(date, -1)
  const [, reality, promises] = body.split(/^## (?:Reality Check|Promise Tracker)$/m)
  requireData(reality?.includes('Last full UTC day was ' + formatDay(cutoff) + '.') && promises)
  const metrics = rows(reality, 7)
  const tracker = rows(promises, 5)
  const declared = body.match(/^\*\*Reality Check\*\* · (\d+)\/(\d+) current,/m)
  const tracked = body.match(/^\*\*Promise Tracker\*\* · .*?(\d+) promises tracked/m)
  requireData(metrics.length && tracker.length && new Set(metrics.map(row => row[0])).size === metrics.length)
  if (tracked) requireData(tracker.length === Number(tracked[1]))
  const signals = new Map(Array.from(reality.matchAll(/^- \*\*(.+?)\*\* · (.*)$/gm), m => [m[1], m[2]]))
  const items = metrics.map(row => projectInfo(row, cutoff, signals))
  const late = items.filter(item => item.late).length
  const unavailable = items.filter(item => item.unavailable).length
  const current = items.length - late - unavailable
  if (declared) requireData(current === Number(declared[1]) && items.length === Number(declared[2]))
  const partial = checked[3].includes('Partial coverage') || late || unavailable ||
    tracker.some(row => /cached|unconfirmed|Check unavailable/.test(row[4]))
  const featured = items.length <= 6 ? items :
    items.sort((a, b) => b.priority - a.priority || b.impact - a.impact).slice(0, 6)
  const method = []
  if (featured.some(row => row.name === 'AgenC')) method.push('Nilai tugas AgenC dihitung ulang tanpa alamat penyumbang terbesar di kedua periode 30 hari.')
  if (featured.some(row => row.name && row.name !== 'AgenC')) method.push('Biaya mingguan dihitung ulang tanpa hari puncak dan hari yang sama sepekan sebelumnya.')
  const initial = tracker.every(row => row[3] === 'Baseline')
  const unchanged = tracker.every(row => row[3] === '—')
  const lines = [
    'Nalar · ' + localDay(date) + ' · ' + checked[2].replace(':', '.') + ' WIB',
    current + '/' + items.length + ' proyek hingga ' + localDay(cutoff) + ' UTC.',
    ...(partial ? ['Cakupan terbatas.' + (late ? ' ' + late + ' terlambat.' : '') +
      (unavailable ? ' ' + unavailable + ' tidak tersedia.' : '')] : []),
    '', method.length ? 'Perubahan awal → setelah penyesuaian' : 'Ketersediaan data',
    ...featured.map(item => item.text),
    ...(method.length ? ['', method.join(' ')] : []),
    '', 'Janji Solana' + (initial ? ' · catatan awal' : unchanged ? ' · tak ada perubahan terpantau dalam 24 jam' : ''),
    ...tracker.map(promiseLine),
    'Catatan rilis hanya memberi petunjuk. Aktivasi perlu bukti yang sudah ditinjau.',
    '', items.length > featured.length ? 'Semua proyek dan sumber' : 'Laporan lengkap', scan ? 'https://github.com/Blanksite/nalar/blob/' + scan + '/latest.md' : archive + date + '.md',
  ]
  const text = lines.join('\n')
  requireData(text.length < 3800)
  return text
}

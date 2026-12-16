import data from '../examples/observations.json' with { type: 'json' }
import { range, day, projects } from './checks.mjs'
import { analyse } from './report.mjs'

const dates = range(day(data.observedAt.slice(0,10), -1),28)
const rows = dates.map(date => ({date, checks:analyse(data,date)}))
const all = rows.flatMap(row => row.checks)
const any = rows.filter(row => row.checks.some(r=>r.priority))
const ids = Object.keys(projects)
const baseline = dates.flatMap(date => analyse(data,date,{},ids,false)).filter(r=>r.priority)
const report = [
  '# Simulasi 28 hari · 18 November–15 Desember 2026', '',
  'Simulasi memakai satu salinan data yang diambil ' + data.observedAt + '. Angka yang benar-benar tersedia pada tanggal lampau mungkin berbeda.',
  '', `Dari ${all.length} pemeriksaan, ${all.filter(r=>r.current.problem || r.previous.problem).length} tidak bisa dibandingkan. Ada ${all.filter(r=>r.transition).length} perubahan label. Setelah disaring, ${all.filter(r=>r.priority).length} pemeriksaan masuk prioritas pada ${any.length} hari berbeda.`,
  '', `Aturan awal menghasilkan ${baseline.length} prioritas. Aturan tambahan menandai hari pertama ketika kenaikan mencapai 100% dan satu komponen menyumbang minimal 90%. Aturan ini ditambahkan setelah melihat kasus Hylo pada 11 Desember. Periode 18 November–1 Desember dihitung setelah aturan ditetapkan. Periode ini tetap memakai sebagian data yang sama dengan periode 2–15 Desember.`,
  '', 'Angka di setiap sel adalah persentase perubahan awal → setelah uji. Tanda tebal berarti perlu ditinjau. Periode berdekatan saling tumpang tindih.',
  '', '| Tanggal UTC | ' + ids.map(id=>projects[id]).join(' | ') + ' |',
  '|---|' + '---:|'.repeat(ids.length),
  ...rows.map(({date,checks}) => '| ' + date + ' | ' + ids.map(id=>{
    const {current:c,priority} = checks.find(r=>r.current.id===id)
    if (c.raw == null || c.adjusted == null) return 'n/a'
    const metric = [c.raw,c.adjusted].map(n=>n.toLocaleString('id-ID',{maximumFractionDigits:1})+'%').join(' → ')
    return priority ? '**'+metric+'**' : metric
  }).join(' | ')+' |'),
  '', 'Prioritas muncul saat pembalikan yang melebihi atau sama dengan 10% di kedua pengukuran mulai atau berhenti, arahnya berganti, atau kenaikan yang bertahan langsung menjadi penurunan yang bertahan dan sebaliknya. Koreksi sumber memerlukan dua salinan untuk tanggal yang sama dan tidak disimulasikan.',
  '', 'Ini mengukur frekuensi keluaran pada sampel terpilih. Akurasi, minat pelanggan, dan retensi perlu diuji terpisah.', '',
]
process.stdout.write(report.join('\n'))

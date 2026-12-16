import { compare, day, projects } from './checks.mjs'

const num = (x, digits = 1) => x.toLocaleString('id-ID', { maximumFractionDigits: digits })
const pct = x => x == null ? 'n/a' : `${x > 0 ? '+' : ''}${num(x)}%`
const share = x => x == null ? 'n/a' : `${num(x)}%`
const money = (c, x) => c.id === 'agenc' ? `${num(x, 5)} SOL` : `US$${num(x, 2)}`
const concept = c => c.id === 'agenc' ? 'nilai tugas selesai' : 'biaya protokol di Solana'
const signal = c => c.status === 'arah berbalik' ? (c.raw > 0 ? 'kenaikan berbalik' : 'penurunan berbalik') : c.status
const metric = c => `${pct(c.raw)} → ${pct(c.adjusted)}`

export function analyse(data, end, saved = {}, ids = Object.keys(projects), guard = true, archive = {}) {
  return ids.map(id => {
    const info = compare(data, id, end, saved[id])
    const { current: c, previous: p, correction } = info
    const reversal = c.status === 'arah berbalik' && Math.abs(c.raw) >= 10 && Math.abs(c.adjusted) >= 10
    const wasReversal = p.status === 'arah berbalik' && Math.abs(p.raw) >= 10 && Math.abs(p.adjusted) >= 10
    const material = !c.problem && !p.problem &&
      (reversal !== wasReversal || (reversal && signal(c) !== signal(p)) ||
       (['naik setelah uji','turun setelah uji'].includes(c.status) &&
        ['naik setelah uji','turun setelah uji'].includes(p.status) && c.status !== p.status))
    const concentrated = row => row.raw >= 100 && row.share >= 90
    // Keep a spectacular one-day spike visible even when the adjusted change
    // is small. Only the first day crossing both limits gets this flag.
    const spike = guard && !p.problem && concentrated(c) && !concentrated(p)
    const flag = correction ? 'Koreksi data' : spike ? 'Lonjakan terkonsentrasi' : material ? 'Tinjau ulang' : c.problem ? 'Belum lengkap' :
      p.problem ? 'Tanpa pembanding' : 'Pantau'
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
  if (c.problem) return `${c.name} belum bisa dinilai. ${c.problem}`
  if (c.raw == null || c.adjusted == null) return 'Basis pembanding nol. Tahan kesimpulan berbasis persentase.'
  const test = c.id === 'agenc' ? 'tanpa alamat pembuat terbesar periode terbaru di kedua periode' :
    `tanpa ${c.peakDate} dan hari pembanding ${c.pairedDate}`
  const change = x => x === 0 ? 'tetap' : `${x > 0 ? 'naik' : 'turun'} ${num(Math.abs(x))}%`
  return `Hingga ${c.end}, ${concept(c)} untuk ${c.name} ${change(c.raw)}. Jika dihitung ${test}, nilainya ${change(c.adjusted)}.`
}

function detail({current: c, previous: p, flag, correction, review}) {
  const lines = [`### ${c.name} · ${flag}`, '']
  if (correction) {
    const { saved, refreshed } = correction
    lines.push(`**Koreksi untuk ${saved.end}**. Hasil tersimpan ${metric(saved)}. Dengan data yang sekarang tersedia untuk tanggal yang sama, hasilnya ${metric(refreshed)}. Angka dibulatkan. Periksa berkas JSON untuk perubahan komponen.`, '')
  }
  if (c.problem) return [...lines, c.problem, '', `[Periksa sumber](${c.url})`]
  lines.push('> ' + draft(c), '')
  if (!p.problem) lines.push(`- Kemarin (${p.end}) **${signal(p)}** dengan ${metric(p)}. Kini **${signal(c)}**.`)
  if (review) {
    const note = review.recorded ? 'catatan tersimpan' : 'rekonstruksi'
    const result = review.threshold === 0 ? 'sudah tertutup oleh periode sebelumnya' :
      review.reached ? 'tercapai' : 'belum tercapai'
    lines.push(`- Ambang kemarin (${note}) ${money(c,review.threshold)}. Nilai pada ${c.end} sebesar ${money(c,c.latest)}. Ambang ${result}.`)
  }
  lines.push(`- Nilai awal ${money(c,c.before)} → ${money(c,c.after)}. Setelah uji ${money(c,c.adjustedBefore)} → ${money(c,c.adjustedAfter)}.`)
  if (c.id === 'agenc') {
    lines.push(`- Alamat terbesar menyumbang ${share(c.share)} dari nilai terkini (${c.topCount} dari ${c.count} tugas). Nilai alamat itu ${money(c,c.priorTop)} → ${money(c,c.top)}.`,
      `- Tugas ${c.priorCount} → ${c.count}. Alamat pembuat ${c.priorCreators} → ${c.creators}. Ada ${c.returning} alamat yang muncul di kedua periode.`,
      '- Periksa lagi apakah alamat lain kembali. Satu alamat belum tentu mewakili satu pelanggan. Aktivitas internal mungkin ikut terhitung.')
  } else {
    lines.push(`- Puncak ${c.peakDate} menyumbang ${share(c.share)} (${money(c,c.peak)}). Hari yang sama seminggu sebelumnya bernilai ${money(c,c.matched)}.`,
      `- Periksa kembali saat puncak keluar dari periode terkini pada ${day(c.peakDate,7)}. Biaya tidak mengukur jumlah pengguna unik.`)
  }
  lines.push('', `[Sumber](${c.url}) · ${c.prior} s.d. ${day(c.start,-1)} dibanding ${c.start} s.d. ${c.end} (UTC).`)
  return lines
}

export function render(data, end, results, demo = false) {
  const important = results.filter(r => r.priority)
  const lines = [
    `# Nalar · ${end}`, '',
    demo ? '**Pemutaran ulang data contoh.**' : '**Pemeriksaan data publik.**',
    `Data diambil ${data.observedAt}. Batas hari memakai UTC.`, '',
    '## Apa yang perlu ditinjau sebelum terbit?', '',
    ...(!important.length ? [results.every(r => r.current.problem || r.previous.problem)
      ? 'Bukti belum cukup untuk membandingkan dua hari. Periksa ketersediaan sumber.'
      : 'Tidak ada perubahan prioritas baru pada perbandingan lengkap. Kesimpulan yang masih sensitif ditandai di tabel.'] :
      important.map(r => `- **${r.current.name}** · ${r.flag}. ${draft(r.current)}`)), '',
    '| Proyek | Perubahan awal | Setelah uji | Status |', '|---|---:|---:|---|',
    ...results.map(({current:c}) => `| [${c.name}](${c.url}) | ${pct(c.raw)} | ${pct(c.adjusted)} | ${c.problem ? 'Belum lengkap' : signal(c)} |`),
    '', 'Uji AgenC mengecualikan alamat pembuat tugas terbesar pada periode terkini dari kedua periode 30 hari. Uji biaya mengecualikan hari puncak terkini dan hari yang sama seminggu sebelumnya dari dua periode 7 hari.',
    '', '## Angka yang perlu dicek berikutnya', '',
    `Berapa nilai harian minimum pada ${day(end,1)} agar total bergulir menyamai atau melampaui periode pembanding berikutnya? Ini hitungan aritmetika dari data yang tersedia. Revisi sumber dapat mengubah hasil.`, '',
    '| Proyek | Nilai yang masih masuk | Pembanding berikutnya | Minimum hari berikutnya |',
    '|---|---:|---:|---:|',
    ...results.map(({current:c}) => c.problem ? `| ${c.name} | — | — | Data kurang |` :
      `| ${c.name} | ${money(c,c.carried)} | ${money(c,c.nextBase)} | ${c.nextNeeded === 0 ? 'Sudah tercakup' : money(c,c.nextNeeded)} |`),
    '', '## Bukti dan draf pembaruan', '',
    ...results.flatMap(r => [...detail(r),'']),
    ...data.errors.filter(s=>results.some(r=>s.startsWith(r.current.name))).map(s => `- Sumber tidak tersedia. ${s}`),
    '', 'Perbandingan kemarin dihitung ulang dari data saat ini. Koreksi memerlukan catatan lokal sebelumnya. Perubahan arah setelah pengecualian menunjukkan sensitivitas. Penyebabnya perlu diteliti terpisah.', '',
  ]
  return lines.join('\n')
}

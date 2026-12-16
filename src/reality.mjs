import { check, day, range } from './checks.mjs'

const labels = {
  fragile: 'Klaim rapuh', holds: 'Lolos uji', flat: 'Perubahan kecil', insufficient: 'Bukti belum cukup',
}
const number = (x, digits = 1) => x.toLocaleString('id-ID', { maximumFractionDigits: digits })
const money = (x, unit) => unit === 'SOL' ? `${number(x, 9)} SOL` : `US$${number(x, 2)}`
const percent = x => x == null ? 'Tak terukur' : `${x > 0 ? '+' : ''}${number(x)}%`
const change = x => x === 0 ? 'tetap' : `${x > 0 ? 'naik' : 'turun'} ${number(Math.abs(x))}%`
const share = x => x == null ? 'Tanpa nilai' : number(x) + '%'
const pair = (before, after, unit) => `${money(before, unit)} → ${money(after, unit)}`
const isDay = date => typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) && day(date) === date

function fees(points, c, direction) {
  const daily = new Map(points.map(row => [row.date, row.usd]))
  const series = range(c.end, 14).map(date => ({ date, value: daily.get(date) }))
  const rest = series.slice(7).filter(row => row.date !== c.peakDate)
  const matching = rest.filter(row => Math.sign(row.value - daily.get(day(row.date, -7))) === direction).length
  const median = rows => rows.map(row => row.value).sort((a, b) => a - b)[3]
  const movement = direction > 0 ? 'lebih tinggi' : direction < 0 ? 'lebih rendah' : 'sama'
  const breadth = `${matching} dari 6 hari lainnya ${movement} dibanding hari yang sama seminggu sebelumnya.`
  return {
    series, broad: matching >= 4, breadth,
    excluded: `Tanpa ${c.peakDate} dan ${c.pairedDate}`,
    concentration: {
      label: 'Porsi hari puncak', value: share(c.share),
      note: c.share == null ? 'Total biaya minggu ini nol.' : `${money(c.peak, 'USD')} pada ${c.peakDate}.`,
    },
    spread: {
      label: direction === 0 ? 'Hari tanpa perubahan' : 'Hari searah di luar puncak', value: `${matching} dari 6`,
      note: `Median biaya harian selama tiap pekan penuh ${pair(median(series.slice(0, 7)), median(series.slice(7)), 'USD')}.`,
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
  const breadth = prior === current ? `Jumlah tugas dari alamat lain tetap ${number(current)}.` :
    `Jumlah tugas dari alamat lain berubah dari ${number(prior)} menjadi ${number(current)}.`
  return {
    series: [...daily].map(([date, value]) => ({ date, value: Number(value) / 1e9 })),
    broad: direction * (current - prior) > 0, breadth,
    excluded: 'Tanpa alamat pembuat terbesar periode terbaru di kedua periode',
    concentration: {
      label: 'Porsi alamat terbesar', value: share(c.share),
      note: c.share == null ? 'Total nilai tugas periode terbaru nol.' :
        `${money(c.top, 'SOL')} dari ${c.topCount} tugas. Alamat yang sama sebelumnya menyumbang ${money(c.priorTop, 'SOL')}.`,
    },
    spread: {
      label: 'Tugas dari alamat lain', value: `${prior} → ${current}`,
      note: `Seluruh tugas ${c.priorCount} → ${c.count}. Alamat pembuat ${c.priorCreators} → ${c.creators}. Sebanyak ${c.returning} alamat muncul di kedua periode.`,
    },
  }
}

/** A directional claim is supported only when both the value and breadth tests agree. */
export function reality(data, id, end) {
  if (!isDay(end)) throw new Error('Tanggal akhir harus valid dengan format YYYY-MM-DD.')
  const market = id === 'agenc'
  const unit = market ? 'SOL' : 'USD'
  const subject = market ? 'Nilai tugas selesai' : 'Biaya mingguan'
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
    claim: market ? 'Nilai tugas AgenC berubah secara merata.' : `Biaya ${c.name} berubah konsisten sepanjang minggu.`,
    verdict: 'insufficient', headline: 'Bukti belum cukup untuk menilai klaim.',
    explanation: validTime ? c.problem : 'Waktu pengambilan data tidak tersedia.',
    caveat: market ? 'Hanya tugas SOL yang selesai dan terindeks. Satu alamat belum tentu mewakili satu pelanggan.' :
      'Biaya protokol di Solana tidak mengukur jumlah pengguna atau penyebab perubahan.',
    checks: [], series: [],
  }
  if (!validTime || c.problem) return item
  const direction = Math.sign(c.after - c.before)
  const test = market ? settlements(book, c, direction) : fees(points, c, direction)
  const verb = direction > 0 ? 'naik' : 'turun'
  if (direction) item.claim = market
    ? `Nilai tugas AgenC ${verb} dan jumlah tugas di luar pembuat terbesar ikut ${verb}.`
    : `Biaya ${c.name} ${verb} pada sebagian besar hari dibanding minggu sebelumnya.`
  item.series = test.series
  item.checks = [
    { label: market ? 'Perubahan 30 hari' : 'Perubahan 7 hari', value: percent(c.raw), note: pair(c.before, c.after, unit) },
    { label: market ? 'Tanpa alamat terbesar' : 'Tanpa hari puncak', value: percent(c.adjusted),
      note: `${test.excluded}. ${pair(c.adjustedBefore, c.adjustedAfter, unit)}.` },
    test.concentration, test.spread,
  ]
  if (c.raw == null || c.adjusted == null) {
    item.explanation = c.raw == null ? 'Total periode pembanding nol. Persentase perubahan tidak terdefinisi.' :
      'Setelah pengecualian, total periode pembanding nol. Perubahan kedua tidak bisa dihitung.'
    return item
  }
  const strong = direction * c.adjusted >= 10
  if (Math.abs(c.raw) < 10) {
    item.verdict = 'flat'
    item.headline = 'Perubahan awal di bawah ambang 10%.'
  } else if (!strong || !test.broad) {
    item.verdict = 'fragile'
    item.headline = direction * c.adjusted < 0 ? 'Arah perubahan berbalik setelah uji.' :
      !strong ? 'Perubahan menyusut ke bawah 10% setelah uji.' :
        market ? 'Jumlah tugas dari pembuat lain tidak searah.' : 'Kurang dari empat hari lain bergerak searah.'
  } else {
    item.verdict = 'holds'
    item.headline = `${subject} tetap ${verb} setelah diuji.`
  }
  item.explanation = `${subject} ${change(c.raw)}. ${test.excluded}, nilainya ${change(c.adjusted)}. ${test.breadth}`
  return item
}

export function renderReality(items) {
  const lines = ['# Nalar · Uji klaim', '',
    'Perubahan awal dan hasil uji harus searah dan masing-masing mencapai 10% atau lebih. Untuk biaya, minimal 4 dari 6 hari di luar puncak harus searah. Untuk AgenC, jumlah tugas dari alamat lain harus ikut bergerak searah.', '']
  for (const item of items) {
    lines.push(`## ${item.name} · ${labels[item.verdict]}`, '', `> ${item.claim}`, '',
      `**${item.headline}** ${item.explanation}`, '')
    for (const { label, value, note } of item.checks) lines.push(`- ${label} **${value}**. ${note}`)
    const dates = item.start
      ? `${item.prior} s.d. ${day(item.start, -1)} dibanding ${item.start} s.d. ${item.end}`
      : `Hingga ${item.end}`
    const asOf = item.observedAt ? ` Data diambil ${item.observedAt}.` : ''
    lines.push('', item.caveat, '', `[Sumber ${item.name}](${item.source}) · ${dates} (UTC).${asOf}`, '')
  }
  return lines.join('\n')
}

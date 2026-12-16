// All dates are inclusive calendar dates in UTC. The stress tests use the
// same weekday or the same pseudonymous creator on both sides of the comparison.
export const projects = { agenc: 'AgenC', hylo: 'Hylo', orca: 'Orca', raydium: 'Raydium' }
export const methodology = 'v1'
export const day = (date, offset = 0) =>
  new Date(Date.parse(date + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10)
export const range = (end, count) => Array.from({ length: count }, (_, i) => day(end, i - count + 1))
const sum = xs => xs.reduce((a, b) => a + b, 0)
const growth = (n, base) => base > 0 ? (n - base) * 100 / base : null

export function evaluate(before, after, adjustedBefore, adjustedAfter) {
  const raw = growth(after, before)
  const adjusted = growth(adjustedAfter, adjustedBefore)
  let status
  if (raw == null || adjusted == null) status = 'basis nol'
  else if ((raw > 0 && adjusted < 0) || (raw < 0 && adjusted > 0)) status = 'arah berbalik'
  else if (Math.abs(raw) < 10) status = 'perubahan kecil'
  else if (Math.abs(adjusted) < 10) status = 'melemah setelah uji'
  else status = raw > 0 ? 'naik setelah uji' : 'turun setelah uji'
  return { before, after, adjustedBefore, adjustedAfter, raw, adjusted, status }
}

function fees(points, end) {
  if (!points) return { problem: 'Sumber biaya tidak tersedia.' }
  const days = range(end, 14)
  const values = new Map(points.map(p => [p.date, p.usd]))
  const gaps = days.filter(d => !Number.isFinite(values.get(d)) || values.get(d) < 0)
  if (gaps.length) return { problem: `Biaya belum lengkap untuk ${gaps.length} hari, termasuk ${gaps[0]}.` }
  const amounts = days.map(d => values.get(d))
  const previous = amounts.slice(0, 7)
  const current = amounts.slice(7)
  const peak = Math.max(...current)
  const index = current.indexOf(peak)
  const before = sum(previous)
  const after = sum(current)
  const nextBase = before - previous[0] + current[0]
  const carried = after - current[0]
  return {
    ...evaluate(before, after, before - previous[index], after - peak),
    start: days[7], prior: days[0], peakDate: days[index + 7], pairedDate: days[index],
    peak, share: after > 0 ? peak / after * 100 : null,
    matched: previous[index], latest: current.at(-1), nextBase, carried,
    nextNeeded: Math.max(0, nextBase - carried),
  }
}

function market(book, end) {
  const prior = day(end, -59)
  const start = day(end, -29)
  if (!book || !book.from || book.from > prior) return { problem: 'Cakupan indeks kurang dari dua periode 30 hari.' }
  const select = (from, to) => book.rows.filter(r => r.date >= from && r.date <= to)
  const previous = select(prior, day(start, -1))
  const current = select(start, end)
  function totals(rows) {
    const map = new Map()
    for (const r of rows) map.set(r.creator, (map.get(r.creator) ?? 0n) + BigInt(r.lamports))
    return map
  }
  const old = totals(previous)
  const recent = totals(current)
  const ordered = [...recent.keys()].sort((a, b) => {
    if (recent.get(a) === recent.get(b)) return a < b ? -1 : a > b ? 1 : 0
    return recent.get(a) > recent.get(b) ? -1 : 1
  })
  const leader = ordered[0]
  const top = recent.get(leader) ?? 0n
  const amount = map => [...map.values()].reduce((a, b) => a + b, 0n)
  const before = amount(old)
  const after = amount(recent)
  const amountOn = (rows, date) => amount(totals(rows.filter(r => r.date === date)))
  const nextBase = before - amountOn(previous, prior) + amountOn(current, start)
  const carried = after - amountOn(current, start)
  // Only convert to decimal SOL for display and ratios after summing lamports.
  const sol = n => Number(n) / 1e9
  return {
    ...evaluate(sol(before), sol(after), sol(before - (old.get(leader) ?? 0n)), sol(after - top)),
    start, prior, share: after > 0n ? Number(top) / Number(after) * 100 : null,
    count: current.length, priorCount: previous.length, creators: recent.size, priorCreators: old.size,
    returning: ordered.filter(k => old.has(k)).length, topCount: current.filter(r => r.creator === leader).length,
    top: sol(top), priorTop: sol(old.get(leader) ?? 0n),
    latest: sol(amountOn(current, end)), nextBase: sol(nextBase), carried: sol(carried),
    nextNeeded: nextBase > carried ? sol(nextBase - carried) : 0,
  }
}

export function check(data, id, end) {
  if (!Object.hasOwn(projects, id)) throw new Error('Proyek tidak didukung.')
  const url = id === 'agenc' ? 'https://api.agenc.ag/api/settlements?limit=500' :
    `https://api.llama.fi/summary/fees/${id}?dataType=dailyFees`
  const base = { id, name: projects[id], url, end, methodology }
  if (end >= data.observedAt.slice(0, 10)) return { ...base, problem: 'Hari pengamatan belum selesai.' }
  const result = id === 'agenc' ? market(data.agenc, end) : fees(data.fees[id], end)
  return { ...base, ...result }
}

// Always distinguish a corrected input from a genuinely new daily window.
export function compare(data, id, end, saved = null) {
  const current = check(data, id, end)
  const previous = check(data, id, day(end, -1))
  const comparable = saved && saved.methodology === methodology && saved.id === id &&
    [previous.end, end].includes(saved.end) && !saved.problem
  const refreshed = comparable && (saved.end === end ? current : previous)
  const correction = comparable && !refreshed.problem &&
    ['status', 'before', 'after', 'adjustedBefore', 'adjustedAfter', 'count', 'creators', 'returning',
      'priorCreators', 'priorCount', 'peakDate', 'topCount', 'latest', 'nextNeeded',
      'carried', 'nextBase'].some(k => saved[k] !== refreshed[k])
  const transition = !current.problem && !previous.problem && previous.status !== current.status
  return { current, previous, transition, correction: correction ? { saved, refreshed } : null }
}

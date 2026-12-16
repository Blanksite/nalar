import assert from 'node:assert/strict'
import test from 'node:test'
import sample from '../examples/observations.json' with { type: 'json' }
import { runScan } from '../src/monitor.mjs'
import { scanPromises } from '../src/promise-monitor.mjs'
import { telegramBrief } from '../src/telegram-brief.mjs'

const date = '2026-12-16'
const render = markdown => telegramBrief({ date, markdown })
const report = 'https://github.com/Blanksite/nalar/blob/nalar-reports/daily/2026-12-16.md'

// Reproduce the original four-project, three-promise archive as the watchlist grows.
async function fixture({ data = sample, down = false, previous, releases = [] } = {}) {
  const result = await runScan({
    now: new Date(date + 'T01:04:00Z'), previous,
    gather: async ({ now }) => ({ ...data, observedAt: now.toISOString() }),
    discover: async () => ({state:{version:1,entries:[],feeds:{}},errors:[]}),
    watch: options => scanPromises({
      ...options, probe:async p=>({ result:down?'unavailable':p.proofs.length?'matched':'pending' }),
      inspect: async p => down ? { evidence: [], errors: ['private'] } : { evidence: p.proofs, errors: [] },
      fetchImpl: async () => down ? new Response('', { status: 503 }) : Response.json(releases),
    }),
  })
  const [before, after] = result.brief.split('## Promise Tracker')
  const selected = before.split('\n').filter(line => !line.startsWith('| [') || /^\| \[(AgenC|Hylo|Raydium|Orca)\]/.test(line))
  const current = selected.filter(line => line.startsWith('| [') && !/late|Unavailable \|$/.test(line)).length
  const original = after.split('\n').filter(line => !line.startsWith('| [') || line.startsWith('| [Solana · '))
  let markdown = selected.join('\n').replace(/\d+\/\d+ current,/, current + '/4 current,')
    .replace(/^\*\*Promise Tracker\*\* · .*$/m, '**Promise Tracker** · 3 promises tracked · 1 with reviewed evidence') +
    '## Promise Tracker' + original.join('\n')
  if (!down && current === 4) markdown = markdown.replace('**Partial coverage.** Check the source notes below.', 'All configured checks returned data.')
  return { markdown, full: result.brief, state: result.state }
}

test('the full public watchlist fits in a single summary without exposing source URLs', async () => {
  for (const down of [false, true]) {
    const { full } = await fixture({ down })
    const text = render(full)
    assert.ok(text.length < 3800)
    assert.deepEqual(text.match(/https?:\/\/\S+/g), [report])
  }
})

test('formats the four-project daily archive in Indonesian with Jakarta time and one dated link', async () => {
  const { markdown } = await fixture()
  const text = render(markdown.replaceAll('\n', '\r\n'))
  assert.match(text, /^Nalar · 16 Des 2026 · 08\.04 WIB\n4\/4 proyek hingga 15 Des 2026 UTC\./)
  assert.match(text, /AgenC \+79,3% → -82,4% · arah berbalik\n.*90,2%.*204 → 13/)
  assert.match(text, /Hylo \+2\.792,1% → -68,5%.*\n.*99,2%.*1 dari 6/)
  assert.match(text, /Orca -56,6% → -62,4%/)
  assert.match(text, /Raydium -34,4% → -35,3%/)
  assert.match(text, /Votor.*bukti mainnet 21 Okt 2026 sudah ditinjau/)
  assert.match(text, /Rotor.*masih dipantau/)
  assert.match(text, /tenggat 31 Mar 2027 UTC/)
  assert.doesNotMatch(text, /@|[|#*\[\]]|Cakupan terbatas|undefined|NaN/)
  assert.deepEqual(text.match(/https?:\/\/\S+/g), [report])
  assert.ok(text.length < 1200)
})

test('labels missing and late sources, including unreachable evidence feeds, without inventing figures', async () => {
  const data = structuredClone(sample)
  data.fees.hylo.pop()
  delete data.fees.orca
  const { markdown } = await fixture({ data, down: true })
  const text = render(markdown)
  assert.match(text, /2\/4 proyek.*\nCakupan terbatas.*1 terlambat.*1 tidak tersedia/)
  assert.match(text, /Hylo.*terlambat, hingga 14 Des 2026 UTC/)
  assert.match(text, /Orca — data tidak tersedia/)
  assert.match(text, /Votor.*sudah ditinjau.*Pemeriksaan sumber belum lengkap/)
  assert.doesNotMatch(text, /private|-56,6%/)
  const outage = render((await fixture({ data: { fees: {}, agenc: null } })).markdown)
  assert.match(outage, /0\/4 proyek.*\nCakupan terbatas.*4 tidak tersedia/)
  assert.doesNotMatch(outage, /[+-]?\d+%/)
})

test('shows changed release leads and deadlines without counting leads as reviewed evidence', async () => {
  const { state } = await fixture()
  const previous = { ...state, lastBrief: null }
  const releases = [{ draft: false, tag_name: 'v4.4.0', prerelease: false,
    published_at: '2026-12-15T11:00:00Z', name: 'Rotor preview', body: '@private https://example.com/' }]
  const { markdown } = await fixture({ previous, releases })
  const text = render(markdown.replace('Monitoring | 2027-03-31 | —', 'Overdue | 2026-12-14 | Status'))
  assert.match(text, /Rotor.*masih dipantau.*penyebutan di catatan rilis/)
  assert.match(text, /pascakuantum.*lewat tenggat 14 Des 2026 UTC.*24 jam.*status/)
  assert.match(text, /Catatan rilis hanya memberi petunjuk/)
  assert.doesNotMatch(text, /Rotor.*sudah ditinjau|@|example\.com/)
})

test('keeps zero baselines undefined and distinguishes late evidence from pending deadlines', async () => {
  const data = structuredClone(sample)
  data.agenc.rows = []
  const { markdown } = await fixture({ data })
  const text = render(markdown.replace('Evidence recorded', 'Evidence after deadline')
    .replace('2026-10-21 | Unspecified', '2026-10-21 | 2026-10-20')
    .replace('Monitoring | 2027-03-31', 'Due today | 2026-12-16'))
  assert.match(text, /AgenC — → — \(nilai pembanding nol\)/)
  assert.match(text, /Votor.*bukti mainnet 21 Okt 2026.*setelah tenggat 20 Okt 2026 UTC/)
  assert.match(text, /pascakuantum.*jatuh tempo hari ini, 16 Des 2026 UTC/)
  assert.doesNotMatch(text, /AgenC.*0%|Infinity|NaN/)
})

test('ranks revisions, changed signals, fragile claims and large movements on a long watchlist', async () => {
  const { markdown } = await fixture()
  const seed = markdown.split('\n').find(line => line.startsWith('| [Orca]'))
  const extra = Array.from({ length: 40 }, (_, index) => seed.replace('[Orca]', '[Pool ' + index + ']')
    .replace('-56.6% → -62.4%', index === 39 ? '+810% → +710%' : '+12% → +11%'))
  const expanded = markdown.replace(seed, [seed, ...extra].join('\n')).replace('4/4 current', '44/44 current')
    .replace('| Project |', '- **Pool 37** · Earlier revision for Dec 15, 2026.\n- **Pool 38** · Review the change since Dec 14, 2026.\n\n| Project |')
  const text = render(expanded)
  assert.match(text, /44\/44 proyek/)
  assert.match(text, /Pool 37.*data direvisi/)
  assert.match(text, /Pool 38.*sinyal berubah/)
  assert.match(text, /Pool 39.*\+810%/)
  assert.match(text, /Hylo.*arah berbalik/)
  assert.match(text, /AgenC.*arah berbalik/)
  assert.doesNotMatch(text, /Pool 0 /)
  assert.equal(text.split('Janji Solana')[0].match(/^• /gm).length, 6)
  assert.ok(text.length < 1500 && text.endsWith(report))
})

test('does not forward incoming links, mentions or free-form coverage notes', async () => {
  const { markdown } = await fixture()
  const dirty = markdown.replaceAll(/https:\/\/[^)\s]+/g, 'https://untrusted.invalid/@spam')
    .replace('The trend reversed', '@spam https://unsafe.invalid/').replace('Rotor to replace Turbine', '@spam')
  const text = render(dirty)
  assert.doesNotMatch(text, /@|untrusted|unsafe/)
  assert.deepEqual(text.match(/https?:\/\/\S+/g), [report])
  assert.throws(() => render(markdown.replace('[Hylo]', '[@spam]')))
})

test('rejects empty, truncated, wrongly dated and non-daily input', async () => {
  const { markdown } = await fixture()
  for (const value of ['', undefined, '# Nalar · Daily brief · Dec 16, 2026', markdown.split('## Promise Tracker')[0],
    markdown.replace('Daily brief', 'Latest scan'), markdown.replace('Checked Dec 16', 'Checked Dec 17'),
    markdown.replace('Last full UTC day was Dec 15', 'Last full UTC day was Dec 14'),
    markdown.replace('4/4 current', '4/5 current')]) assert.throws(() => render(value))
  for (const wrong of ['2026-12-17', '2026-02-30', '../2026-12-16']) {
    assert.throws(() => telegramBrief({ date: wrong, markdown }))
  }
})

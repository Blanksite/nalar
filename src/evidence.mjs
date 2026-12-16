// Public, read-only probes. Neither project links nor URLs returned by an API
// are fetch targets. Each record says exactly which fact the endpoint verified.
const MAINNET = 'https://api.mainnet.solana.com'
const SAMPLE_SIZE = 20
const MAX_BYTES = 2 * 1024 * 1024
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function isBase58(value, byteCount) {
  if (typeof value !== 'string' || value.length < byteCount || value.length > Math.ceil(byteCount * 1.366)) return false
  let n = 0n
  for (const c of value) {
    const digit = BASE58.indexOf(c)
    if (digit < 0) return false
    n = n * 58n + BigInt(digit)
  }
  const leadingZeros = value.match(/^1*/)[0].length
  return leadingZeros + (n === 0n ? 0 : Math.ceil(n.toString(2).length / 8)) === byteCount
}

function validDay(s) {
  return typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s
}

export function validateTargets(config) {
  if (!validDay(config?.announced)) throw new Error('Enter a valid announcement date in YYYY-MM-DD format.')
  const { repo = '', pr = null, tag = '', programId = '' } = config
  // Single safe path segments only, including tags. Reject URLs and encoded paths.
  if (repo !== '' && (typeof repo !== 'string' ||
      !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}$/.test(repo) ||
      repo.includes('..') || /(?:\.|\.git)$/i.test(repo))) {
    throw new Error('Enter the GitHub repository as owner/repository.')
  }
  if (pr !== null && (!Number.isSafeInteger(pr) || pr < 1)) {
    throw new Error('Enter a positive whole number for the PR.')
  }
  if (tag !== '' && (typeof tag !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9.+_-]{0,127}$/.test(tag) ||
      tag.includes('..') || /(?:\.|\.lock)$/.test(tag))) {
    throw new Error('Enter a single release tag such as v1.2.0.')
  }
  if (!repo && (pr !== null || tag)) throw new Error('Provide a GitHub repository for the PR or release tag.')
  if (programId !== '' && !isBase58(programId, 32)) {
    throw new Error('Enter a base58 Solana program ID that decodes to 32 bytes.')
  }
}

// Only local diagnostic strings may be exposed to the caller.
class EvidenceError extends Error {}

async function readJSON(fetchImpl, url, options) {
  const response = await fetchImpl(url, {
    ...options, redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok || response.redirected || !response.body) {
    await response.body?.cancel()
    if (response.status === 404) throw new EvidenceError('No public record found.')
    throw new EvidenceError('Request failed (HTTP ' + response.status + ').')
  }
  const chunks = []
  let length = 0
  for await (const chunk of response.body) {
    length += chunk.byteLength
    if (length > MAX_BYTES) throw new EvidenceError('The response exceeds the 2 MiB limit.')
    chunks.push(chunk)
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, length)))
  } catch {
    throw new EvidenceError('The source returned invalid JSON.')
  }
}

function github(fetchImpl, repo, path) {
  return readJSON(fetchImpl, 'https://api.github.com/repos/' + repo + path, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Nalar-evidence' },
  })
}

function eventDay(timestamp, { announced, observedAt }) {
  if (typeof timestamp !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(timestamp) ||
      !validDay(timestamp.slice(0, 10)) || !Number.isFinite(Date.parse(timestamp))) {
    throw new EvidenceError('The event timestamp is invalid.')
  }
  if (Date.parse(timestamp) > Date.parse(observedAt)) throw new EvidenceError('The event timestamp is later than the check.')
  const day = timestamp.slice(0, 10)
  if (day < announced) throw new EvidenceError('The event predates the announcement.')
  return day
}

async function mergedPR(fetchImpl, target) {
  const { repo, pr } = target
  const data = await github(fetchImpl, repo, '/pulls/' + pr)
  if (data?.number !== pr || typeof data.base?.repo?.full_name !== 'string' ||
      data.base.repo.full_name.toLowerCase() !== repo.toLowerCase()) {
    throw new EvidenceError('The PR number or base repository does not match.')
  }
  if (data.merged !== true || data.draft === true || data.state === 'open') {
    throw new EvidenceError('GitHub has yet to confirm a merge.')
  }
  return {
    stage: 'code', title: 'PR #' + pr + ' merged in ' + repo,
    url: 'https://github.com/' + repo + '/pull/' + pr,
    date: eventDay(data.merged_at, target),
    detail: 'GitHub confirmed the merge. Review the changes and check which release includes them.',
  }
}

async function publishedRelease(fetchImpl, target) {
  const { repo, tag } = target
  const encoded = encodeURIComponent(tag)
  const data = await github(fetchImpl, repo, '/releases/tags/' + encoded)
  if (data?.tag_name !== tag) throw new EvidenceError('The release tag does not match.')
  if (data.draft !== false || typeof data.prerelease !== 'boolean') {
    throw new EvidenceError('GitHub has yet to confirm publication.')
  }
  return {
    stage: 'release', title: (data.prerelease ? 'Pre-release ' : 'Release ') + tag + ' in ' + repo,
    url: 'https://github.com/' + repo + '/releases/tag/' + encoded,
    date: eventDay(data.published_at, target), prerelease: data.prerelease,
    detail: (data.prerelease ? 'GitHub marks this version as a pre-release. ' : '') +
      'The tag alone cannot confirm whether this release includes the PR or runs on mainnet.',
  }
}

async function rpc(fetchImpl, method, programId, options) {
  const data = await readJSON(fetchImpl, MAINNET, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0', id: 1, method, params: [programId, { commitment: 'finalized', ...options }],
    }),
  })
  if (data?.jsonrpc !== '2.0' || data.id !== 1 || data.error || !Object.hasOwn(data, 'result')) {
    throw new EvidenceError('Solana RPC returned an invalid result.')
  }
  return data.result
}

async function executableProgram(fetchImpl, { programId, observedAt }) {
  const result = await rpc(fetchImpl, 'getAccountInfo', programId, {
    encoding: 'base64', dataSlice: { offset: 0, length: 0 },
  })
  if (result?.value?.executable !== true) throw new EvidenceError('Could not confirm that the program is executable on mainnet.')
  return {
    stage: 'mainnet', title: 'Program is executable on Solana mainnet',
    url: 'https://explorer.solana.com/address/' + programId, date: observedAt.slice(0, 10),
    detail: 'This date records the check. The deployment date and any connection to the GitHub release remain unverified.',
  }
}

function activityDetail(count) {
  return 'Sample of ' + count + ' recent transaction' + (count === 1 ? '' : 's') +
    '. This suggests program activity. It cannot confirm a program call, a particular release, or feature adoption.'
}

async function activity(fetchImpl, { programId, announced, observedAt }) {
  const sample = await rpc(fetchImpl, 'getSignaturesForAddress', programId, { limit: SAMPLE_SIZE })
  if (!Array.isArray(sample) || sample.length > SAMPLE_SIZE) throw new EvidenceError('The transaction sample has an invalid format.')
  const start = Date.parse(announced) / 1000
  const end = Date.parse(observedAt) / 1000
  // Account keys can include an address even when no instruction invoked it.
  const match = sample.find(tx => tx?.err === null && tx.confirmationStatus === 'finalized' &&
    Number.isSafeInteger(tx.blockTime) && tx.blockTime >= start && tx.blockTime <= end &&
    isBase58(tx.signature, 64))
  if (!match) throw new EvidenceError('The sample shows no successful transactions dated on or after the announcement.')
  return {
    stage: 'usage', title: 'Successful transaction references the program address',
    url: 'https://explorer.solana.com/tx/' + match.signature,
    date: new Date(match.blockTime * 1000).toISOString().slice(0, 10),
    detail: activityDetail(sample.length),
  }
}

export async function inspectEvidence(config, { fetchImpl = fetch, now = new Date() } = {}) {
  const observedAt = now.toISOString()
  const target = { ...config, observedAt }
  validateTargets(target)
  if (target.announced > observedAt.slice(0, 10)) throw new Error('The announcement date cannot be later than the check.')
  const errors = []
  const checks = []
  if (target.pr != null) checks.push(['GitHub PR', mergedPR])
  if (target.tag) checks.push(['GitHub release', publishedRelease])
  if (target.programId) checks.push(['Solana program', executableProgram])

  async function probe([label, check]) {
    try {
      return await check(fetchImpl, target)
    } catch (error) {
      let reason = 'Could not reach the source.'
      if (error instanceof EvidenceError) reason = error.message
      if (error?.name === 'TimeoutError') reason = 'The request timed out after 15 seconds.'
      errors.push(label + ' — ' + reason)
      return null
    }
  }

  const evidence = (await Promise.all(checks.map(probe))).filter(Boolean)
  if (evidence.some(item => item.stage === 'mainnet')) {
    const usage = await probe(['Solana activity', activity])
    if (usage) evidence.push(usage)
  }
  return { observedAt, evidence, errors }
}

// Read only the exact system messages produced by the earlier Indonesian build.
// These converters are never used on hand-entered evidence.
const formerMessages = new Map([
  ['tidak ditemukan di sumber publik.', 'No public record found.'],
  ['respons melebihi batas 2 MiB.', 'The response exceeds the 2 MiB limit.'],
  ['respons JSON tidak valid.', 'The source returned invalid JSON.'],
  ['waktu peristiwa tidak valid.', 'The event timestamp is invalid.'],
  ['waktu peristiwa melewati waktu pemeriksaan.', 'The event timestamp is later than the check.'],
  ['peristiwa terjadi sebelum tanggal pengumuman.', 'The event predates the announcement.'],
  ['nomor PR atau repositori tujuan tidak cocok.', 'The PR number or base repository does not match.'],
  ['belum terkonfirmasi digabung.', 'GitHub has yet to confirm a merge.'],
  ['tag dari GitHub tidak cocok.', 'The release tag does not match.'],
  ['publikasi rilis belum terkonfirmasi.', 'GitHub has yet to confirm publication.'],
  ['RPC Solana tidak memberikan hasil yang valid.', 'Solana RPC returned an invalid result.'],
  ['akun program belum terkonfirmasi executable di mainnet.', 'Could not confirm that the program is executable on mainnet.'],
  ['format sampel transaksi tidak valid.', 'The transaction sample has an invalid format.'],
  ['sampel belum menunjukkan transaksi sukses bertanggal sejak pengumuman.', 'The sample shows no successful transactions dated on or after the announcement.'],
  ['sumber tidak dapat dihubungi.', 'Could not reach the source.'],
  ['batas waktu 15 detik terlampaui.', 'The request timed out after 15 seconds.'],
  ['PR GitHub', 'GitHub PR'],
  ['Rilis GitHub', 'GitHub release'],
  ['Program Solana', 'Solana program'],
  ['Aktivitas Solana', 'Solana activity'],
  ['GitHub mengonfirmasi penggabungan PR. Perlu pemeriksaan terpisah untuk memastikan isi perubahan dan rilis yang memuatnya.', 'GitHub confirmed the merge. Review the changes and check which release includes them.'],
  ['Publikasi tag belum membuktikan bahwa rilis memuat PR atau digunakan oleh program di mainnet.', 'The tag alone cannot confirm whether this release includes the PR or runs on mainnet.'],
  ['Program dapat dijalankan di mainnet Solana', 'Program is executable on Solana mainnet'],
  ['Tanggal ini mencatat saat pengecekan. Waktu penerapan dan hubungan program dengan rilis GitHub belum terverifikasi.', 'This date records the check. The deployment date and any connection to the GitHub release remain unverified.'],
  ['Transaksi sukses mencantumkan alamat program', 'Successful transaction references the program address'],
  ['Versi uji ini belum dinyatakan stabil. Publikasi tag belum membuktikan bahwa rilis memuat PR atau digunakan oleh program di mainnet.', 'GitHub marks this version as a pre-release. The tag alone cannot confirm whether this release includes the PR or runs on mainnet.'],
])

function displayError(message) {
  if (typeof message !== 'string') return message
  const [label, reason] = message.split(' — ')
  if (!formerMessages.has(label) || !reason) return message
  const http = reason.match(/^permintaan gagal \(HTTP (\d{3})\)\.$/)
  const detail = http ? 'Request failed (HTTP ' + http[1] + ').' : formerMessages.get(reason)
  return detail ? formerMessages.get(label) + ' — ' + detail : message
}

function displayObservation(entry) {
  if (typeof entry?.title !== 'string' || typeof entry.detail !== 'string') return entry
  const count = entry.detail.match(/^Sampel dari (\d+) transaksi terbaru hanya memberi indikasi aktivitas di tingkat program\. Belum terbukti bahwa transaksi memanggil program, memakai rilis tertentu, atau menunjukkan adopsi fitur\.$/)
  const detail = count ? activityDetail(Number(count[1])) : formerMessages.get(entry.detail)
  if (!detail) return entry
  const title = formerMessages.get(entry.title) ?? entry.title
    .replace(/^PR #(\d+) digabung di (\S+)$/, 'PR #$1 merged in $2')
    .replace(/^Rilis (\S+) di (\S+)$/, 'Release $1 in $2')
    .replace(/^Prarilis (\S+) di (\S+)$/, 'Pre-release $1 in $2')
  return { ...entry, title, detail }
}

export function displayInspection(item) {
  const view = { ...item }
  if (item.observations) view.observations = item.observations.map(displayObservation)
  if (item.lastCheck) {
    const check = view.lastCheck = { ...item.lastCheck }
    if (Array.isArray(check.evidence)) check.evidence = check.evidence.map(displayObservation)
    if (Array.isArray(check.errors)) check.errors = check.errors.map(displayError)
  }
  return view
}

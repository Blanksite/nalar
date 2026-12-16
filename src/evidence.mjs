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
  if (!validDay(config?.announced)) throw new Error('Tanggal pengumuman harus valid dengan format YYYY-MM-DD.')
  const { repo = '', pr = null, tag = '', programId = '' } = config
  // Single safe path segments only, including tags. Reject URLs and encoded paths.
  if (repo !== '' && (typeof repo !== 'string' ||
      !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}$/.test(repo) ||
      repo.includes('..') || /(?:\.|\.git)$/i.test(repo))) {
    throw new Error('Repositori GitHub harus berupa pemilik/nama-repositori.')
  }
  if (pr !== null && (!Number.isSafeInteger(pr) || pr < 1)) {
    throw new Error('Nomor PR harus berupa bilangan bulat positif.')
  }
  if (tag !== '' && (typeof tag !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9.+_-]{0,127}$/.test(tag) ||
      tag.includes('..') || /(?:\.|\.lock)$/.test(tag))) {
    throw new Error('Tag rilis harus berupa satu nama sederhana, misalnya v1.2.0.')
  }
  if (!repo && (pr !== null || tag)) throw new Error('PR dan tag memerlukan repositori GitHub.')
  if (programId !== '' && !isBase58(programId, 32)) {
    throw new Error('Alamat program Solana harus berupa base58 sepanjang 32 bita setelah didekode.')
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
    if (response.status === 404) throw new EvidenceError('tidak ditemukan di sumber publik.')
    throw new EvidenceError('permintaan gagal (HTTP ' + response.status + ').')
  }
  const chunks = []
  let length = 0
  for await (const chunk of response.body) {
    length += chunk.byteLength
    if (length > MAX_BYTES) throw new EvidenceError('respons melebihi batas 2 MiB.')
    chunks.push(chunk)
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, length)))
  } catch {
    throw new EvidenceError('respons JSON tidak valid.')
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
    throw new EvidenceError('waktu peristiwa tidak valid.')
  }
  if (Date.parse(timestamp) > Date.parse(observedAt)) throw new EvidenceError('waktu peristiwa melewati waktu pemeriksaan.')
  const day = timestamp.slice(0, 10)
  if (day < announced) throw new EvidenceError('peristiwa terjadi sebelum tanggal pengumuman.')
  return day
}

async function mergedPR(fetchImpl, target) {
  const { repo, pr } = target
  const data = await github(fetchImpl, repo, '/pulls/' + pr)
  if (data?.number !== pr || typeof data.base?.repo?.full_name !== 'string' ||
      data.base.repo.full_name.toLowerCase() !== repo.toLowerCase()) {
    throw new EvidenceError('nomor PR atau repositori tujuan tidak cocok.')
  }
  if (data.merged !== true || data.draft === true || data.state === 'open') {
    throw new EvidenceError('belum terkonfirmasi digabung.')
  }
  return {
    stage: 'code', title: 'PR #' + pr + ' digabung di ' + repo,
    url: 'https://github.com/' + repo + '/pull/' + pr,
    date: eventDay(data.merged_at, target),
    detail: 'GitHub mengonfirmasi penggabungan PR. Perlu pemeriksaan terpisah untuk memastikan isi perubahan dan rilis yang memuatnya.',
  }
}

async function publishedRelease(fetchImpl, target) {
  const { repo, tag } = target
  const encoded = encodeURIComponent(tag)
  const data = await github(fetchImpl, repo, '/releases/tags/' + encoded)
  if (data?.tag_name !== tag) throw new EvidenceError('tag dari GitHub tidak cocok.')
  if (data.draft !== false || typeof data.prerelease !== 'boolean') {
    throw new EvidenceError('publikasi rilis belum terkonfirmasi.')
  }
  return {
    stage: 'release', title: (data.prerelease ? 'Prarilis ' : 'Rilis ') + tag + ' di ' + repo,
    url: 'https://github.com/' + repo + '/releases/tag/' + encoded,
    date: eventDay(data.published_at, target), prerelease: data.prerelease,
    detail: (data.prerelease ? 'Versi uji ini belum dinyatakan stabil. ' : '') +
      'Publikasi tag belum membuktikan bahwa rilis memuat PR atau digunakan oleh program di mainnet.',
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
    throw new EvidenceError('RPC Solana tidak memberikan hasil yang valid.')
  }
  return data.result
}

async function executableProgram(fetchImpl, { programId, observedAt }) {
  const result = await rpc(fetchImpl, 'getAccountInfo', programId, {
    encoding: 'base64', dataSlice: { offset: 0, length: 0 },
  })
  if (result?.value?.executable !== true) throw new EvidenceError('akun program belum terkonfirmasi executable di mainnet.')
  return {
    stage: 'mainnet', title: 'Program dapat dijalankan di mainnet Solana',
    url: 'https://explorer.solana.com/address/' + programId, date: observedAt.slice(0, 10),
    detail: 'Tanggal ini mencatat saat pengecekan. Waktu penerapan dan hubungan program dengan rilis GitHub belum terverifikasi.',
  }
}

async function activity(fetchImpl, { programId, announced, observedAt }) {
  const sample = await rpc(fetchImpl, 'getSignaturesForAddress', programId, { limit: SAMPLE_SIZE })
  if (!Array.isArray(sample) || sample.length > SAMPLE_SIZE) throw new EvidenceError('format sampel transaksi tidak valid.')
  const start = Date.parse(announced) / 1000
  const end = Date.parse(observedAt) / 1000
  // Account keys can include an address even when no instruction invoked it.
  const match = sample.find(tx => tx?.err === null && tx.confirmationStatus === 'finalized' &&
    Number.isSafeInteger(tx.blockTime) && tx.blockTime >= start && tx.blockTime <= end &&
    isBase58(tx.signature, 64))
  if (!match) throw new EvidenceError('sampel belum menunjukkan transaksi sukses bertanggal sejak pengumuman.')
  return {
    stage: 'usage', title: 'Transaksi sukses mencantumkan alamat program',
    url: 'https://explorer.solana.com/tx/' + match.signature,
    date: new Date(match.blockTime * 1000).toISOString().slice(0, 10),
    detail: 'Sampel dari ' + sample.length + ' transaksi terbaru hanya memberi indikasi aktivitas di tingkat program. ' +
      'Belum terbukti bahwa transaksi memanggil program, memakai rilis tertentu, atau menunjukkan adopsi fitur.',
  }
}

export async function inspectEvidence(config, { fetchImpl = fetch, now = new Date() } = {}) {
  const observedAt = now.toISOString()
  const target = { ...config, observedAt }
  validateTargets(target)
  if (target.announced > observedAt.slice(0, 10)) throw new Error('Tanggal pengumuman melewati waktu pemeriksaan.')
  const errors = []
  const checks = []
  if (target.pr != null) checks.push(['PR GitHub', mergedPR])
  if (target.tag) checks.push(['Rilis GitHub', publishedRelease])
  if (target.programId) checks.push(['Program Solana', executableProgram])

  async function probe([label, check]) {
    try {
      return await check(fetchImpl, target)
    } catch (error) {
      let reason = 'sumber tidak dapat dihubungi.'
      if (error instanceof EvidenceError) reason = error.message
      if (error?.name === 'TimeoutError') reason = 'batas waktu 15 detik terlampaui.'
      errors.push(label + ' — ' + reason)
      return null
    }
  }

  const evidence = (await Promise.all(checks.map(probe))).filter(Boolean)
  if (evidence.some(item => item.stage === 'mainnet')) {
    const usage = await probe(['Aktivitas Solana', activity])
    if (usage) evidence.push(usage)
  }
  return { observedAt, evidence, errors }
}

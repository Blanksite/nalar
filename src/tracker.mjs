import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { isIP } from 'node:net'
import watchlist from '../config/promises.json' with { type: 'json' }
import { checkOfficial, officialView, watchesOfficial } from './official-checks.mjs'
import { displayInspection, inspectEvidence, validateTargets } from './evidence.mjs'

export const stages = { code: 'PR merged', release: 'Release', mainnet: 'Mainnet', usage: 'Feature usage' }

// Stored samples are copies. Only localize exact former defaults for display.
// Custom titles, manual evidence and the archive on disk stay untouched.
const formerSamples = {
  votor: {
    title: 'Aktivasi Votor di mainnet',
    code: ['PR pendukung Alpenglow digabung', 'PR #15657 mengubah waktu penyangga transaksi. Cakupannya hanya sebagian dari perubahan konsensus.'],
    release: ['Agave v4.3.2 dirilis', 'Catatan rilis menyertakan PR #15657.'],
    mainnet: ['Votor aktif di epoch 1064', 'Solana Foundation mencatat aktivasi konsensus Alpenglow. Rotor dijadwalkan terpisah.'],
  },
  rotor: {
    title: 'Rotor menggantikan Turbine',
    note: 'Panduan Alpenglow masih memisahkan peluncuran Rotor dari aktivasi Votor. Tanggal mainnet belum diumumkan pada 16 Desember 2026.',
  },
  'post-quantum': {
    title: 'Perlindungan aset pascakuantum',
    note: 'Target waktu berlaku untuk perlindungan aset. Perubahan konsensus memiliki jadwal terpisah.',
  },
}

function displaySample(item) {
  if (item.sample !== true) return item
  const original = formerSamples[item.id]
  const current = watchlist.find(p => p.id === item.id && p.source === item.source)
  if (!original || !current) return item
  const copy = { ...item }
  if (item.title === original.title) copy.title = current.title
  if (original.note && item.note === original.note) copy.note = current.note
  copy.proofs = item.proofs.map(proof => {
    if (proof.kind !== 'reference') return proof
    const old = original[proof.stage]
    const example = current.proofs.find(p => p.stage === proof.stage && p.url === proof.url)
    if (!old || !example) return proof
    return { ...proof, title: proof.title === old[0] ? example.title : proof.title,
      detail: proof.detail === old[1] ? example.detail : proof.detail }
  })
  return copy
}

function checkSummary(found, issues) {
  return `Check complete · ${found} new finding${found === 1 ? '' : 's'}, ${issues} issue${issues === 1 ? '' : 's'}.`
}

function historyMessage(message) {
  if (message === 'Diarsipkan.') return 'Archived.'
  if (message === 'Dipantau kembali.') return 'Monitoring resumed.'
  if (message === 'Sumber pemantauan diperbarui.') return 'Monitoring sources updated.'
  if (typeof message !== 'string') return message
  const check = message.match(/^Pemeriksaan selesai · (\d+) temuan baru, (\d+) kendala\.$/)
  if (check) return checkSummary(Number(check[1]), Number(check[2]))
  return message.replace(/^Bukti dicatat · /, 'Evidence added · ').replace(/^Bukti ditarik · /, 'Evidence withdrawn · ')
}

const text = (v, n, label) => {
  if (typeof v !== 'string' || !v.trim() || v.length > n || /[\u0000-\u001f]/.test(v)) {
    throw new Error(`${label} is required. Use a single line of up to ${n} characters.`)
  }
  return v.trim()
}
function link(v) {
  const url = URL.parse(text(v, 1500, 'URL'))
  const host = url?.hostname.replace(/\.$/,'') ?? ''
  if (!url || url.protocol !== 'https:' || url.username || url.password || !host.includes('.') ||
      isIP(host) || host.startsWith('[') || /\.(localhost|local|internal)$/.test(host)) throw new Error('Enter a public HTTPS link without a username or password.')
  return url.href
}
function date(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v) || !Number.isFinite(Date.parse(v)) ||
      new Date(v).toISOString().slice(0,10) !== v) throw new Error('Enter a valid date in YYYY-MM-DD format.')
  return v
}
function stage(v) {
  if (typeof v !== 'string' || !Object.hasOwn(stages, v)) throw new Error('Choose a valid evidence stage.')
  return v
}
function targets(v) {
  if (v.pr != null && v.pr !== '' && !(Number.isSafeInteger(v.pr) ||
      (typeof v.pr === 'string' && /^[1-9]\d*$/.test(v.pr)))) throw new Error('Enter a positive whole number for the PR.')
  const result = { repo: v.repo ?? '', pr: v.pr == null || v.pr === '' ? null : Number(v.pr),
    tag: v.tag ?? '', programId: v.programId ?? '' }
  validateTargets({ ...result, announced: v.announced })
  return result
}
export function createPromise(input, today) {
  const announced = date(input.announced)
  const due = input.due ? date(input.due) : ''
  if (announced > today) throw new Error('The announcement date cannot be in the future.')
  if (due && due < announced) throw new Error('The deadline cannot be earlier than the announcement.')
  return { id: randomUUID(), project: text(input.project, 60, 'Project'), title: text(input.title, 180, 'Promise'),
    source: link(input.source), announced, due, target: stage(input.target), ...targets(input),
    proofs: [], observations: [], history: [], archived:false }
}
export function viewPromise(item, today, hosted) {
  const sourceCheck = hosted?.at > (item.sourceCheck?.at ?? '') ? hosted : item.sourceCheck
  const automatic = officialView(item, sourceCheck, today + 'T23:59:59.999Z')
  const proof = item.proofs.filter(p=>p.stage===item.target && !p.withdrawn).sort((a,b)=>a.date.localeCompare(b.date))[0]
  const late = Boolean(item.due && (proof?.date ?? today) > item.due)
  const status = proof ? (late ? 'Evidence after deadline' : 'Evidence recorded') :
    automatic?.confirmed ? 'Automatic match' :
    late ? 'Overdue' : item.due === today ? 'Due today' : 'Monitoring'
  const view = displayInspection(displaySample(item))
  if (item.history) view.history = item.history.map(h => ({ ...h, message: historyMessage(h.message) }))
  const monitored = watchesOfficial(item)
  if (automatic?.confirmed && !proof) {
    view.proofs = [...view.proofs, { kind:'automatic', stage:item.target, url:automatic.url,
      date:automatic.firstSeen.slice(0,10), title:'Official source match',
      detail:'First observed by Nalar on this date. The actual rollout may have happened earlier.' }]
  }
  return { ...view, status, late, supported:Boolean(proof || automatic?.confirmed), monitored,
    automatic, canInspect:Boolean(monitored || item.pr || item.tag || item.programId) }
}

// A matched API object is a lead. Even a successful transaction does not prove
// adoption of a specific feature. A human must connect that fact to the claim.
export async function updatePromise(item, action, input, {now=new Date(), inspect=inspectEvidence, fetchImpl=fetch, hosted}={}) {
  const at = now.toISOString()
  const current = at.slice(0,10)
  const p = structuredClone(item)
  const log = message => {p.history = [{at, message}, ...p.history]}
  if (action === 'proof') {
    const when = date(input.date)
    if (when < p.announced || when > current) throw new Error('Choose an evidence date between the announcement and today, inclusive.')
    const proof = { id:randomUUID(), stage:stage(input.stage), url:link(input.url), date:when,
      title:text(input.title,180,'Evidence title'), detail:text(input.detail,600,'Explanation'),kind:'manual' }
    if (p.proofs.some(x=>!x.withdrawn && x.url===proof.url && x.stage===proof.stage && x.date===when)) throw new Error('This evidence is already on file.')
    p.proofs.push(proof)
    log('Evidence added · ' + proof.title)
  } else if (action === 'withdraw') {
    const proof = p.proofs.find(x=>x.id===input.proofId && x.kind==='manual' && !x.withdrawn)
    if (!proof) throw new Error('No active evidence matches this ID.')
    proof.withdrawn = at
    log('Evidence withdrawn · ' + proof.title)
  } else if (action === 'targets') {
    const fields = targets({...input,announced:p.announced})
    Object.assign(p,fields)
    p.lastCheck = null
    log('Monitoring sources updated.')
  } else if (action === 'inspect') {
    const direct = p.pr || p.tag || p.programId
    const monitored = watchesOfficial(p)
    if (!direct && !monitored) throw new Error('Add a PR, release tag, or program ID first.')
    const result = direct ? await inspect(p, {now, fetchImpl}) : { observedAt:at, errors:[], evidence:[] }
    if (monitored) {
      const previous = hosted?.at > (p.sourceCheck?.at ?? '') ? hosted : p.sourceCheck
      p.sourceCheck = { ...await checkOfficial(p, { now, fetchImpl, previous }), at }
      if (p.sourceCheck.result === 'unavailable') result.errors.push('Could not reach the official source.')
    }
    let found = 0
    for (const observation of result.evidence) {
      if (!p.observations.some(x=>x.stage===observation.stage && x.date===observation.date && x.url===observation.url)) {
        p.observations.push({...observation, seenAt:at})
        found++
      }
    }
    p.lastCheck = result
    log(checkSummary(found, result.errors.length))
  } else if (action === 'archive' || action === 'restore') {
    p.archived = action === 'archive'
    log(p.archived ? 'Archived.' : 'Monitoring resumed.')
  } else throw new Error('Unknown action.')
  return p
}

// Backfill new watchlist entries in memory, including for existing installations.
// Preserve the user's own records, source settings, evidence and archived choices.
function withWatchlist(rows, discoveries) {
  const missing = [...watchlist,...discoveries].filter(p => !rows.some(row => row.id === p.id ||
    (row.title === p.title && row.source === p.source && row.target === p.target)))
  return [...rows, ...missing.map(p => ({
    ...structuredClone(p), sample:true, history:[], observations:[], archived:false,
  }))]
}

export function tracker(folder, options={}) {
  const file = join(folder,'promises.json')
  const hosted = new Map()
  let discoveries = []
  let queue = Promise.resolve()
  async function load() {
    try {
      const rows = JSON.parse(await readFile(file,'utf8'))
      if (!Array.isArray(rows)) throw new Error('invalid data')
      for (const p of rows) {
        if (!p?.id || !p.project || !p.title ||
          ![p.proofs,p.observations,p.history].every(Array.isArray)) throw new Error('invalid row')
        stage(p.target)
        date(p.announced)
        if (p.due) date(p.due)
        link(p.source)
        for (const entry of [...p.proofs,...p.observations]) {
          stage(entry.stage)
          date(entry.date)
          link(entry.url)
        }
        if (p.history.some(entry=>typeof entry?.at !== 'string')) throw new Error('invalid history')
        validateTargets(p)
        viewPromise(p, now().toISOString().slice(0,10))
      }
      return withWatchlist(rows, discoveries)
    }
    catch (error) {
      if (error.code !== 'ENOENT') throw new Error('Could not read the promise archive. Your data is unchanged.')
      return withWatchlist([], discoveries)
    }
  }
  const now = () => options.now ?? new Date()
  const view = list => list.map(p=>viewPromise(p, now().toISOString().slice(0,10), hosted.get(p.id)))
  return {
    list:async()=>view(await load()),
    sync(checks, additions) {
      if (additions) discoveries = additions
      for (const [id,entry] of checks) {
        if (entry.at > (hosted.get(id)?.at ?? '')) hosted.set(id,entry)
      }
    },
    change(action,input) {
      // Serialize read-modify-write calls from multiple tabs and publish atomically.
      const run = queue.then(async()=>{
        const list = await load()
        if (action === 'add') {
          const item = createPromise(input,now().toISOString().slice(0,10))
          if (list.some(p=>p.source===item.source && p.target===item.target &&
              (p.title===item.title || displaySample(p).title===item.title))) {
            throw new Error('This promise already exists. Check archived promises too.')
          }
          list.unshift(item)
        }
        else {
          const index = list.findIndex(p=>p.id===input.id)
          if (index < 0) throw new Error('Promise not found.')
          list[index] = await updatePromise(list[index], action,input,{...options, now:now(), hosted:hosted.get(input.id)})
        }
        await mkdir(folder,{recursive:true})
        const tmp = file + '.' + randomUUID()
        await writeFile(tmp,JSON.stringify(list,null,2),{flag:'wx',mode:0o600})
        await rename(tmp,file)
        return view(list)
      })
      queue = run.catch(()=>{})
      return run
    }
  }
}

import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { isIP } from 'node:net'
import examples from '../examples/promises.json' with { type: 'json' }
import { inspectEvidence, validateTargets } from './evidence.mjs'

export const stages = { code: 'PR digabung', release: 'Rilis', mainnet: 'Mainnet', usage: 'Penggunaan fitur' }
const text = (v, n, label) => {
  if (typeof v !== 'string' || !v.trim() || v.length > n || /[\u0000-\u001f]/.test(v)) {
    throw new Error(`${label} harus diisi, maksimal ${n} karakter dalam satu baris.`)
  }
  return v.trim()
}
function link(v) {
  const url = URL.parse(text(v, 1500, 'URL'))
  const host = url?.hostname.replace(/\.$/,'') ?? ''
  if (!url || url.protocol !== 'https:' || url.username || url.password || !host.includes('.') ||
      isIP(host) || host.startsWith('[') || /\.(localhost|local|internal)$/.test(host)) throw new Error('Gunakan tautan HTTPS publik tanpa kredensial.')
  return url.href
}
function date(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v) || !Number.isFinite(Date.parse(v)) ||
      new Date(v).toISOString().slice(0,10) !== v) throw new Error('Periksa tanggal yang dipilih.')
  return v
}
function stage(v) {
  if (typeof v !== 'string' || !Object.hasOwn(stages, v)) throw new Error('Tahap bukti tidak dikenal.')
  return v
}
function targets(v) {
  if (v.pr != null && v.pr !== '' && !(Number.isSafeInteger(v.pr) ||
      (typeof v.pr === 'string' && /^[1-9]\d*$/.test(v.pr)))) throw new Error('Nomor PR harus berupa bilangan bulat positif.')
  const result = { repo: v.repo ?? '', pr: v.pr == null || v.pr === '' ? null : Number(v.pr),
    tag: v.tag ?? '', programId: v.programId ?? '' }
  validateTargets({ ...result, announced: v.announced })
  return result
}
export function createPromise(input, today) {
  const announced = date(input.announced)
  const due = input.due ? date(input.due) : ''
  if (announced > today) throw new Error('Tanggal pengumuman tidak boleh di masa depan.')
  if (due && due < announced) throw new Error('Target waktu mendahului tanggal pengumuman.')
  return { id: randomUUID(), project: text(input.project, 60, 'Proyek'), title: text(input.title, 180, 'Janji'),
    source: link(input.source), announced, due, target: stage(input.target), ...targets(input),
    proofs: [], observations: [], history: [], archived:false }
}
export function viewPromise(item, today) {
  const proof = item.proofs.filter(p=>p.stage===item.target && !p.withdrawn).sort((a,b)=>a.date.localeCompare(b.date))[0]
  const late = Boolean(item.due && (proof?.date ?? today) > item.due)
  const status = proof ? (late ? 'Bukti setelah target' : 'Ada bukti target') :
    late ? 'Target terlewat' : item.due === today ? 'Target hari ini' : 'Dalam pantauan'
  return { ...item, status, late, supported:Boolean(proof), canInspect:Boolean(item.pr || item.tag || item.programId) }
}

// A matched API object is a lead. Even a successful transaction does not prove
// adoption of a specific feature. A human must connect that fact to the claim.
export async function updatePromise(item, action, input, {now=new Date(), inspect=inspectEvidence}={}) {
  const at = now.toISOString()
  const current = at.slice(0,10)
  const p = structuredClone(item)
  const log = message => {p.history = [{at, message}, ...p.history]}
  if (action === 'proof') {
    const when = date(input.date)
    if (when < p.announced || when > current) throw new Error('Bukti harus bertanggal sejak pengumuman hingga hari ini.')
    const proof = { id:randomUUID(), stage:stage(input.stage), url:link(input.url), date:when,
      title:text(input.title,180,'Judul bukti'), detail:text(input.detail,600,'Penjelasan'),kind:'manual' }
    if (p.proofs.some(x=>!x.withdrawn && x.url===proof.url && x.stage===proof.stage && x.date===when)) throw new Error('Bukti ini sudah tercatat.')
    p.proofs.push(proof)
    log('Bukti dicatat · ' + proof.title)
  } else if (action === 'withdraw') {
    const proof = p.proofs.find(x=>x.id===input.proofId && x.kind==='manual' && !x.withdrawn)
    if (!proof) throw new Error('Bukti aktif tidak ditemukan.')
    proof.withdrawn = at
    log('Bukti ditarik · ' + proof.title)
  } else if (action === 'targets') {
    const fields = targets({...input,announced:p.announced})
    Object.assign(p,fields)
    p.lastCheck = null
    log('Sumber pemantauan diperbarui.')
  } else if (action === 'inspect') {
    if (!(p.pr || p.tag || p.programId)) throw new Error('Tambahkan PR, tag rilis, atau ID program terlebih dahulu.')
    const result = await inspect(p, {now})
    let found = 0
    for (const observation of result.evidence) {
      if (!p.observations.some(x=>x.stage===observation.stage && x.date===observation.date && x.url===observation.url)) {
        p.observations.push({...observation, seenAt:at})
        found++
      }
    }
    p.lastCheck = result
    log(`Pemeriksaan selesai · ${found} temuan baru, ${result.errors.length} kendala.`)
  } else if (action === 'archive' || action === 'restore') {
    p.archived = action === 'archive'
    log(p.archived ? 'Diarsipkan.' : 'Dipantau kembali.')
  } else throw new Error('Aksi tidak dikenal.')
  return p
}

export function tracker(folder, options={}) {
  const file = join(folder,'promises.json')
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
      return rows
    }
    catch (error) {
      if (error.code !== 'ENOENT') throw new Error('Arsip janji tidak terbaca. Data belum diubah.')
      return examples.map(p=>({...structuredClone(p), sample:true, history:[], observations:[], archived:false}))
    }
  }
  const now = () => options.now ?? new Date()
  const view = list => list.map(p=>viewPromise(p, now().toISOString().slice(0,10)))
  return {
    list:async()=>view(await load()),
    change(action,input) {
      // Serialize read-modify-write calls from multiple tabs and publish atomically.
      const run = queue.then(async()=>{
        const list = await load()
        if (action === 'add') {
          const item = createPromise(input,now().toISOString().slice(0,10))
          if (list.some(p=>p.title===item.title && p.source===item.source && p.target===item.target)) {
            throw new Error('Janji ini sudah tercatat. Periksa juga arsip.')
          }
          list.unshift(item)
        }
        else {
          const index = list.findIndex(p=>p.id===input.id)
          if (index < 0) throw new Error('Janji tidak ditemukan.')
          list[index] = await updatePromise(list[index], action,input,{...options, now:now()})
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

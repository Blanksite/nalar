const $ = selector => document.querySelector(selector)
const app = $('#app')
const modal = $('#dialog')
const chars = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}
const esc = v => String(v ?? '').replace(/[&<>"']/g, c=>chars[c])
const today = () => new Date().toISOString().slice(0,10)
const df = new Intl.DateTimeFormat('id-ID',{day:'numeric', month:'short',year:'numeric',timeZone:'UTC'})
const date = v => v ? df.format(new Date(v)) : 'Belum ditentukan'
const icons = {
  refresh:'M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-14-4M4 14a8 8 0 0 0 14 4',
  link:'M10 6H5v13h13v-5M13 4h7v7M20 4 10 14',
  right:'m9 6 6 6-6 6', close:'m6 6 12 12M18 6 6 18', plus:'M12 4v16M4 12h16',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4', check:'m4 12 5 5 11-11',
  hylo:'M5 5v14M19 5v14M5 16 19 8M5 11l14-7',
  agenc:'M3 19 12 4l9 15h-7l-3-6-4 6H3Z', orca:'M3 16c5-11 10-12 18-9-5 1-4 11-13 10M9 12l3-1',
  raydium:'M11 3 4 7v10l8 4 8-5V8l-4-2M9 16V9h4a2 2 0 0 1 0 4H9m4 0 3 3',
  archive:'M3 4h18v4H3zM5 8v12h14V8m-9 4h4',
}
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`
const button = (action,label,mode='secondary',glyph='',value='') =>
  `<button class="${mode}" data-action="${action}" data-value="${esc(value)}">${glyph ? icon(glyph):''}${esc(label)}</button>`
const link = (url,label) => {
  const parsed = URL.parse(url)
  return parsed?.protocol === 'https:' ? `<a class="source" href="${esc(parsed.href)}" target="_blank" rel="noreferrer">${esc(label)} ${icon('link')}</a>` : esc(label)
}
const empty = (title,description,action='') => `<section class="panel blank"><h2>${esc(title)}</h2><p>${esc(description)}</p>${action}</section>`
const verdicts = {fragile:'Klaim rapuh',holds:'Lolos uji',flat:'Perubahan kecil',insufficient:'Bukti kurang'}
const stages = {code:'PR digabung',release:'Rilis',mainnet:'Mainnet',usage:'Penggunaan fitur'}
const isTracker = () => location.hash === '#promises'
let sample, report, selected = 'hylo', promises = [], chosen = 'votor', archive = false, logScale, timer
let busy = false
const active = () => promises.find(p=>p.id===chosen)
const current = () => report.items.find(i=>i.id===selected)
function notice(message) {
  const el = $('#notice')
  clearTimeout(timer)
  el.textContent = message
  el.hidden = false
  timer = setTimeout(()=>{el.hidden=true},5200)
}
async function request(path, body) {
  const r = await fetch('/api/'+path, body ? {
    method:'POST', headers:{'Content-Type':'application/json','X-Nalar-Local':'1'}, body:JSON.stringify(body),
  } : {})
  const data = await r.json()
  if (!r.ok) throw new Error(data.error || 'Tidak dapat mengambil data.')
  return data
}
function heading(title,desc,buttons) {
  return `<div class="section-heading"><div><h1>${title}</h1><p>${esc(desc)}</p></div><div class="tools">${buttons}</div></div>`
}
function guideCard() {
  return `<div class="tip"><h3>${isTracker()?'Bukti apa yang sah?':'Kenapa diuji ulang?'}</h3><p>${isTracker()?'Rilis kode dan aktivasi fitur punya bukti berbeda.':'Satu hari yang ramai bisa mengubah tren selama seminggu.'}</p>${button('guide','Lihat metode')}<img src="/nalar.png" alt=""></div>`
}
function draw() {
  document.querySelectorAll('nav a').forEach(a=>{
    if (a.hash === (isTracker()?'#promises':'#reality')) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  })
  document.title = (isTracker()?'Promise Tracker':'Reality Check') + ' · Nalar'
  if (!report) return
  if (isTracker()) drawTracker()
  else drawReality()
  const selectedButton = $('.choice[aria-pressed="true"]')
  if (selectedButton && innerWidth<=850) $('.list').scrollLeft = selectedButton.offsetLeft - $('.list').offsetLeft
}

function drawReality() {
  const i = current()
  const title = heading('Reality Check','Uji apakah perubahan angka tetap kuat tanpa faktor dominan.',
    `<small>${report.mode==='demo'?'Data contoh':'Data API'} · ${date(report.end)} UTC</small>` +
    (report.mode==='live'?button('sample','Lihat contoh'):'') + button('live','Perbarui data','primary','refresh'))
  const choices = report.items.map(x=>`<button class="choice" aria-pressed="${x.id===selected}" data-action="project" data-value="${x.id}">
    <span class="symbol ${x.id}">${icon(x.id)}</span><span class="copy"><strong>${x.name}</strong><small>${x.unit==='SOL'?'Nilai tugas':'Biaya protokol'} · ${x.unit==='SOL'?30:7} hari</small></span>${icon('right')}</button>`).join('')
  const cards = i.checks.map((c,n)=>`<div class="metric"><span class="metric-title">${esc(c.label)}</span><strong class="${n<2&&c.value.startsWith('-')?'neg':n<2&&c.value.startsWith('+')?'pos':''}">${esc(c.value)}</strong></div>`).join('')
  app.innerHTML = title + report.errors.map(err=>`<p class="warn">${esc(err)}</p>`).join('') + `<div class="layout">
    <aside><section class="panel side"><div class="row"><h2>Proyek Solana</h2><span class="count">${report.items.length} proyek</span></div><div class="list">${choices}</div></section>${guideCard()}</aside>
    <section class="panel detail" aria-label="Hasil uji">
      <div class="row"><h2>${i.name}</h2><span class="tag ${i.verdict}">${verdicts[i.verdict]}</span></div>
      <p class="claim">“${esc(i.claim)}”</p>
      ${cards ? `<div class="metrics">${cards}</div>
        <div class="row chart-title"><div><h3>${i.unit==='SOL'?'Nilai tugas selesai':'Biaya harian'} (${i.unit})</h3>
        <p>${date(i.prior)} – ${date(i.end)} UTC</p></div>
        <div class="tabset" role="group" aria-label="Skala grafik">${button('linear','Linear','')}${button('log','Logaritmik','')}</div></div>
        <figure><div id="chart"></div><figcaption class="chart-foot"><div class="legend"><span>Sebelumnya</span><span>Terkini</span>${i.peakDate?'<span>Hari puncak</span>':''}</div><span id="reading" aria-live="polite"></span></figcaption></figure>`:''}
      <div class="finding"><h3>${esc(i.headline)}</h3><p>${esc(i.explanation.replace(/\b\d{4}-\d\d-\d\d\b/g,date))}</p></div>
      <p class="note">${esc(i.caveat)}</p>
      ${cards?`<details><summary>Rincian perhitungan</summary>${i.checks.map(c=>`<p><b>${esc(c.label)}</b> · ${esc(c.note)}</p>`).join('')}
        <p>Data diambil ${esc(i.observedAt)}.</p><table><thead><tr><th>Tanggal UTC</th><th>${i.unit}</th></tr></thead>
        <tbody>${i.series.map(s=>`<tr><td>${date(s.date)}</td><td>${s.value.toLocaleString('id-ID',{maximumFractionDigits:9})}</td></tr>`).join('')}</tbody></table></details>`:''}
      <div class="actions">${link(i.source,'Sumber data')}${button('trackProject','Pantau janji','plain push','plus')}${button('download','Unduh laporan','secondary','download')}</div>
    </section></div>`
  chart()
}
function chart() {
  const target = $('#chart')
  if (!target) return
  const i = current(), points = i.series
  const max = Math.max(...points.map(p=>p.value))
  const useLog = logScale ?? (i.share > 85 && i.unit==='USD' && max>1)
  for (const key of ['linear','log']) {
    $('button[data-action="'+key+'"]').setAttribute('aria-pressed', String(key==='log' ? useLog : !useLog))
  }
  const w = Math.max(280,Math.round(target.getBoundingClientRect().width))
  const h = w>490 ? 213:175
  const left = w>490 ? 72 : 50, height = h-45, baseline = h-30
  const step = (w-left-8)/points.length
  const transform = v => useLog ? Math.log10(1+v) : v
  const scaled = Math.max(transform(max),0.001)
  const magnitude = 10**Math.floor(Math.log10(scaled/4))
  const stride = [1,1.5,2,2.5,3,4,5,6,7.5,8,10].find(s=>s*magnitude*4>=scaled) ?? 10
  const axis = useLog ? Math.ceil(scaled*2)/2 : stride*magnitude*4
  const y = v => baseline-transform(v)/axis*height
  const compact = v => v>=1e6?(v/1e6).toLocaleString('id-ID',{maximumFractionDigits:1})+' jt':v>=1000?(v/1000).toLocaleString('id-ID',{maximumFractionDigits:1})+' rb':v.toLocaleString('id-ID',{maximumFractionDigits:3})
  const read = p => date(p.date)+' · '+p.value.toLocaleString('id-ID',{maximumFractionDigits:9})+' '+i.unit
  const marks = useLog && axis >= 3
    ? [0,...Array.from({length:Math.floor(axis)},(_,n)=>10**(n+1)).filter(v=>transform(v)<=axis+.001)]
    : [0,.25,.5,.75,1].map(x=>useLog ? 10**(axis*x)-1 : axis*x)
  const ticks = marks.map(v=>{
    return `<path class="grid" d="M${left} ${y(v)}H${w}"/><text text-anchor="end" x="${left-8}" y="${y(v)+4}">${compact(v)}</text>`
  }).join('')
  const gap = Math.ceil(points.length / (w>530?8:4))
  target.innerHTML = `<svg class="plot" role="group" aria-label="Grafik per hari, skala ${useLog?'logaritmik':'linear'}. Nilai lengkap ada di rincian." viewBox="0 0 ${w} ${h}">
    ${ticks}<path class="split" d="M${left+step*points.length/2} 12V${baseline}"/>
    ${points.map((p,n)=>{
      const x=left+step*n, top=y(p.value)
      const caption = date(p.date).split(' ').slice(0,2).join(' ')
      return `<g data-point="${n}" class="pick" role="img" aria-label="${read(p)}" tabindex="0">
        <rect class="bar ${n<points.length/2?'earlier':p.date===i.peakDate?'peak':''}" x="${x+step*.16}" y="${top}" width="${step*.68}" height="${baseline-top}" rx="${Math.min(5,step/8)}"/>
        <rect class="hotspot" x="${x}" y="7" width="${step}" height="${baseline-6}"/>
        ${n%gap===0&&n<points.length-1 ? `<text text-anchor="middle" x="${x+step*.5}" y="${h-7}">${caption}</text>`:''}</g>`
    }).join('')}</svg>`
  const show = p => { $('#reading').textContent=read(p) }
  show(points.find(p=>p.date===i.peakDate)??points.at(-1))
  target.querySelectorAll('[data-point]').forEach(el=>{
    for (const event of ['pointerenter','pointerdown','focus']) el.addEventListener(event,()=>show(points[Number(el.dataset.point)]))
  })
}

function proofView(proof) {
  return `<div class="evidence">${link(proof.url,proof.title)}
    ${date(proof.date)} · ${proof.withdrawn?'Ditarik':proof.kind==='manual'?'Catatan pribadi':'Referensi contoh'}
    <p>${esc(proof.detail)}</p>${!proof.withdrawn&&proof.kind==='manual'?button('withdraw','Tarik bukti','link','',proof.id):''}</div>`
}
function trail(p) {
  const labels = {announcement:'Diumumkan',...stages}
  return `<ol class="trail">${Object.entries(labels).map(([stage,label],idx)=>{
    const entries = p.proofs.filter(x=>x.stage===stage)
    const done = stage==='announcement' || entries.some(x=>!x.withdrawn)
    return `<li><span class="step ${done?'done':''}">${done?icon('check'):idx+1}</span>
      <h3>${label} ${stage===p.target?'<small>Target</small>':''}</h3>
      ${stage==='announcement'?link(p.source,'Sumber pengumuman'):''}
      ${entries.map(proofView).join('')}
      ${done?'':'<p>Belum ada bukti yang dicatat.</p>'}</li>`
  }).join('')}</ol>`
}
function findings(p) {
  if (!p.lastCheck && !p.observations.length) return ''
  return `<details ${p.lastCheck?'open':''}><summary>Temuan otomatis (${p.observations.length})</summary>
    <p>Hubungkan temuan ke janji secara manual setelah membaca sumber. Bukti otomatis tidak mengubah status.</p>
    ${p.lastCheck?`<p>Terakhir diperiksa ${esc(p.lastCheck.observedAt)}</p>${p.lastCheck.errors.map(e=>`<p class="warn">${esc(e)}</p>`).join('')}`:''}
    ${p.observations.map((o,n)=>`<div class="evidence">${link(o.url,o.title)}${date(o.date)} · ${esc(o.detail)}
        ${p.proofs.some(x=>x.stage===o.stage && x.url===o.url && !x.withdrawn)?'<p>Sudah dicatat</p>':button('review','Tinjau dan catat','link','',n)}</div>`).reverse().join('')}</details>`
}
function drawTracker() {
  const visible = promises.filter(p=>p.archived===archive)
  const p=visible.find(item=>item.id===chosen) ?? visible[0]
  const related=report.items.find(x=>x.name.toLowerCase()===p?.project.toLowerCase())
  chosen=p?.id
  const tools=button('archiveFilter',archive?'Lihat pantauan':'Arsip ('+promises.filter(x=>x.archived).length+')','secondary','archive')+button('add','Tambah janji','primary','plus')
  const aside=`<aside><section class="panel side"><div class="row"><h2>${archive?'Arsip':'Dipantau'}</h2><span class="count">${visible.length} janji</span></div><div class="list">
    ${visible.map(x=>`<button class="choice" data-action="select" data-value="${esc(x.id)}" aria-pressed="${x.id===chosen}">
      <span class="copy"><strong>${esc(x.title)}</strong><small>${esc(x.project)} · ${esc(x.status)}</small></span>${icon('right')}</button>`).join('')}</div></section>${guideCard()}</aside>`
  const detail = p ? `<section class="panel detail">
    <div class="subline">${esc(p.project)} · ${p.sample?'Contoh bersumber, 16 Des 2026':'Catatan lokal'}</div>
    <div class="row title-row"><h2>${esc(p.title)}</h2><span class="tag ${p.supported?'holds':p.late?'fragile':'flat'}">${esc(p.status)}</span></div>
    <div class="row meta"><span><small>Diumumkan</small>${date(p.announced)}</span><span><small>Target waktu</small>${date(p.due)}</span><span><small>Bukti target</small>${stages[p.target]}</span></div>
    ${p.note?`<p class="info">${esc(p.note)} ${p.reference ? link(p.reference,'Baca panduan'):''}</p>`:''}
    ${related?`<div class="info">Reality Check · ${date(report.end)} ${report.mode==='demo'?'(contoh)':''} · ${esc(related.headline)}
      ${button('openCheck','Lihat angka proyek','link','',related.id)}
      <p>Angka tingkat proyek belum membuktikan penggunaan fitur ini.</p></div>`:''}
    <div class="tools actions">${archive?button('restore','Pantau kembali','primary'):
      (p.canInspect?button('inspect','Periksa sumber','primary','refresh'):'')+button('targets','Atur sumber')+button('proof','Catat bukti',p.canInspect?'secondary':'primary','plus')}</div>
    ${findings(p)}
    ${trail(p)}
    <details><summary>Riwayat lokal (${p.history.length})</summary>
      ${p.history.map(x=>`<p>${esc(x.at.slice(0,16).replace('T',' '))} UTC · ${esc(x.message)}</p>`).join('')||'<p>Belum ada perubahan.</p>'}
    </details>
    <div class="actions">${button('export','Unduh catatan','secondary','download')}${archive?'':button('archive','Arsipkan','plain push','archive')}</div>
  </section>`:empty(archive?'Arsip masih kosong':'Belum ada janji','Catatan disimpan di komputer ini.',archive ? button('archiveFilter','Lihat pantauan'):button('add','Tambah janji','primary','plus'))
  app.innerHTML=heading('Promise Tracker','Ikuti janji proyek dari pengumuman sampai bukti penggunaan.',tools)+`<div class="layout tracker">${aside}${detail}</div>`
}

function dialog(title,body) {
  modal.innerHTML=`<div class="row"><h2 id="dialog-title">${esc(title)}</h2><button aria-label="Tutup" class="plain" data-action="close">${icon('close')}</button></div>${body}`
  modal.showModal()
}
function guide() {
  dialog('Cara membaca Nalar',`<p><b>Reality Check</b> membandingkan dua pekan biaya protokol atau dua periode 30 hari untuk AgenC. Data awal adalah contoh historis. Klik Perbarui data untuk meminta angka dari API publik.</p>
  <p>Uji ulang mengeluarkan hari puncak dan hari yang sama sepekan sebelumnya, atau alamat terbesar dari kedua periode. Agar lolos, perubahan harus tetap searah dan minimal 10%. Setidaknya empat dari enam hari lain atau jumlah tugas dari alamat lain perlu searah.</p>
  <p>Grafik logaritmik memakai log₁₀(1 + nilai) untuk menampilkan hari kecil di samping lonjakan besar. Rincian berisi nilai aslinya.</p>
  <p><b>Promise Tracker</b> mencatat janji, target dan URL sumber. Atur repo GitHub publik, PR, tag rilis atau ID program. Periksa sumber untuk mengambil temuan otomatis. Baca bukti sebelum mencatatnya.</p>
  <p>Status hanya berubah dari bukti yang dicatat pada tahap target. Satu transaksi yang mencantumkan alamat belum membuktikan penggunaan fitur. Tenggat memakai waktu UTC.</p>
  <p>Data janji tersimpan lokal. Tidak ada penandatanganan, akses wallet, atau pengiriman pesan.</p>`)
}
const field = (name,label,placeholder='',value='',attr='required') =>
  `<label>${label}<input name="${name}" placeholder="${esc(placeholder)}" value="${esc(value)}" ${attr}></label>`
const dropdown = (name,label,value) => `<label>${label}<select name="${name}">${Object.entries(stages).map(([id,title])=>`<option value="${id}" ${value===id?'selected':''}>${title}</option>`).join('')}</select></label>`
function form(kind,title,fields,action='Simpan',extra='') {
  dialog(title,`<form data-kind="${kind}">${fields}${extra}<div class="warn" role="alert" hidden></div>
    <div class="actions">${button('close','Batal','plain push')}<button class="primary" type="submit">${action}</button></div></form>`)
  const cancel = modal.querySelector('[data-action="close"].push')
  cancel.type='button'
  modal.querySelector('input:not([type=hidden]),select')?.focus()
}
function addPromise(project='') {
  form('add','Tambah janji',field('project','Proyek','Nama proyek',project,'required maxlength="60"')+
    field('title','Janji yang bisa diperiksa','Contoh, fitur ekspor sudah tersedia','','required maxlength="180"')+
    field('source','URL pengumuman','https://…','','required type="url"')+
    `<div class="cols">${field('announced','Diumumkan','',today(),`required type="date" max="${today()}"`)}
    ${field('due','Target (opsional)','','','type="date"')}</div>`+dropdown('target','Target bukti','mainnet')+
    '<small>Tambahkan sumber GitHub atau program Solana melalui Atur sumber setelah menyimpan.</small>','Mulai pantau')
}
function targets(p) {
  form('targets','Atur sumber',`<small>Masukkan hanya sumber publik yang berkaitan dengan janji ini. Setiap kolom opsional.</small>`+
    field('repo','Repo GitHub','pemilik/proyek',p.repo,'')+
    `<div class="cols">${field('pr','Nomor PR','15657',p.pr,'type="number" min="1"')}${field('tag','Tag rilis','v4.3.2',p.tag,'')}</div>`+
    field('programId','ID program Solana','Alamat program mainnet',p.programId,'')+
    '<small>Periksa sumber memakai API GitHub untuk PR dan rilis, serta RPC publik Solana untuk program. Riwayat lama tetap disimpan.</small>')
}
function record(p, observation={}) {
  form('proof','Catat bukti',dropdown('stage','Tahap yang dibuktikan',observation.stage??p.target)+
    field('title','Judul bukti','Apa yang terjadi?',observation.title,'required maxlength="180"')+
    field('url','URL bukti','https://…',observation.url,'type="url" required')+
    field('date','Tanggal bukti','',observation.date??today(),`type="date" min="${p.announced}" max="${today()}" required`)+
    field('detail','Kaitan dengan janji','Jelaskan bagian yang membuktikan janji','','required maxlength="600"')+
    '<small>Catatan ini merupakan penilaianmu. Bukti untuk tahap target akan memperbarui status janji.</small>','Catat bukti')
}
function download(filename,body) {
  const url=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url
  a.download=filename
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
async function mutate(action, input={}) {
  promises=await request('promises',{...input,id:chosen,action})
  if (action==='add') {archive=false;chosen=promises[0].id;location.hash='promises'}
  if (action==='restore') archive=false
  if (modal.open) modal.close()
  draw()
  if (action==='inspect') notice('Pemeriksaan selesai. Tinjau temuan dan kendala di bawah.')
  else notice('Catatan lokal diperbarui.')
}
async function run(btn,fn) {
  if (busy) return
  busy=true
  btn.disabled=true
  const old = btn.innerHTML
  btn.textContent='Memeriksa…'
  try { await fn() }
  catch (error) {
    const warn=modal.open && modal.querySelector('.warn')
    if (warn) {warn.textContent=error.message;warn.hidden=false}
    else notice(error.message)
  } finally {btn.innerHTML=old;btn.disabled=false;busy=false}
}
document.addEventListener('submit',e=>{
  e.preventDefault()
  const form=e.target
  const fields=Object.fromEntries(new FormData(form))
  run(form.querySelector('[type=submit]'),()=>mutate(form.dataset.kind,fields))
})
document.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-action]')
  if (!btn) return
  const {action,value}=btn.dataset
  if (action==='close') {modal.close();return}
  if (busy) return
  const p=active()
  switch(action) {
    case 'guide': return guide()
    case 'linear':case 'log':logScale=action==='log';return chart()
    case 'project':selected=value;logScale=undefined;break
    case 'trackProject':return addPromise(current().name)
    case 'openCheck':selected=value;logScale=undefined;location.hash='reality';break
    case 'download':return download('nalar-'+report.mode+'-'+report.end+'.md',report.markdown)
    case 'live':return run(btn,async()=>{report=await request('live',{});logScale=undefined;draw();notice('Data diperbarui hingga '+date(report.end)+' UTC.')})
    case 'sample':report=sample;logScale=undefined;break
    case 'select':chosen=value;break
    case 'add':return addPromise()
    case 'targets':return targets(p)
    case 'proof':return record(p)
    case 'review':return record(p,p.observations[Number(value)])
    case 'inspect':case 'restore':case 'archive':return run(btn,()=>mutate(action))
    case 'withdraw':return form('withdraw','Tarik bukti','<p>Bukti tetap terlihat di riwayat dan tidak lagi menentukan status janji.</p>','Tarik bukti',`<input type="hidden" name="proofId" value="${esc(value)}">`)
    case 'archiveFilter':archive=!archive;break
    case 'export':return download('nalar-'+p.id+'.json',JSON.stringify(p,null,2))
    case 'reload':location.reload();return
  }
  draw()
})
window.addEventListener('hashchange',()=>{modal.close();draw()})
window.addEventListener('resize',chart)
try {
  ;[sample,promises]=await Promise.all([request('demo'),request('promises')])
  report=sample
  draw()
} catch (err) {
  app.innerHTML=empty('Data belum terbaca',err.message,button('reload','Muat ulang'))
}

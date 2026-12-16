const $ = selector => document.querySelector(selector)
const app = $('#app')
const modal = $('#dialog')
const chars = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}
const esc = v => String(v ?? '').replace(/[&<>"']/g, c=>chars[c])
const today = () => new Date().toISOString().slice(0,10)
const df = new Intl.DateTimeFormat('en-US',{day:'numeric', month:'short',year:'numeric',timeZone:'UTC'})
const timeFormat = new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'medium',hourCycle:'h23',timeZone:'UTC'})
const scanTime = new Intl.DateTimeFormat('en-US',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'})
const timestamp = value => Number.isFinite(Date.parse(value)) ? timeFormat.format(new Date(value)) + ' UTC' : 'Time unavailable'
const shortDate = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const date = v => v ? df.format(new Date(v)) : 'No deadline'
const icons = {
  clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  alert:'M12 6v8M12 18v.1',
  refresh:'M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-14-4M4 14a8 8 0 0 0 14 4',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  link:'M10 6H5v13h13v-5M13 4h7v7M20 4 10 14',
  right:'m9 6 6 6-6 6', close:'m6 6 12 12M18 6 6 18', plus:'M12 4v16M4 12h16',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4', check:'m4 12 5 5 11-11',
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
const verdicts = {fragile:'Fragile claim',holds:'Holds up',flat:'Small change',insufficient:'Insufficient evidence'}
const stages = {code:'PR merged',release:'Release',mainnet:'Mainnet',usage:'Feature usage'}
const isTracker = () => location.hash === '#promises'
let sample, report, selected = 'hylo', promises = [], chosen, archive = false, logScale, timer
let discovery, syncing = false, syncFailed = false, nextSync = 0
let busy = false, projectQuery = '', promiseQuery = ''
const active = () => promises.find(p=>p.id===chosen)
// A live project may be absent from the sample. Keep the user's selection
// so returning to live data restores it unless they choose another project.
const current = () => report.items.find(i=>i.id===selected) ?? report.items.find(i=>i.id==='hylo') ?? report.items[0]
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
  if (!r.ok) throw new Error(data.error || 'Could not load data.')
  return data
}
function heading(title,desc,buttons) {
  return `<div class="section-heading"><div><h1>${title}</h1><p>${esc(desc)}</p></div><div class="tools">${buttons}</div></div>`
}
function guideCard() {
  return `<div class="tip"><h3>${isTracker()?'What counts as evidence?':'Why check again?'}</h3><p>${isTracker()?'A release can include code for a feature that’s still disabled.':'One busy day can change the trend for an entire week.'}</p>${button('guide','How it works')}<img src="/nalar.png" alt=""></div>`
}
function draw() {
  document.querySelectorAll('nav a').forEach(a=>{
    if (a.hash === (isTracker()?'#promises':'#reality')) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  })
  document.title = (isTracker()?'Promise Tracker':'Reality Check') + ' · Nalar'
  if (!report) return
  if (!isTracker()) return drawReality()
  drawTracker()
  syncPublicChecks()
}

const projectLogo = id => id ? `<img class="symbol" src="/logos/${esc(id)}" alt="" width="36" height="36">` : ''
const searchKey = value => value.toLowerCase().replace(/[\s._-]+/g,'')
function showProjects(scrollTop=0,focus=false) {
  const list = $('#project-list'), count = $('#project-count'), query = searchKey(projectQuery)
  const activeId = current().id
  const choices = []
  for (const x of report.items) {
    if (!searchKey(x.name).includes(query) && !searchKey(x.id).includes(query)) continue
    choices.push(`<button class="choice" aria-pressed="${x.id===activeId}" data-action="project" data-value="${esc(x.id)}" title="${esc(x.name)}">
      ${projectLogo(x.id)}<span class="copy"><strong>${esc(x.name)}</strong><small>${x.unit==='SOL'?'Tasks · 30 days':'Fees · 7 days'}</small></span>${icon('right')}</button>`)
  }
  const total = report.items.length
  count.textContent = query ? choices.length+' of '+total : total+(total===1?' project':' projects')
  fillList(list,choices,scrollTop,focus,'No matching projects')
}
function fillList(list,choices,scrollTop,focus,emptyText) {
  list.innerHTML = choices.join('') || `<p class="no-projects">${emptyText}</p>`
  list.scrollTop = scrollTop
  const picked = list.querySelector('[aria-pressed="true"]')
  if (!picked) return
  // Keep scrolling local to the watchlist. scrollIntoView also moves the page.
  if (picked.offsetTop < list.scrollTop) list.scrollTop = picked.offsetTop
  const bottom = picked.offsetTop + picked.offsetHeight
  if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  if (focus) picked.focus({preventScroll:true})
}

function drawReality() {
  const i = current()
  const scrollTop = $('#project-list')?.scrollTop ?? 0
  const focus = document.activeElement?.matches('[data-action="project"]')
  const tracked = watchlistForProject(i?.name)
  const title = heading('Reality Check','See if a trend holds up without its biggest contributor.',
    `<small>${report.mode==='demo'?'Sample data':'Live data'} · ${date(report.end)} UTC</small>` +
    (report.mode==='live'?button('sample','View sample'):'') + button('live','Refresh data','primary','refresh'))
  const warnings = report.errors.length > 1
    ? `<details class="warn"><summary>Data issues (${report.errors.length})</summary>${report.errors.map(err=>`<p>${esc(err)}</p>`).join('')}</details>`
    : report.errors.map(err=>`<p class="warn">${esc(err)}</p>`).join('')
  if (!i) {
    app.innerHTML = title + warnings + empty('No projects available','Refresh data to check again.')
    return
  }
  const cards = i.checks.map((c,n)=>`<div class="metric"><span class="metric-title">${esc(c.label)}</span><strong class="${n<2&&c.value.startsWith('-')?'neg':n<2&&c.value.startsWith('+')?'pos':''}">${esc(c.value)}</strong></div>`).join('')
  app.innerHTML = title + warnings + `<div class="layout reality">
    <aside><section class="panel side"><div class="row"><h2>Solana projects</h2><span class="count" id="project-count" role="status"></span></div>
      <label class="project-search">${icon('search')}<input type="search" id="project-search" aria-label="Search projects" aria-controls="project-list" placeholder="Search projects" value="${esc(projectQuery)}" autocomplete="off" spellcheck="false"></label>
      <div class="list${report.items.length<=4?' compact':''}" id="project-list"></div></section>${guideCard()}</aside>
    <section class="panel detail" aria-label="Check results">
      <div class="row"><h2 class="project-name">${projectLogo(i.id)}${esc(i.name)}</h2><span class="tag ${i.verdict}">${verdicts[i.verdict]}</span></div>
      <p class="claim">“${esc(i.claim)}”</p>
      ${cards ? `<div class="metrics">${cards}</div>
        <div class="row chart-title"><div><h3>${i.unit==='SOL'?'Completed task value':'Daily fees'} (${i.unit})</h3>
        <p>${date(i.prior)} – ${date(i.end)} UTC</p></div>
        <div class="tabset" role="group" aria-label="Chart scale">${button('linear','Linear','')}${button('log','Logarithmic','')}</div></div>
        <figure><div id="chart"></div><figcaption class="chart-foot"><div class="legend"><span>Previous</span><span>Current</span>${i.peakDate?'<span>Peak day</span>':''}</div><span id="reading" aria-live="polite"></span></figcaption></figure>`:''}
      <div class="finding"><h3>${esc(i.headline)}</h3><p>${esc(i.explanation)}</p></div>
      <p class="note">${esc(i.caveat)}</p>
      ${cards?`<details><summary>Calculation details</summary>${i.checks.map(c=>`<p><b>${esc(c.label)}</b> · ${esc(c.note)}</p>`).join('')}
        <p>Data retrieved ${timestamp(i.observedAt)}.</p><table><thead><tr><th>Date (UTC)</th><th>${i.unit}</th></tr></thead>
        <tbody>${i.series.map(s=>`<tr><td>${date(s.date)}</td><td>${s.value.toLocaleString('en-US',{maximumFractionDigits:9})}</td></tr>`).join('')}</tbody></table></details>`:''}
      <div class="actions">${link(i.source,'Data source')}
        ${tracked?button('openPromise','View promise','plain push','',tracked.id):''}
        ${button('trackProject','Track a promise',tracked?'plain':'plain push','plus')}${button('download','Download report','secondary','download')}</div>
    </section></div>`
  showProjects(scrollTop,focus)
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
  const compact = v => v>=1e6?(v/1e6).toLocaleString('en-US',{maximumFractionDigits:1})+'M':v>=1000?(v/1000).toLocaleString('en-US',{maximumFractionDigits:1})+'K':v.toLocaleString('en-US',{maximumFractionDigits:3})
  const read = p => date(p.date)+' · '+p.value.toLocaleString('en-US',{maximumFractionDigits:9})+' '+i.unit
  const marks = useLog && axis >= 3
    ? [0,...Array.from({length:Math.floor(axis)},(_,n)=>10**(n+1)).filter(v=>transform(v)<=axis+.001)]
    : [0,.25,.5,.75,1].map(x=>useLog ? 10**(axis*x)-1 : axis*x)
  const ticks = marks.map(v=>{
    return `<path class="grid" d="M${left} ${y(v)}H${w}"/><text text-anchor="end" x="${left-8}" y="${y(v)+4}">${compact(v)}</text>`
  }).join('')
  const gap = Math.ceil(points.length / (w>530?8:4))
  target.innerHTML = `<svg class="plot" role="group" aria-label="Daily values on a ${useLog?'logarithmic':'linear'} scale. See calculation details for exact values." viewBox="0 0 ${w} ${h}">
    ${ticks}<path class="split" d="M${left+step*points.length/2} 12V${baseline}"/>
    ${points.map((p,n)=>{
      const x=left+step*n, top=y(p.value)
      const caption = shortDate.format(new Date(p.date))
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

// Only the fixed public report is retrieved. Local records are never sent.
async function syncPublicChecks() {
  if (!report || !isTracker() || syncing || busy || Date.now() < nextSync || document.hidden) return
  syncing=true
  const before=promises
  try {
    const result=await request('official',{})
    syncFailed=!result.available
    if (result.discovery || result.available) discovery=result.discovery
    if (promises===before && !busy) promises=result.promises
  } catch {
    syncFailed=true
  } finally {
    syncing=false
    nextSync=Date.now()+(syncFailed?60_000:5*60_000)
    if (isTracker() && !busy && !modal.open && !document.activeElement?.matches('#promise-search')) {
      const open=[...document.querySelectorAll('.tracker details')].map(d=>d.open)
      drawTracker()
      document.querySelectorAll('.tracker details').forEach((d,i)=>{if (i<open.length) d.open=open[i]})
    }
  }
}
setInterval(syncPublicChecks,60_000)
document.addEventListener('visibilitychange',syncPublicChecks)

function officialStatus(p) {
  if (!p.monitored) return ''
  const check=p.automatic
  const stale=check && Date.now()-Date.parse(check.at)>3*60*60_000
  const message={
    matched:check?.confirmed?'Official source confirms the target':'Source matches the recorded evidence',
    pending:'Waiting for confirmation',
    changed:'The source has changed. Nalar will check again.',
    unavailable:'Source unavailable. Nalar will retry.',
  }[check?.result]
  const label=check?message:syncFailed || nextSync?'Latest scan unavailable':'Loading latest scan…'
  const warning=stale || syncFailed || ['changed','unavailable'].includes(check?.result)
  return `<div class="auto-check${warning?' delayed':''}" role="status">
    ${icon('clock')}<div><strong>Hourly check</strong> · ${label}
    ${check?`<small>${stale || syncFailed?'Last known result · ':''}${timestamp(check.at)} · ${link(check.url,'Source')}</small>`:''}
    </div></div>`
}
function proofView(proof) {
  return `<div class="evidence">${link(proof.url,proof.title)}
    ${date(proof.date)} · ${proof.withdrawn?'Withdrawn':proof.kind==='manual'?'Personal note':proof.kind==='automatic'?'Automatic match':'Public reference'}
    <p>${esc(proof.detail)}</p>${!proof.withdrawn&&proof.kind==='manual'?button('withdraw','Withdraw evidence','link','',proof.id):''}</div>`
}
function trail(p) {
  const labels = {announcement:p.sample?'Public source':'Announced',...stages}
  return `<ol class="trail">${Object.entries(labels).map(([stage,label],idx)=>{
    const entries = p.proofs.filter(x=>x.stage===stage)
    const done = stage==='announcement' || entries.some(x=>!x.withdrawn)
    return `<li><span class="step ${done?'done':''}">${done?icon('check'):idx+1}</span>
      <h3>${label} ${stage===p.target?'<small>Target</small>':''}</h3>
      ${stage==='announcement'?link(p.source,p.sample?'View source':'View announcement'):''}
      ${entries.map(proofView).join('')}
      ${done?'':'<p>No evidence recorded yet.</p>'}</li>`
  }).join('')}</ol>`
}
function findings(p) {
  if (!p.observations.length && (!p.lastCheck || (p.monitored && !p.lastCheck.errors.length))) return ''
  return `<details ${p.lastCheck?'open':''}><summary>Source findings (${p.observations.length})</summary>
    <p>Read each source before recording a finding as evidence. Only evidence you confirm affects the status.</p>
    ${p.lastCheck?`<p>Last checked ${timestamp(p.lastCheck.observedAt)}</p>${p.lastCheck.errors.map(e=>`<p class="warn">${esc(e)}</p>`).join('')}`:''}
    ${p.observations.map((o,n)=>`<div class="evidence">${link(o.url,o.title)}${date(o.date)} · ${esc(o.detail)}
        ${p.proofs.some(x=>x.stage===o.stage && x.url===o.url && !x.withdrawn)?'<p>Already recorded</p>':button('review','Review and record','link','',n)}</div>`).reverse().join('')}</details>`
}

// A protocol and its tracked product share a logo, but only the product
// name should link a promise to a specific Reality Check.
const brandLogos = new Map([
  ['solana','solana'], ['sns','solana-name-service'], ['meteora','meteora-damm-v2'],
  ['jupiter','jupiter-perpetual-exchange'], ['jito','jito-liquid-staking'],
  ['sanctum','sanctum-reserve'], ['marinade','marinade-liquid-staking'],
  ['drift','drift-staked-sol'], ['marginfi','marginfi-lending'],
  ['phantom','phantom-wallet'], ['ondo','ondo-yield-assets'], ['ondofinance','ondo-yield-assets'],
])
function promiseLogo(project) {
  const name = searchKey(project)
  const item = report.items.find(x=>searchKey(x.name)===name || searchKey(x.id)===name)
  return projectLogo(item?.id ?? brandLogos.get(name))
}

// Put newly discovered promises together and keep private additions above them.
const promiseRank = p => !p.sample ? 0 : p.discoveredAt ? 1 : p.project==='Solana' ? 3 : 2
const byPromise = (a,b) => promiseRank(a)-promiseRank(b) || (b.discoveredAt??'').localeCompare(a.discoveredAt??'')
const watchlist = () => promises.filter(p=>p.archived===archive).sort(byPromise)
const watchlistForProject = name => promises.filter(p=>!p.archived && p.project===name).sort(byPromise)[0]

const staleDiscovery = () => syncFailed || !Number.isFinite(Date.parse(discovery?.at)) || Date.now()-Date.parse(discovery.at)>3*60*60_000
const fromX = p => p.discoveredAt && /^https:\/\/x\.com\/\w+\/status\/\d+\b/i.test(p.source)

function discoverySummary(visible) {
  if (archive || !discovery) return ''
  const count=visible.filter(p=>p.discoveredAt).length
  const stale=staleDiscovery()
  const {x,at}=discovery
  const partial=discovery.checked<discovery.total || (x && x.checked<x.total)
  const stamp=stale?'Last known scan':'Checked '+scanTime.format(new Date(at))+' UTC'
  return `<div class="discovery">
    <span class="coverage" title="${timestamp(at)}">${icon('clock')}${esc(discovery.checked)}/${esc(discovery.total)} feeds
      ${x?`<span title="Public X profiles checked for visible posts">· ${esc(x.checked)}/${esc(x.total)} X profiles</span>`:stale?' · Last known':''}
      ${x?.local?`<span title="These additional checks run on this device while the tracker is open">+ ${esc(x.local)} local</span>`:''}
    </span>
    ${x?`<small class="${stale?'delayed':''}" title="${timestamp(at)}">${stamp}</small>`:''}
    ${count?button('detected',count+' auto-detected','link'):partial?'<small class="delayed">Partial scan</small>':'<small>None detected</small>'}
  </div>`
}

function xProfiles(project) {
  const profiles=discovery?.x?.profiles?.filter(profile=>profile.project===project)
  if (!profiles?.length) return ''
  // A quiet account can have an old post even when the profile check is fresh.
  const stale=staleDiscovery()
  return `<section class="x-profiles" aria-label="Public X profiles"><strong>X</strong><ul>
    ${profiles.map(({handle,checked,latest,postedAt,checkedAt,localAt})=>{
      const issue=localAt ? (Date.now()-Date.parse(localAt)>3*60*60_000?'Last local scan':'') :
        !checked?'Check unavailable':stale?'Last known scan':''
      const when=Number.isFinite(Date.parse(postedAt))
        ? `<time datetime="${esc(postedAt)}" title="${timestamp(postedAt)}">${date(postedAt)} UTC</time>`:''
      return `<li>${link('https://x.com/'+handle,'@'+handle)}
        ${localAt && !issue?`<span title="${timestamp(localAt)}">Local check · ${scanTime.format(new Date(localAt))} UTC</span>`:''}
        ${issue?`<span class="delayed">${issue}${checkedAt?' · Last checked '+timestamp(checkedAt):''}</span>`:''}
        ${latest?`${link(latest,issue?'Last known post':'Latest visible post')}${when}`:!issue?'<span>No post visible</span>':''}
      </li>`
    }).join('')}
  </ul></section>`
}
function showPromises(scrollTop=0,focus=false) {
  const list=$('#promise-list'), query=searchKey(promiseQuery), visible=watchlist()
  const matches=visible.filter(p=>searchKey(p.project+' '+p.title+' '+p.status+(p.discoveredAt?' auto-detected':'')).includes(query))
  $('#promise-count').textContent=query ? matches.length+' of '+visible.length :
    visible.length+(visible.length===1?' promise':' promises')
  const choices=matches.map(p=>`<button class="choice" data-action="select" data-value="${esc(p.id)}" aria-pressed="${p.id===chosen}" title="${esc(p.project)} · ${esc(p.title)} · ${esc(p.status)}">
    ${promiseLogo(p.project)}<span class="copy"><strong>${p.discoveredAt?'<span class="detected">Auto</span>':''}${esc(p.project)}</strong><small>${esc(p.title)}</small></span>
    <span class="promise-state ${p.late?'late':p.supported?'confirmed':''}" role="img" aria-label="${esc(p.status)}" title="${esc(p.status)}">${icon(p.late?'alert':p.supported?'check':'clock')}</span></button>`)
  fillList(list,choices,scrollTop,focus,visible.length?'No matching promises':'')
}

function drawTracker() {
  const scrollTop=$('#promise-list')?.scrollTop ?? 0
  const focus=document.activeElement?.matches('[data-action="select"]')
  const visible = watchlist()
  const p=visible.find(item=>item.id===chosen) ?? visible[0]
  const related=report.items.find(x=>x.name.toLowerCase()===p?.project.toLowerCase())
  chosen=p?.id
  const tools=button('archiveFilter',archive?'View watchlist':'Archive ('+promises.filter(x=>x.archived).length+')','secondary','archive')+button('add','Add promise','primary','plus')
  const aside=`<aside><section class="panel side">
    <div class="row"><h2>${archive?'Archive':'Watchlist'}</h2><span class="count" id="promise-count" role="status"></span></div>
    <label class="project-search">${icon('search')}<input type="search" id="promise-search" aria-label="Search promises or projects" aria-controls="promise-list" placeholder="Search projects or promises" value="${esc(promiseQuery)}" autocomplete="off" spellcheck="false"></label>
    ${discoverySummary(visible)}
    <div class="list" id="promise-list"></div>
  </section>${guideCard()}</aside>`
  const detail = p ? `<section class="panel detail">
    <div class="subline">${promiseLogo(p.project)}${esc(p.project)} · ${p.discoveredAt?'Auto-detected':p.sample?'Public watchlist':'Local record'}${fromX(p)?' on X':''}</div>
    <div class="row title-row"><h2>${esc(p.title)}</h2><span class="tag ${p.supported?'holds':p.late?'fragile':'flat'}">${esc(p.status)}</span></div>
    <div class="row meta"><span><small>${p.undated?'First seen':p.sample?'Source date':'Announced'}</small>${date(p.announced)}</span><span><small>Deadline</small>${date(p.due)}</span><span><small>Target stage</small>${stages[p.target]}</span></div>
    ${p.discoveredAt?`<p class="info">Detected${p.localDetection?' locally':''} ${timestamp(p.discoveredAt)}. Nalar inferred the target from the announcement. ${link(p.source,fromX(p)?'Read the X post':'Read the source')}</p>`:''}
    ${officialStatus(p)}
    ${xProfiles(p.project)}
    ${p.note?`<p class="info">${esc(p.note)} ${p.reference ? link(p.reference,'Related source'):''}</p>`:''}
    ${related?`<div class="info">Reality Check · ${date(report.end)} ${report.mode==='demo'?'(sample)':''} · ${esc(related.headline)}
      ${button('openCheck','View project data','link','',related.id)}
      <p>Project totals alone can’t show whether people use this feature.</p></div>`:''}
    <div class="tools actions">${archive?button('restore','Restore to watchlist','primary'):
      (p.canInspect?button('inspect','Check sources','primary','refresh'):'')+button('targets','Set sources')+button('proof','Record evidence',p.canInspect?'secondary':'primary','plus')}</div>
    ${findings(p)}
    ${trail(p)}
    <details><summary>Local history (${p.history.length})</summary>
      ${p.history.map(x=>`<p>${timestamp(x.at)} · ${esc(x.message)}</p>`).join('')||'<p>No changes yet.</p>'}
    </details>
    <div class="actions">${button('export','Export record','secondary','download')}${archive?'':button('archive','Archive','plain push','archive')}</div>
  </section>`:empty(archive?'Your archive is empty':'No promises yet','Nalar saves your records on this computer.',archive ? button('archiveFilter','View watchlist'):button('add','Add promise','primary','plus'))
  app.innerHTML=heading('Promise Tracker','Track a project’s promises from announcement to real-world use.',tools)+`<div class="layout tracker">${aside}${detail}</div>`
  showPromises(scrollTop,focus)
}

function dialog(title,body) {
  modal.innerHTML=`<div class="row"><h2 id="dialog-title">${esc(title)}</h2><button aria-label="Close" class="plain" data-action="close">${icon('close')}</button></div>${body}`
  modal.showModal()
}
function guide() {
  dialog('How Nalar works',`<p><b>Reality Check</b> compares two weeks of protocol fees or two 30-day periods of completed tasks for AgenC. Start with a historical sample or choose <b>Refresh data</b> to get the latest figures from public APIs.</p>
  <p>Nalar excludes the peak day and the same weekday a week earlier. For AgenC, it excludes the largest task creator from both periods. A trend holds up if the change is at least 10% in the same direction before and after that adjustment. At least four of the other six weekdays must follow the trend. For AgenC, the task count from other creators must follow it.</p>
  <p>The logarithmic chart uses log₁₀(1 + value) so you can see quieter days alongside large spikes. Open <b>Calculation details</b> for the original values.</p>
  <p><b>Promise Tracker</b> saves a commitment, its target stage, and a link to the announcement. Use <b>Set sources</b> to add a public GitHub repository with a PR number or release tag, or a Solana program ID. Select <b>Check sources</b> and review the findings before recording evidence.</p>
  <p>Nalar scans project feeds and public X profiles hourly. The counts show which sources responded. Only posts visible to the scanner can appear, so it may miss some announcements. The first scan sets a baseline. <b>Auto-detected</b> means an announcement matched a rule. Delivery still needs separate evidence.</p>
  <p>The public monitor checks official sources hourly. Nalar can match a specific release or activation for Save, Phantom and SNS. The automatic date shows when the source first matched. Other public source checks confirm earlier evidence.</p>
  <p>Only evidence recorded at the target stage counts toward the promise. A program address in a transaction alone doesn’t prove someone used the feature. Deadlines use UTC.</p>
  <p><b>Daily brief</b> opens the public report on GitHub. Nalar checks the public watchlist hourly and publishes each day’s brief after 08:00 Jakarta time. You can also ${link('https://github.com/Blanksite/nalar/blob/nalar-reports/latest.md','view the latest scan')}.</p>
  <p>Promises you add here stay on this computer. Nalar never accesses your wallet or signs transactions.</p>`)
}
const field = (name,label,placeholder='',value='',attr='required') =>
  `<label>${label}<input name="${name}" placeholder="${esc(placeholder)}" value="${esc(value)}" ${attr}></label>`
const dropdown = (name,label,value) => `<label>${label}<select name="${name}">${Object.entries(stages).map(([id,title])=>`<option value="${id}" ${value===id?'selected':''}>${title}</option>`).join('')}</select></label>`
function form(kind,title,fields,action='Save',extra='') {
  dialog(title,`<form data-kind="${kind}">${fields}${extra}<div class="warn" role="alert" hidden></div>
    <div class="actions">${button('close','Cancel','plain push')}<button class="primary" type="submit">${action}</button></div></form>`)
  const cancel = modal.querySelector('[data-action="close"].push')
  cancel.type='button'
  modal.querySelector('input:not([type=hidden]),select')?.focus()
}
function addPromise(project='') {
  form('add','Add promise',field('project','Project','Project name',project,'required maxlength="60"')+
    field('title','What did the project promise?','e.g. Users will be able to export reports','','required maxlength="180"')+
    field('source','Announcement URL','https://…','','required type="url"')+
    `<div class="cols">${field('announced','Announced','',today(),`required type="date" max="${today()}"`)}
    ${field('due','Deadline (optional)','','','type="date"')}</div>`+dropdown('target','Target stage','mainnet')+
    '<small>Once you save, use Set sources to add a GitHub repository or Solana program.</small>','Start tracking')
}
function targets(p) {
  form('targets','Set sources',`<small>Add public sources for this promise. All fields are optional.</small>`+
    field('repo','GitHub repository','owner/repository',p.repo,'')+
    `<div class="cols">${field('pr','PR number','15657',p.pr,'type="number" min="1"')}${field('tag','Release tag','v4.3.2',p.tag,'')}</div>`+
    field('programId','Solana program ID','Mainnet program address',p.programId,'')+
    '<small>Nalar checks pull requests and releases through GitHub’s API and programs through Solana’s public RPC. Changing sources preserves your history.</small>')
}
function record(p, observation={}) {
  form('proof','Record evidence',dropdown('stage','Evidence stage',observation.stage??p.target)+
    field('title','Evidence title','What happened?',observation.title,'required maxlength="180"')+
    field('url','Evidence URL','https://…',observation.url,'type="url" required')+
    field('date','Event date','',observation.date??today(),`type="date" min="${p.announced}" max="${today()}" required`)+
    field('detail','How does this support the promise?','Describe what the source confirms','','required maxlength="600"')+
    '<small>This records your assessment. Evidence for the target stage updates the promise status.</small>','Record evidence')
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
  if (['add','archive','restore'].includes(action)) promiseQuery=''
  if (action==='add') {archive=false;chosen=promises[0].id;location.hash='promises'}
  if (action==='restore') archive=false
  if (modal.open) modal.close()
  draw()
  if (action==='inspect') notice(active()?.monitored?'Source check finished.':'Check complete. Review the findings and any errors below.')
  else notice('Saved on this computer.')
}
async function run(btn,fn) {
  if (busy) return
  busy=true
  btn.disabled=true
  const old = btn.innerHTML
  btn.textContent=btn.type==='submit'?'Saving…':'Checking…'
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
app.addEventListener('input',e=>{
  if (e.target.id==='promise-search') {
    promiseQuery=e.target.value
    return showPromises()
  }
  if (e.target.id!=='project-search') return
  projectQuery=e.target.value
  showProjects()
})
app.addEventListener('keydown',e=>{
  if (!['project-search','promise-search'].includes(e.target.id) || e.isComposing || busy) return
  const list=document.getElementById(e.target.getAttribute('aria-controls'))
  const first=list.querySelector('.choice')
  if (!first || (e.key!=='ArrowDown' && !(e.key==='Enter' && e.target.value.trim()))) return
  e.preventDefault()
  list.scrollTop=0
  first.focus({preventScroll:true})
  if (e.key==='Enter') first.click()
})
function showReport(next) {
  if (report.mode!==next.mode || !next.items.some(x=>x.id===selected)) projectQuery=''
  report=next
  logScale=undefined
  draw()
}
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
    case 'openPromise':chosen=value;archive=false;promiseQuery='';location.hash='promises';break
    case 'openCheck':selected=value;projectQuery='';logScale=undefined;location.hash='reality';break
    case 'download':return download('nalar-'+report.mode+'-'+report.end+'.md',report.markdown)
    case 'live':return run(btn,async()=>{showReport(await request('live',{}));notice('Data updated through '+date(report.end)+' UTC.')})
    case 'sample':return showReport(sample)
    case 'detected':promiseQuery='auto-detected';chosen=watchlist().find(p=>p.discoveredAt)?.id;break
    case 'select':chosen=value;break
    case 'add':return addPromise()
    case 'targets':return targets(p)
    case 'proof':return record(p)
    case 'review':return record(p,p.observations[Number(value)])
    case 'inspect':case 'restore':case 'archive':return run(btn,()=>mutate(action))
    case 'withdraw':return form('withdraw','Withdraw evidence','<p>This evidence will stay in your history and no longer count toward the promise.</p>','Withdraw evidence',`<input type="hidden" name="proofId" value="${esc(value)}">`)
    case 'archiveFilter':archive=!archive;promiseQuery='';break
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
  app.innerHTML=empty('Couldn’t load Nalar',err.message,button('reload','Reload'))
}

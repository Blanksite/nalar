import { createServer } from 'node:http'
import { readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { collect } from './sources.mjs'
import { day, projects } from './checks.mjs'
import { reality, renderReality } from './reality.mjs'
import { readPublicSnapshot } from './official-checks.mjs'
import { localProfiles } from './discovery.mjs'
import { tracker } from './tracker.mjs'
import demo from '../examples/watchlist.json' with { type:'json' }

const root = fileURLToPath(new URL('../',import.meta.url))
const assets = new Map(['index.html','style.css','app.js','jakarta.woff2'].map(n=>['/'+n,'web/'+n]))
assets.set('/','web/index.html')
assets.set('/nalar.png','assets/nalar.png')
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.woff2':'font/woff2','.png':'image/png',
  '.webp':'image/webp','.svg':'image/svg+xml'}

for (const file of readdirSync(join(root,'assets/projects'))) {
  const id = /^([a-z0-9-]+)\.(?:png|webp|svg)$/.exec(file)?.[1]
  if (id === 'solana' || Object.hasOwn(projects,id)) assets.set('/logos/'+id,'assets/projects/'+file)
}

export function overview(data, mode) {
  const end = day(data.observedAt.slice(0,10),-1)
  const items = ['hylo', ...Object.keys(projects).filter(id=>id!=='hylo')].map(id=>reality(data,id,end))
  return { end, observedAt:data.observedAt, mode, items, errors:data.errors, markdown:renderReality(items) }
}

async function jsonBody(req) {
  let bytes = 0
  const parts = []
  for await (const part of req) {
    bytes += part.length
    if (bytes > 16384) throw new Error('Form data exceeds 16 KiB.')
    parts.push(part)
  }
  try {
    const input = JSON.parse(Buffer.concat(parts).toString('utf8'))
    if (input && typeof input === 'object' && !Array.isArray(input)) return input
  } catch {}
  throw new Error('Invalid form data.')
}

export function buildServer({folder=join(root,'.nalar'), gather=collect, inspect, now, fetchImpl=fetch}={}) {
  const store = tracker(folder,{inspect,now,fetchImpl})
  const supplement=localProfiles()
  let refresh, sync, discovery, nextSync = 0
  async function syncPublicChecks() {
    if (Date.now() < nextSync) return true
    sync ??= readPublicSnapshot({fetchImpl,now}).then(async results=>{
      const { checks } = results
      if (results.discovery) {
        const {items, checked, total, at, x} = await supplement(results.discovery,results.xBaseline,fetchImpl,now)
        discovery = { checked, total, at, count:items.length, x }
        store.sync(checks, items)
      } else store.sync(checks)
      nextSync = Date.now() + 5*60_000
      return true
    }).catch(()=>false).finally(()=>{sync=null})
    return sync
  }
  const server = createServer(async(req,res)=>{
    const port = server.address().port
    const host = req.headers.host
    const url = req.url
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'")
    function reply(code, value) {
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(value))
    }
    if (!['127.0.0.1:'+port,'localhost:'+port].includes(host) ||
        (req.headers.origin && req.headers.origin !== 'http://'+host)) return reply(403,{error:'This request origin is not allowed.'})
    try {
      if (req.method === 'GET' && assets.has(url)) {
        const path = assets.get(url)
        const body = await readFile(join(root,path))
        if (url.startsWith('/logos/')) res.setHeader('Cache-Control','private, max-age=86400')
        res.writeHead(200,{'Content-Type':mime[extname(path)]})
        return res.end(body)
      }
      if (req.method === 'GET' && url === '/api/demo') return reply(200,overview(demo,'demo'))
      if (req.method === 'GET' && url === '/api/promises') return reply(200,await store.list())
      if (req.method === 'POST') {
        if (req.headers['x-nalar-local'] !== '1' || req.headers['content-type'] !== 'application/json')
          return reply(403,{error:'Requests must come from Nalar.'})
        const input = await jsonBody(req)
        if (url === '/api/official') {
          const available = await syncPublicChecks()
          return reply(200,{available, discovery, promises:await store.list()})
        }
        if (url === '/api/live') {
          refresh ??= Promise.resolve().then(()=>gather()).then(d=>overview(d,'live')).catch(()=>null).finally(()=>{refresh=null})
          const result = await refresh
          if (!result || result.errors.length >= result.items.length || (result.errors.length && result.items.every(item=>!item.checks.length))) return reply(502,{error:'Couldn’t reach any data sources. Check your connection and try again.'})
          return reply(200,result)
        }
        if (url === '/api/promises') return reply(200,await store.change(input.action,input))
      }
      return reply(404,{error:'Page not found.'})
    } catch (e) {
      const hidden = e.code || e instanceof TypeError || e instanceof SyntaxError
      return reply(hidden?500:400,{error:hidden?'Couldn’t process the request. Check the data and storage permissions.':e.message})
    }
  })
  return server
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4177)
  const server = buildServer()
  server.on('error',err=>{
    console.error(err.code === 'EADDRINUSE' ? 'Port already in use. Set PORT or stop the running Nalar server.' : err.message)
    process.exitCode = 1
  })
  server.listen(port,'127.0.0.1',()=>console.log('Nalar is running at http://127.0.0.1:'+server.address().port))
}

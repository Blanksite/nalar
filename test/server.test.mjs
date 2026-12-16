import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, readdir, readFile, rm, rmdir } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import demo from '../examples/watchlist.json' with { type: 'json' }
import { projects } from '../src/projects.mjs'
import { checkOfficial } from '../src/official-checks.mjs'
import publicRecords from '../config/promises.json' with { type:'json' }
import { buildServer } from '../src/server.mjs'

const now = new Date('2026-12-16T06:30:00.000Z')
const add = {
  action: 'add', project: 'Example', title: 'Publish the first version',
  announced: '2026-12-01', due: '2026-12-20', source: 'https://example.org/announcement',
  target: 'release', repo: 'example/demo', tag: 'v1.0.0',
}
const proof = {
  stage: 'release', title: 'First version', url: 'https://example.org/release',
  date: '2026-12-10', detail: 'The release notes include the promised feature.',
}

// Only the local HTTP transport is real. No test contacts a data or evidence provider.
async function local(t, { fetchImpl, gather = async () => demo, inspect = async () => ({
  observedAt: now.toISOString(), evidence: [proof], errors: [],
}) } = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'nalar-server-'))
  const server = buildServer({ folder, gather, inspect, now, fetchImpl })
  t.after(async () => {
    if (server.listening) await new Promise(resolve => server.close(resolve))
    await rm(join(folder, 'promises.json'), { force: true })
    await rmdir(folder)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  const host = '127.0.0.1:' + port
  const headers = { origin: 'http://' + host, 'x-nalar-local': '1', 'content-type': 'application/json' }

  // node:http lets us preserve the exact request path and Host header.
  async function send(path, { method = 'GET', headers, body } = {}) {
    const req = request({ hostname: '127.0.0.1', port, path, method, headers, agent: false })
    const response = once(req, 'response')
    req.end(body)
    const [res] = await response
    const parts = []
    for await (const part of res) parts.push(part)
    const bytes = Buffer.concat(parts)
    const json = res.headers['content-type']?.startsWith('application/json') ? JSON.parse(bytes) : null
    return { status: res.statusCode, headers: res.headers, bytes, json }
  }
  const post = (path, input) => send(path, { method: 'POST', headers, body: JSON.stringify(input) })
  return { send, post, host, headers }
}

test('demo returns a dated Markdown report, all registered project checks and local-only response headers', async t => {
  const gather = t.mock.fn(async () => demo)
  const { send } = await local(t, { gather })
  const { status, headers, json } = await send('/api/demo')
  assert.equal(status, 200)
  assert.match(headers['content-type'], /^application\/json/)
  assert.equal(headers['cache-control'], 'no-store')
  assert.equal(headers['x-content-type-options'], 'nosniff')
  assert.equal(headers['cross-origin-resource-policy'], 'same-origin')
  assert.equal(headers['referrer-policy'], 'no-referrer')
  assert.match(headers['content-security-policy'], /frame-ancestors 'none'/)
  assert.equal(json.mode, 'demo')
  assert.match((await send('/')).bytes.toString(), /<html lang="en">/)
  assert.equal(json.observedAt, demo.observedAt)
  assert.equal(json.end, '2026-12-15')
  assert.deepEqual(json.items.map(item => item.id).sort(), Object.keys(projects).sort())
  assert.match(json.markdown, /^# Nalar · Reality Check/)
  assert.equal(gather.mock.callCount(), 0)
})

test('live mode reports partial coverage and retries after a total provider failure', async t => {
  const observedAt = '2026-12-15T00:00:00.100Z'
  const empty = { observedAt, fees: {}, agenc: null, errors: ['Hylo', 'Orca', 'AgenC', 'Raydium'] }
  const partial = { ...demo, observedAt, agenc: null, errors: ['AgenC — connection failed.'] }
  const replies = [empty, partial, demo]
  const { post } = await local(t, { gather: async () => replies.shift() })
  const failed = await post('/api/live', {})
  assert.equal(failed.status, 502)
  assert.match(failed.json.error, /data sources/)
  const { status, json } = await post('/api/live', {})
  assert.equal(status, 200)
  assert.equal(json.mode, 'live')
  assert.equal(json.end, '2026-12-14')
  assert.deepEqual(json.errors, partial.errors)
  assert.equal(json.items.find(row => row.id === 'agenc').verdict, 'insufficient')
  const recovered = await post('/api/live', {})
  assert.equal(recovered.status, 200)
  assert.deepEqual(recovered.json.errors, [])
  assert.equal(recovered.json.end, '2026-12-15')
})

test('a rejected gather returns a sanitized gateway error and does not poison the next refresh', async t => {
  const gather = t.mock.fn(async () => demo)
  gather.mock.mockImplementationOnce(async () => { throw new Error('private details') })
  const { post } = await local(t, { gather })
  const result = await post('/api/live', {})
  assert.equal(result.status, 502)
  assert.ok(result.json.error)
  assert.doesNotMatch(result.bytes.toString(), /private details|Error:|\.mjs/)
  assert.equal((await post('/api/live', {})).status, 200)
})

test('promises persist across requests and observed evidence requires manual confirmation', async t => {
  const { send, post } = await local(t)
  const before = await send('/api/promises')
  assert.equal(before.status, 200)
  assert.ok(before.json.some(item => item.id === 'votor' && item.status === 'Evidence recorded'))
  const change = input => post('/api/promises', input)
  const added = await change(add)
  assert.equal(added.status, 200)
  assert.equal(added.json.length, before.json.length + 1)
  const { id } = added.json.find(p => p.title === add.title)
  assert.deepEqual((await send('/api/promises')).json, added.json)
  assert.equal((await change(add)).status, 400)
  const edit = async input => {
    const result = await change({ id, ...input })
    assert.equal(result.status, 200)
    return result.json.find(p => p.id === id)
  }
  const checked = await edit({ action: 'inspect' })
  assert.equal(checked.observations[0].seenAt, now.toISOString())
  assert.equal(checked.supported, false)
  const confirmed = await edit({ action: 'proof', ...proof })
  assert.equal(confirmed.supported, true)
  const withdrawn = await edit({ action: 'withdraw', proofId: confirmed.proofs[0].id })
  assert.equal(withdrawn.supported, false)
  assert.equal((await edit({ action: 'archive' })).archived, true)
  const restored = await edit({ action: 'restore' })
  assert.equal(restored.archived, false)
  assert.deepEqual((await send('/api/promises')).json.find(p => p.id === id), restored)
})

test('host, origin, JSON and local header checks run before any live request', async t => {
  const gather = t.mock.fn(async () => demo)
  const { send, host, headers } = await local(t, { gather })
  const other = 'http://example.org'
  assert.equal((await send('/api/demo', { headers: { host: 'example.org' } })).status, 403)
  assert.equal((await send('/api/demo', { headers: { host, origin: other } })).status, 403)
  for (const invalid of [
    { ...headers, origin: other }, { ...headers, origin: 'null' }, { 'content-type': 'application/json' },
    { ...headers, 'x-nalar-local': '0' }, { ...headers, 'content-type': 'text/plain' },
  ]) {
    const res = await send('/api/live', { method: 'POST', headers: invalid, body: '{}' })
    assert.equal(res.status, 403)
  }
  for (const body of ['{', 'null', '[]', JSON.stringify({ text: 'é'.repeat(8192) })]) {
    const res = await send('/api/live', { method: 'POST', headers, body })
    assert.equal(res.status, 400)
  }
  assert.equal((await send('/api/live')).status, 404)
  assert.equal(gather.mock.callCount(), 0)
})

test('unlisted assets and arbitrary paths stay inaccessible', async t => {
  const { send } = await local(t)
  for (const path of ['/kancil.png', '/src/server.mjs', '/.nalar/promises.json', '/package.json',
    '/logos/unknown', '/logos/README.md', '/logos/../nalar.png', '/logos/%2e%2e/package.json',
    '/assets/projects/hylo.png', '/assets/nalar.png', '/../package.json', '/web/../package.json', '/%2e%2e/package.json']) {
    assert.equal((await send(path)).status, 404, path)
  }
})

test('public assets are served with the correct bytes and MIME types', async t => {
  const { send } = await local(t)
  for (const [route, file, mime] of [
    ['/nalar.png', '../assets/nalar.png', 'image/png'],
    ['/style.css', '../web/style.css', 'text/css'],
  ]) {
    const result = await send(route)
    assert.equal(result.status, 200, route)
    assert.equal(result.headers['content-type'].split(';')[0], mime)
    assert.ok(result.bytes.length > 0)
    assert.deepEqual(result.bytes, await readFile(new URL(file, import.meta.url)))
  }
})

test('every project and Solana have one locally served logo', async t => {
  const { send } = await local(t)
  const directory = new URL('../assets/projects/', import.meta.url)
  const files = await readdir(directory)
  const types = { png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp' }
  for (const id of [...Object.keys(projects), 'solana']) {
    const matches = files.filter(file => file.startsWith(id + '.'))
    assert.equal(matches.length, 1, id)
    const file = matches[0]
    const result = await send('/logos/' + id)
    assert.equal(result.status, 200, id)
    assert.equal(result.headers['content-type'], types[file.split('.').at(-1)])
    assert.ok(result.bytes.length > 0)
    assert.deepEqual(result.bytes, await readFile(new URL(file, directory)))
  }
})

test('dashboard sync reads a single fixed public checkpoint and retains private choices', async t => {
  const row = publicRecords.find(p => p.id==='watch-phantom-wallet')
  const official = await checkOfficial(row,{now, fetchImpl:async()=>new Response('Solana post-quantum backup keys are now available in Phantom.')})
  const read = t.mock.fn(async () => Response.json({
    version:1, scannedAt:now.toISOString(), promises:{[row.id]:{official}},
  }))
  const { post, send } = await local(t,{fetchImpl:read})
  const before = await post('/api/promises',add)
  await post('/api/promises',{action:'archive',id:row.id})
  assert.equal(read.mock.callCount(),0)
  const results = await Promise.all([post('/api/official',{}),post('/api/official',{})])
  for (const result of results) {
    assert.equal(result.json.available,true)
    const view = result.json.promises.find(p => p.id===row.id)
    assert.equal(view.archived,true)
    assert.equal(view.status,'Automatic match')
    assert.equal(view.automatic.at,now.toISOString())
    assert.equal(result.json.promises[0].id,before.json[0].id)
  }
  const restored=await post('/api/promises',{action:'restore',id:row.id})
  assert.equal(restored.json.find(p=>p.id===row.id).proofs.length,1)
  assert.equal((await send('/api/promises')).json.find(p=>p.id===row.id).proofs.length,1)
  assert.equal(read.mock.callCount(),1)
  const [url,options]=read.mock.calls[0].arguments
  assert.equal(url,'https://api.github.com/repos/Blanksite/nalar/contents/state.json?ref=nalar-reports')
  assert.equal(options.headers.Accept,'application/vnd.github.raw+json')
  assert.equal(options.body,undefined)
  assert.equal(options.credentials,'omit')
})

test('new public promises sync once, retain the source, and stay archived across refreshes',async t=>{
  const scanTime = new Date(now.getTime()-3600000)
  const row = publicRecords.find(p=>p.id==='watch-phantom-wallet')
  const official = await checkOfficial(row,{now:scanTime,fetchImpl:async()=>new Response('Phantom plans to support Solana backup keys.')})
  const entry={slug:'orca',title:'We will release new vaults on 2027-02-15',source:'https://blog.orca.so/vaults/',
    published:'2026-12-16',at:scanTime.toISOString()}
  const snapshot={version:1,scannedAt:entry.at,promises:{[row.id]:{official}},
    discovery:{version:1,entries:[entry,entry],feeds:{orca:{checkedAt:entry.at}}}}
  const {post,send}=await local(t,{fetchImpl:async()=>Response.json(snapshot)})
  const sync=async()=>(await post('/api/official',{})).json
  const before=(await send('/api/promises')).json
  const result=await sync()
  const found=result.promises.find(p=>p.discoveredAt)
  assert.equal(result.promises.length,before.length+1)
  assert.equal(result.discovery.checked,1)
  assert.equal(result.discovery.at,entry.at)
  assert.equal(result.discovery.count,1)
  assert.equal(found.source,entry.source)
  assert.equal(found.status,'Monitoring')
  assert.equal(found.due,'2027-02-15')
  assert.equal(found.canInspect,false)
  assert.equal(found.supported,false)
  await post('/api/promises',{action:'archive',id:found.id})
  const next=await sync()
  assert.equal(next.promises.filter(p=>p.discoveredAt).length,1)
  assert.equal(next.promises.find(p=>p.id===found.id).archived,true)
})

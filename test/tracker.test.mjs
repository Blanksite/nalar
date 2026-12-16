import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rmdir, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { projects } from '../src/projects.mjs'
import watchlist from '../config/promises.json' with { type:'json' }
import { createPromise, tracker, updatePromise, viewPromise } from '../src/tracker.mjs'

const now = new Date('2026-12-16T19:30:00Z')
const today = now.toISOString().slice(0, 10)
const claim = {
  project: 'Example Project', title: 'Balance export is available on mainnet', target: 'mainnet',
  announced: '2026-12-01', due: '2026-12-15', source: 'https://example.org/announcement',
}
const proof = {
  stage: 'mainnet', date: claim.due, title: 'Mainnet activation', url: 'https://example.org/evidence',
  detail: 'The activation notes list the export feature and launch date.',
}
const programId = 'Vote111111111111111111111111111111111111111'
const make = fields => createPromise({ ...claim, ...fields }, today)
const change = (item, action, input, options) => updatePromise(item, action, input, { now, ...options })

// A failed test must not touch the real archive. Remove only the known fixture.
async function scratch(t) {
  const folder = await mkdtemp(join(tmpdir(), 'nalar-tracker-'))
  const file = join(folder, 'promises.json')
  t.after(async () => {
    if ((await readdir(folder)).includes('promises.json')) await unlink(file)
    await rmdir(folder)
  })
  return { folder, file, store: tracker(folder, { now }) }
}

test('initial samples distinguish Votor activation, pending Rotor and the dated asset target', async t => {
  const { folder, store } = await scratch(t)
  const list = await store.list()
  const votor = list.find(p => p.id === 'votor')
  const rotor = list.find(p => p.id === 'rotor')
  const quantum = list.find(p => p.id === 'post-quantum')
  assert.ok([votor, rotor, quantum].every(p => p.sample && !p.archived))
  assert.match(votor.source, /^https:\/\/github\.com\/solana-foundation\//)
  assert.equal(votor.supported, true)
  assert.equal(votor.canInspect, true)
  assert.equal(votor.proofs.find(p => p.stage === 'mainnet').date, '2026-10-21')
  assert.equal(rotor.source, votor.source)
  assert.equal(rotor.supported, false)
  assert.equal(rotor.due, '')
  assert.equal(quantum.due, '2027-03-31')
  assert.equal(quantum.supported, false)
  await assert.rejects(store.change('withdraw', { id: votor.id, proofId: votor.proofs[0].id }))
  // Listing the bundled samples (and a rejected edit) does not write a file.
  assert.deepEqual(await readdir(folder), [])
})

test('legacy samples and system messages display in English without rewriting manual content or storage', async t => {
  const { store, file } = await scratch(t)
  const seed = await store.list()
  const rows = structuredClone(seed)
  const votor = rows.find(row => row.id === 'votor')
  const rotor = rows.find(row => row.id === 'rotor')
  const quantum = rows.find(row => row.id === 'post-quantum')
  votor.title = 'Aktivasi Votor di mainnet'
  votor.proofs[0].title = 'PR pendukung Alpenglow digabung'
  votor.proofs[1].detail = 'Catatan rilis menyertakan PR #15657.'
  votor.proofs[2].detail = 'Revised by the owner.'
  const manual = { ...proof, id: 'custom', kind: 'manual', title: votor.proofs[0].title, detail: votor.proofs[1].detail }
  votor.proofs.push(manual)
  const observation = {
    stage: 'code', date: '2026-10-08', title: 'PR #15657 digabung di anza-xyz/agave', url: votor.proofs[0].url,
    detail: 'GitHub mengonfirmasi penggabungan PR. Perlu pemeriksaan terpisah untuk memastikan isi perubahan dan rilis yang memuatnya.',
  }
  const at = now.toISOString()
  votor.observations = [{ ...observation, seenAt: at }]
  votor.lastCheck = { observedAt: at, evidence: [observation], errors: ['Rilis GitHub — permintaan gagal (HTTP 503).'] }
  votor.history = [
    { at, message: 'Pemeriksaan selesai · 1 temuan baru, 1 kendala.' },
    { at, message: 'Bukti dicatat · ' + manual.title },
  ]
  rotor.title = 'Rotor menggantikan Turbine'
  rotor.note = 'My own note.'
  quantum.title = 'My own title'
  quantum.note = 'Target waktu berlaku untuk perlindungan aset. Perubahan konsensus memiliki jadwal terpisah.'
  const custom = make({ title: votor.title })
  rows.push(custom)
  const before = JSON.stringify(rows)
  await writeFile(file, before)

  const current = await store.list()
  const shown = current.find(row => row.id === 'votor')
  assert.equal(shown.title, 'Votor activation on mainnet')
  assert.equal(shown.proofs[0].title, 'Supporting PR for Alpenglow merged')
  assert.equal(shown.proofs[1].detail, 'The release notes list PR #15657.')
  assert.equal(shown.proofs[2].detail, 'Revised by the owner.')
  assert.deepEqual(shown.proofs[3], manual)
  assert.equal(shown.observations[0].title, 'PR #15657 merged in anza-xyz/agave')
  assert.match(shown.lastCheck.evidence[0].detail, /GitHub confirmed the merge/)
  assert.deepEqual(shown.lastCheck.errors, ['GitHub release — Request failed (HTTP 503).'])
  assert.equal(shown.history[0].message, 'Check complete · 1 new finding, 1 issue.')
  assert.equal(shown.history[1].message, 'Evidence added · ' + manual.title)
  assert.equal(current.find(row => row.id === custom.id).title, custom.title)
  assert.equal(current.find(row => row.id === 'rotor').title, 'Rotor to replace Turbine')
  assert.equal(current.find(row => row.id === 'rotor').note, rotor.note)
  assert.equal(current.find(row => row.id === 'post-quantum').title, quantum.title)
  assert.match(current.find(row => row.id === 'post-quantum').note, /deadline covers asset protection/)
  await assert.rejects(store.change('add', shown), /already exists/)
  assert.equal(await readFile(file, 'utf8'), before)
})

test('creation normalizes form fields and ignores injected state, proofs and identifiers', () => {
  const item = make({
    project: '  Example Project ', source: 'https://EXAMPLE.ORG:443/announcement',
    repo: 'team/project', pr: '123', id: 'custom-id', proofs: [proof], archived: true, supported: true,
  })
  assert.notEqual(item.id, 'custom-id')
  assert.equal(item.project, claim.project)
  assert.equal(item.source, claim.source)
  assert.equal(item.pr, 123)
  assert.equal(item.archived, false)
  assert.deepEqual(item.proofs, [])
  assert.equal(viewPromise(item, today).supported, false)
  assert.equal(make({ pr: '' }).pr, null)
  for (const fields of [
    { announced: '2026-12-17', due: '' }, { announced: '2026-02-29' }, { due: '2026-11-30' },
    { due: '2026-12-32' }, { target: 'constructor' }, { target: 'unknown' }, { title: '  ' },
    { project: 'x'.repeat(61) }, { title: 'new\ntitle' }, { tag: 'v1' }, { programId: 'invalid' },
  ]) assert.throws(() => make(fields), JSON.stringify(fields))
})

test('only decimal positive PR numbers are allowed on both creation and target updates', async () => {
  for (const pr of [0, -1, 1.25, true, false, ['2'], '1e3', '0x10', '1.0', '9007199254740992']) {
    const fields = { repo: 'team/project', pr }
    assert.throws(() => make(fields), JSON.stringify(fields))
    await assert.rejects(change(make(), 'targets', fields))
  }
})

test('untrusted URLs are rejected for announcements and manual evidence alike', async () => {
  for (const url of [
    'javascript:alert(1)', 'http://example.org', 'file:///test', '/relative',
    'https://alice:secret@example.org', 'https://alice@example.org', 'https://example.org/\nfoo',
    'https://localhost/', 'https://127.0.0.1/', 'https://[::1]/', 'https://192.168.1.1/', 'https://1.1.1.1/',
  ]) {
    assert.throws(() => make({ source: url }), url)
    await assert.rejects(change(make(), 'proof', { ...proof, url }), url)
  }
})

test('status depends on the earliest active proof for the exact target, independent of recording date', async () => {
  const original = make()
  assert.equal(viewPromise(original, '2026-12-14').status, 'Monitoring')
  assert.equal(viewPromise(original, claim.due).status, 'Due today')
  assert.equal(viewPromise(original, today).status, 'Overdue')
  assert.equal(viewPromise(make({ due: '' }), today).status, 'Monitoring')
  const code = await change(original, 'proof', { ...proof, stage: 'code' })
  assert.equal(viewPromise(code, today).supported, false)
  assert.deepEqual(original.proofs, [])
  const afterDeadline = await change(code, 'proof', { ...proof, date: today })
  assert.equal(viewPromise(afterDeadline, today).status, 'Evidence after deadline')
  const backfilled = await change(afterDeadline, 'proof', proof)
  const view = viewPromise(backfilled, today)
  assert.equal(view.status, 'Evidence recorded')
  assert.equal(view.supported, true)
  assert.equal(view.late, false)
  const withdrawn = await change(backfilled, 'withdraw', { proofId: view.proofs[2].id })
  assert.equal(viewPromise(withdrawn, today).status, 'Evidence after deadline')
  assert.equal(withdrawn.proofs[2].withdrawn, now.toISOString())
  assert.equal(backfilled.proofs[2].withdrawn, undefined)
  assert.match(withdrawn.history[0].message, /withdrawn/)
  assert.equal(withdrawn.history.length, 4)
})

test('manual proofs reject invalid dates, empty details and duplicate active references', async () => {
  const item = make()
  for (const fields of [
    { date: '2026-11-30' }, { date: '2026-12-17' }, { date: '2026-12-00' },
    { title: '' }, { stage: '__proto__' }, { detail: ' ' }, { detail: 'x'.repeat(601) },
  ]) await assert.rejects(change(item, 'proof', { ...proof, ...fields }))
  const withProof = await change(item, 'proof', { ...proof, kind: 'reference', withdrawn: 'forged' })
  const entry = withProof.proofs[0]
  assert.equal(entry.kind, 'manual')
  assert.equal(entry.withdrawn, undefined)
  await assert.rejects(change(withProof, 'proof', { ...proof, title: 'Different title', url: 'https://EXAMPLE.ORG:443/evidence' }))
  const input = { proofId: entry.id }
  const withdrawn = await change(withProof, 'withdraw', input)
  await assert.rejects(change(withdrawn, 'withdraw', input))
  assert.equal(viewPromise(withdrawn, today).supported, false)
  const corrected = await change(withdrawn, 'proof', { ...proof, detail: 'Corrected version.' })
  assert.notEqual(corrected.proofs[1].id, entry.id)
  assert.equal(viewPromise(corrected, today).supported, true)
})

test('inspection retains deduplicated leads and errors without promoting them, even for a matching stage', async () => {
  const original = make({ target: 'usage' })
  await assert.rejects(change(original, 'inspect', {}, { inspect: () => assert.fail('unexpected inspection') }), /Add a PR/)
  const configured = await change(original, 'targets', { repo: 'team/project', tag: 'v2', pr: '42', programId })
  assert.equal(viewPromise(configured, today).canInspect, true)
  const evidence = [
    proof, { ...proof, stage: 'usage', title: 'One successful transaction', url: 'https://example.org/transaction' },
  ]
  const inspect = async (item, clock) => {
    assert.equal(item.pr, 42)
    assert.equal(item.programId, programId)
    return { observedAt: clock.now.toISOString(), evidence, errors: ['GitHub is unavailable.'] }
  }
  const first = await change(configured, 'inspect', {}, { inspect })
  const tomorrow = new Date('2026-12-17T00:30:00Z')
  const again = await change(first, 'inspect', {}, { inspect, now: tomorrow })
  assert.equal(again.lastCheck.observedAt, tomorrow.toISOString())
  assert.equal(again.lastCheck.errors.length, 1)
  assert.equal(again.observations.length, 2)
  assert.equal(again.observations[0].seenAt, now.toISOString())
  assert.deepEqual(again.proofs, [])
  assert.equal(viewPromise(again, today).status, 'Overdue')
  assert.equal(viewPromise(again, today).supported, false)
  const edited = await change(again, 'targets', { repo: 'other/project', pr: 23 })
  assert.equal(edited.lastCheck, null)
  assert.equal(edited.programId, '')
  assert.equal(edited.tag, '')
  assert.deepEqual(edited.observations, again.observations)
  assert.equal(edited.announced, claim.announced)
  assert.equal(viewPromise(await change(edited, 'targets', {}), today).canInspect, false)
})

test('same-store concurrent changes serialize, survive a rejection, and reload without stale computed status', async t => {
  const { folder, file, store } = await scratch(t)
  const [first, duplicate, second] = await Promise.allSettled([
    store.change('add', claim), store.change('add', claim), store.change('add', { ...claim, title: 'Another feature' }),
  ])
  assert.equal(first.status, 'fulfilled')
  assert.equal(duplicate.status, 'rejected')
  assert.equal(second.status, 'fulfilled')
  const id = first.value.find(p => p.title === claim.title).id
  const [, , archived] = await Promise.all([
    store.change('proof', { ...proof, id }), store.change('proof', { ...proof, id, stage: 'code' }),
    store.change('archive', { id }),
  ])
  const snapshot = archived.find(p => p.id === id)
  assert.equal(snapshot.archived, true)
  assert.equal(snapshot.proofs.length, 2)
  assert.equal(snapshot.supported, true)
  assert.equal(snapshot.history.length, 3)
  const reopened = tracker(folder, { now })
  assert.deepEqual(await reopened.list(), archived)
  await reopened.change('restore', { id })
  await reopened.change('withdraw', { id, proofId: snapshot.proofs[0].id })
  await assert.rejects(reopened.change('restore', { id: 'absent' }))
  await assert.rejects(reopened.change('unknown', { id }))
  const current = await store.list()
  assert.equal(current.filter(p => !p.sample).length, 2)
  const restored = current.find(p => p.id === id)
  assert.equal(restored.archived, false)
  assert.equal(restored.supported, false)
  assert.equal(restored.status, 'Overdue')
  assert.equal(restored.history.length, 5)
  const saved = JSON.parse(await readFile(file, 'utf8')).find(p => p.id === id)
  assert.ok(!('status' in saved || 'supported' in saved || 'late' in saved))
  assert.deepEqual(await readdir(folder), ['promises.json'])
})

test('an unreadable existing archive cannot be replaced with samples or new data', async t => {
  const { file, store } = await scratch(t)
  for (const invalid of ['{broken','[{}]','{"list":42}']) {
    await writeFile(file, invalid)
    await assert.rejects(store.list(), /Could not read/)
    await assert.rejects(store.change('add', claim), /Could not read/)
    assert.equal(await readFile(file, 'utf8'), invalid)
  }
})

test('the dashboard includes all monitored products and preserves existing private records on upgrade', async t => {
  const { folder, file, store } = await scratch(t)
  const initial = await store.list()
  assert.equal(initial.length, watchlist.length)
  assert.equal(new Set(initial.map(p => p.id)).size, watchlist.length)
  for (const [slug, project] of Object.entries(projects)) {
    const record = initial.find(p => p.id === 'watch-' + slug)
    assert.equal(record.project, project)
    assert.equal(record.archived, false)
    assert.ok(record.note && record.title && record.source.startsWith('https://'))
    assert.ok(record.proofs.every(x => x.kind === 'reference' && x.title && x.detail &&
      x.date >= record.announced && x.date <= today && x.url.startsWith('https://')))
    assert.equal(record.supported, record.proofs.some(x => x.stage === record.target))
    createPromise(record, today)
  }
  const personal = make({})
  const old = initial.filter(p => p.project === 'Solana')
  old[0].archived = true
  old[0].title = 'My saved title'
  const before = JSON.stringify([personal, ...old])
  await writeFile(file, before)
  const upgraded = await store.list()
  assert.equal(upgraded.length, watchlist.length + 1)
  assert.equal(upgraded[0].id, personal.id)
  assert.equal(upgraded[1].title, old[0].title)
  assert.equal(upgraded[1].archived, true)
  assert.equal(await readFile(file, 'utf8'), before)
  const id = 'watch-agenc'
  await store.change('archive', { id })
  const reopened = await tracker(folder, { now }).list()
  assert.equal(reopened.length, upgraded.length)
  assert.equal(reopened.find(p => p.id === id).archived, true)
  assert.equal(reopened.filter(p => p.id === id).length, 1)
})

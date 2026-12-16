import assert from 'node:assert/strict'
import test from 'node:test'
import { scanPromises } from '../src/promise-monitor.mjs'
import publicRecords from '../config/promises.json' with { type: 'json' }
import examples from '../examples/promises.json' with { type: 'json' }
import { projects } from '../src/projects.mjs'

const baseline = '2026-12-16T11:15:00Z'
const pr = { stage: 'code', date: '2026-10-08', url: 'https://github.com/anza-xyz/agave/pull/15657' }
const release = {
  stage: 'release', date: '2026-10-15', url: 'https://github.com/anza-xyz/agave/releases/tag/v4.3.2', prerelease: false,
}
const complete = async () => ({ evidence: [pr, release], errors: [] })
const probe = async p => ({ result: p.proofs.length ? 'matched' : 'pending' })
const scan = (at = baseline, previous = {}, inspect = complete, fetchImpl = async () => Response.json([])) =>
  scanPromises({ now: new Date(at), previous, fetchImpl, probe,
    inspect: (p, options) => p.id === 'votor' ? inspect(p, options) : { evidence: p.proofs, errors: [] },
  })

test('only reviewed public records seed the tracker and only configured sources run', async () => {
  for (const original of examples) {
    const p = publicRecords.find(x => x.id === original.id)
    assert.equal(p.source, original.source)
    assert.equal(p.target, original.target)
    assert.equal(p.due, original.due)
    for (const proof of p.proofs) {
      assert.equal(proof.kind, 'reference')
      assert.ok(original.proofs.some(x => x.url === proof.url && x.stage === proof.stage && x.date === proof.date))
    }
  }
  const calls = []
  const first = await scanPromises({
    now: new Date(baseline), probe, fetchImpl: async () => Response.json([]),
    inspect: async (p, options) => {
      calls.push([p.id, p.repo, p.pr, p.tag, options.now.toISOString()])
      return { evidence: p.proofs, errors: [] }
    },
  })
  const automated = publicRecords.filter(p => p.repo)
  assert.ok(automated.length > 1)
  assert.deepEqual(calls.sort(), automated.map(p => [p.id, p.repo, p.pr, p.tag, new Date(baseline).toISOString()]).sort())
  assert.deepEqual(first.errors, [])
  assert.deepEqual(Object.keys(first.state), publicRecords.map(p => p.id))
  for (const [slug, name] of Object.entries(projects)) {
    assert.ok(first.state['watch-' + slug])
    assert.ok(first.markdown.includes('| [' + name + ' · '))
  }
  assert.equal(first.state['watch-pumpfun'].status, 'Overdue')
  assert.equal(first.state['watch-pumpfun'].leads.code.date, '2026-11-20')
  assert.equal(first.state['watch-phantom-wallet'].status, 'Monitoring')
  assert.equal(first.state['watch-marinade-liquid-staking'].status, 'Evidence recorded')
  assert.equal(first.state.votor.status, 'Evidence recorded')
  assert.equal(first.state.rotor.status, 'Monitoring')
  assert.match(first.markdown, /^## Promise Tracker\n/)
  assert.match(first.markdown, /Rotor to replace Turbine.*Agave releases/)
  assert.match(first.markdown, /Post-quantum asset protection.*2027-03-31.*Agave releases/)
  assert.ok(!first.markdown.includes(first.summary))
  assert.match(first.markdown, /Evidence recorded.*solana\.com\/upgrades\/alpenglow/)
  assert.ok(first.markdown.includes(pr.url) && first.markdown.includes(release.url))
  assert.match(first.summary, /Initial baseline/)
  assert.match(first.summary, /Overdue — pump\.fun · /)
  assert.doesNotMatch(first.summary, /\n|https:/)
  const next = await scan('2026-12-16T12:15:00Z', JSON.parse(JSON.stringify(first.state)))
  assert.deepEqual(next.state, first.state)
  assert.match(next.summary, /0 with changes observed in 24h/)
})

test('automated findings cannot satisfy a target or backdate a later review', async () => {
  const first = await scan('2026-10-18T12:00:00Z', {}, async () => ({
    evidence: [pr, release, { stage: 'mainnet', date: '2026-10-16', url: 'https://example.org/unreviewed' }],
    errors: [],
  }))
  assert.equal(first.state.votor.status, 'Monitoring')
  assert.deepEqual(Object.keys(first.state.votor.leads), ['code', 'release'])
  assert.equal(first.state['post-quantum'], undefined)
  assert.ok(!first.markdown.includes('unreviewed'))
  const after = await scan('2026-10-21T11:15:00Z', first.state)
  assert.equal(after.state.votor.status, 'Evidence recorded')
  assert.match(after.markdown, /Status, Reviewed evidence/)
})

test('newly detected leads remain visible for a rolling 24 hours, with no hourly repeats', async () => {
  const first = await scan(baseline, {}, async () => ({ evidence: [pr], errors: ['no release yet'] }))
  const added = await scan('2026-12-16T12:15:00Z', first.state)
  const again = await scan('2026-12-17T12:14:59Z', added.state)
  const expired = await scan('2026-12-17T12:15:00Z', again.state)
  assert.deepEqual(added.state.votor.changes, { release: '2026-12-16T12:15:00.000Z' })
  assert.deepEqual(again.state.votor.changes, added.state.votor.changes)
  assert.match(again.summary, /1 with changes observed in 24h/)
  assert.deepEqual(expired.state.votor.changes, {})
  assert.equal(expired.state.votor.leads.release.date, release.date)
})

test('deadlines change on UTC dates and overdue items lead the headline', async () => {
  const before = await scan('2027-03-30T23:59:00Z')
  const due = await scan('2027-03-31T00:00:00Z', before.state)
  const late = await scan('2027-04-01T00:00:00Z', due.state)
  assert.equal(due.state['post-quantum'].status, 'Due today')
  assert.match(due.summary, /^Due today — Solana · Post-quantum asset protection/)
  assert.match(late.summary, /^Overdue — Solana · Post-quantum asset protection \(2027-03-31\)/)
  assert.equal(late.state['post-quantum'].status, 'Overdue')
  assert.equal(late.state['post-quantum'].changes.status, '2027-04-01T00:00:00.000Z')
  assert.match(late.markdown, /Overdue.*2027-03-31.*Status.*Agave releases/)
})

test('partial and complete outages retain prior leads, disclose coverage and redact all external text', async () => {
  const first = await scan()
  const prior = structuredClone(first.state)
  const secret = 'Vote111111111111111111111111111111111111111'
  const payload = '[unsafe](https://untrusted.invalid) ' + secret
  prior.votor.leads.release.raw = payload
  prior.votor.changes.untrusted = payload
  prior.untrusted = payload
  const partial = await scan('2026-12-16T12:15:00Z', prior, async () => ({
    evidence: [
      { ...pr, title: payload, detail: payload },
      { ...release, date: '2026-12-16', url: payload },
      { ...release, date: '2026-12-17' },
    ],
    errors: [payload],
  }))
  assert.match(partial.markdown, /published 2026-10-15 \(cached\)/)
  assert.equal(partial.errors.length, 1)
  assert.deepEqual(partial.state, first.state)
  const outage = await scan('2026-12-16T13:15:00Z', partial.state, async () => { throw new Error(payload) })
  assert.deepEqual(outage.state, first.state)
  assert.equal(outage.errors.length, 1)
  assert.match(outage.markdown, /merged 2026-10-08 \(cached\)/)
  for (const result of [partial, outage]) {
    assert.doesNotMatch(JSON.stringify(result), /untrusted|Vote111/)
    assert.match(result.summary, /incomplete checks/)
  }
  const recovered = await scan('2026-12-16T14:15:00Z', outage.state)
  assert.deepEqual(recovered.errors, [])
  assert.deepEqual(recovered.state, first.state)
})

test('a changed source cannot inherit a stale lead and pre-releases stay qualified', async () => {
  const first = await scan()
  first.state.votor.targets = 'old-target-hash'
  const next = await scan('2026-12-16T12:15:00Z', first.state, async () => ({
    evidence: [{ ...release, prerelease: true }], errors: ['PR unavailable'],
  }))
  assert.equal(next.state.votor.leads.code, undefined)
  assert.equal(next.state.votor.leads.release.prerelease, true)
  assert.match(next.markdown, /unconfirmed.*pre-release/)
  assert.doesNotMatch(next.markdown, /merged 2026-10-08/)
})

const version = (tag, fields = {}) => ({
  tag_name: tag, draft: false, prerelease: false, published_at: '2026-12-05T12:00:00Z',
  name: '', body: '', ...fields,
})
const feed = items => async () => Response.json(items)

test('one bounded Agave read serves both topics and excludes drafts, future dates and ambiguous words', async () => {
  const requests = []
  const result = await scan(baseline, {}, complete, async (url, options) => {
    requests.push({ url, options })
    return Response.json([
      version('v4.0.0', { body: 'Rotorcraft and quantum physics. https://example.org/rotor' }),
      version('v4.1.0', { body: 'Rotor', draft: true }),
      version('v4.2.0', { body: 'post-quantum readiness', published_at: '2026-12-01T00:00:00Z' }),
      version('v4.3.0', { body: 'Rotor', published_at: '2026-12-16T11:16:00Z' }),
      version('v4.3.1', { name: 'Quantum-resistant signature support' }),
      version('v4.4.0-rc.1', { body: 'ROTOR and ML-DSA', prerelease: true }),
    ])
  })
  assert.equal(requests.length, 1)
  const [{ url, options }] = requests
  assert.equal(url, 'https://api.github.com/repos/anza-xyz/agave/releases?per_page=20')
  assert.equal(options.redirect, 'error')
  assert.equal(options.credentials, 'omit')
  assert.ok(options.signal instanceof AbortSignal)
  assert.equal(new Headers(options.headers).has('Authorization'), false)
  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.state.rotor.mentions.map(x => x.tag), ['v4.4.0-rc.1'])
  assert.deepEqual(result.state['post-quantum'].mentions.map(x => x.tag), ['v4.3.1', 'v4.4.0-rc.1'])
  assert.deepEqual(result.state.rotor.changes, {})
  assert.equal(result.state.rotor.status, 'Monitoring')
  assert.match(result.markdown, /Pre-release lead.*github\.com\/anza-xyz\/agave\/releases\/tag\/v4\.4\.0-rc\.1/)
  assert.match(result.markdown, /Mentions need manual review/)
})

test('mentions are review leads, persist through outages, and fall out of the 24-hour change window', async () => {
  const first = await scan(baseline, {}, complete, feed([version('v4.1.0')]))
  assert.match(first.markdown, /No matches \(1 checked\)/)
  const recent = version('v4.4.0', {
    name: 'Post‑quantum test and Rotor', body: 'secret body', html_url: 'https://untrusted.invalid',
  })
  const newSignal = await scan('2026-12-16T12:15:00Z', first.state, complete, feed([
    recent, version('v4.1.0/../../untrusted', { name: 'Rotor' }),
  ]))
  assert.equal(newSignal.state['post-quantum'].status, 'Monitoring')
  assert.equal(newSignal.state.rotor.changes.mention, '2026-12-16T12:15:00.000Z')
  assert.match(newSignal.markdown, /Release mention/)
  assert.doesNotMatch(JSON.stringify(newSignal), /secret body|untrusted|Post‑quantum test/)
  const cached = await scan('2026-12-17T12:14:59Z', newSignal.state, complete, async () => {
    throw new Error('secret body')
  })
  assert.deepEqual(cached.state, newSignal.state)
  assert.match(cached.markdown, /cached leads.*releases\/tag\/v4\.4\.0/)
  assert.doesNotMatch(JSON.stringify(cached), /secret body/)
  assert.equal(cached.errors.length, 2)
  const later = await scan('2026-12-17T12:15:00Z', cached.state, complete, feed([recent]))
  assert.deepEqual(later.state.rotor.changes, {})
  assert.deepEqual(later.errors, [])
  assert.equal(later.state.rotor.mentions.length, 1)
})

test('failed checks stay distinct from no matches and never render untrusted cached entries', async () => {
  const old = await scan()
  old.state.rotor.mentions = [{ tag: 'malicious/path', date: '2026-12-14', prerelease: false }]
  for (const response of [
    new Response('secret', { status: 429 }), new Response('invalid'), Response.json(Array(21).fill(version('v1'))),
    new Response(new Uint8Array(2 * 1024 * 1024 + 1)),
  ]) {
    const result = await scan(baseline, old.state, complete, async () => response)
    assert.match(result.markdown, /Check unavailable/)
    assert.doesNotMatch(JSON.stringify(result), /No matches|malicious|secret/)
    assert.equal(result.errors.length, 2)
  }
})

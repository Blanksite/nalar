import assert from 'node:assert/strict'
import test from 'node:test'
import { inspectEvidence, validateTargets } from '../src/evidence.mjs'

const now = new Date('2026-12-16T07:00:00Z')
const announced = '2026-12-01'
const programId = 'Vote111111111111111111111111111111111111111'
const signature = '5h6xBEauJ3PK6SWCZ1PGjBvj8vDdWG3KpwATGy1ARAXFSDwt8GFXM7W5Ncn16wmqokgpiKRLuS83KUxyZyv2sUYv'
const target = { announced, repo: 'team-x/example', pr: 42, tag: 'v2.0.0', programId }
const pull = {
  number: 42, base: { repo: { full_name: 'Team-X/Example' } }, state: 'closed',
  merged: true, merged_at: '2026-12-01T00:00:00Z', html_url: 'https://untrusted.invalid/pr',
}
const release = {
  tag_name: target.tag, draft: false, prerelease: false, published_at: '2026-12-02T14:10:00Z',
  created_at: '2026-11-23T19:00:00Z', html_url: 'https://untrusted.invalid/release',
}
const tx = { signature, err: null, blockTime: Date.parse('2026-12-14T21:00:00Z') / 1000, confirmationStatus: 'finalized' }
const rpc = result => ({ id: 1, jsonrpc: '2.0', result })
const fixtures = {
  pull, release, getAccountInfo: rpc({ value: { executable: true } }), getSignaturesForAddress: rpc([tx]),
}
const base = 'https://api.github.com/repos/team-x/example'
const mainnet = 'https://api.mainnet.solana.com'

async function read(config, overrides = {}, calls = []) {
  const replies = { ...fixtures, ...overrides }
  return inspectEvidence(config, {
    now,
    fetchImpl: async (url, options) => {
      const body = options.body && JSON.parse(options.body)
      calls.push({ url, options, body })
      const key = body?.method ?? (url.includes('/pulls/') ? 'pull' : 'release')
      const reply = replies[key]
      if (reply instanceof Error) throw reply
      return reply instanceof Response ? reply : Response.json(reply)
    },
  })
}

const stages = result => result.evidence.map(item => item.stage)

test('validates all inputs before any network access', async () => {
  for (const patch of [
    { repo: 'https://github.com/owner/repo' }, { repo: '../x' }, { repo: 'x/..' },
    { repo: 'a/repo?debug' }, { repo: 'foo/x/y' }, { repo: 'foo/x%2f' }, { repo: '' },
    { pr: 0 }, { pr: -3 }, { pr: 1.2 }, { pr: '1' }, { pr: Number.MAX_SAFE_INTEGER + 1 },
    { tag: '../issue' }, { tag: 'v2#fragment' }, { tag: 'v2%2ftest' }, { tag: 'v2\n' },
    { programId: '0'.repeat(32) }, { programId: 'a'.repeat(32) }, { programId: '1'.repeat(33) },
    { programId: 'https://other.example' }, { announced: '2025-02-29' }, { announced: '01-10-2026' },
  ]) {
    const config = { ...target, ...patch }
    const calls = []
    assert.throws(() => validateTargets(config))
    await assert.rejects(read(config, {}, calls))
    assert.deepEqual(calls, [])
  }
  assert.doesNotThrow(() => validateTargets({ ...target, tag: 'v1.0.0-rc.1+build' }))
  assert.doesNotThrow(() => validateTargets({ announced, programId: '1'.repeat(32) }))
  await assert.rejects(read({ announced: '2026-12-17' }), /announcement/)
})

test('no targets cause no external requests, even for user-provided links', async () => {
  const calls = []
  const result = await read({ announced, url: 'https://untrusted.invalid', pr: null, tag: '', programId: '' }, {}, calls)
  assert.deepEqual(calls, [])
  assert.deepEqual(result, { observedAt: now.toISOString(), evidence: [], errors: [] })
})

test('matches exact GitHub targets and finalized read-only RPC probes, ignores untrusted links', async () => {
  const calls = []
  const result = await read(target, {}, calls)
  assert.deepEqual(result.errors, [])
  assert.deepEqual(calls.map(c => c.url), [base + '/pulls/42', base + '/releases/tags/v2.0.0', mainnet, mainnet])
  assert.deepEqual(calls.map(c => c.options.method ?? 'GET'), ['GET', 'GET', 'POST', 'POST'])
  for (const { options } of calls) {
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    assert.equal(new Headers(options.headers).has('Authorization'), false)
    assert.ok(options.signal instanceof AbortSignal)
  }
  assert.deepEqual(calls.slice(2).map(c => c.body.method), ['getAccountInfo', 'getSignaturesForAddress'])
  for (const { body } of calls.slice(2)) {
    assert.equal(body.params[0], programId)
    assert.equal(body.params[1].commitment, 'finalized')
  }
  assert.deepEqual(stages(result), ['code', 'release', 'mainnet', 'usage'])
  assert.deepEqual(result.evidence.map(x => x.date), [announced, '2026-12-02', '2026-12-16', '2026-12-14'])
  assert.deepEqual(result.evidence.map(x => x.url), [
    'https://github.com/team-x/example/pull/42',
    'https://github.com/team-x/example/releases/tag/v2.0.0',
    'https://explorer.solana.com/address/' + programId,
    'https://explorer.solana.com/tx/' + signature,
  ])
  assert.match(result.evidence[2].detail, /connection to the GitHub release.*unverified/)
  assert.match(result.evidence[3].detail, /program activity.*cannot confirm.*adoption/)
  assert.ok(!JSON.stringify(result).includes('untrusted'))
})

test('rejects different repositories, numbers, unmerged PRs, mismatched tags and drafts', async () => {
  for (const patch of [
    { number: 43 }, { merged: false }, { draft: true }, { base: { repo: { full_name: 'other/example' } } },
    { merged_at: '2026-11-30T23:59:59Z' }, { merged_at: '2026-12-16T07:00:01Z' }, { merged_at: null },
  ]) {
    const result = await read({ ...target, programId: '' }, { pull: { ...pull, ...patch } })
    assert.deepEqual(stages(result), ['release'])
    assert.match(result.errors[0], /GitHub PR/)
  }
  for (const patch of [
    { tag_name: 'V2.0.0' }, { draft: true }, { published_at: '2026-11-30T23:59:59Z' },
    { published_at: null }, { published_at: '2026-12-17T01:00:00Z' },
  ]) {
    const result = await read({ ...target, programId: '' }, { release: { ...release, ...patch } })
    assert.deepEqual(stages(result), ['code'])
    assert.match(result.errors[0], /GitHub release/)
  }
})

test('public prereleases remain explicitly marked', async () => {
  const result = await read({ ...target, pr: null, programId: '' }, { release: { ...release, prerelease: true } })
  assert.deepEqual(stages(result), ['release'])
  assert.equal(result.evidence[0].prerelease, true)
  assert.match(result.evidence[0].title, /Pre-release/)
})

test('never checks signatures for a missing, non-executable or unverified account', async () => {
  for (const getAccountInfo of [
    rpc({ value: null }), rpc({ value: { executable: false } }), rpc({ value: { executable: 'true' } }),
    { ...fixtures.getAccountInfo, id: 2 }, { ...fixtures.getAccountInfo, error: { message: 'private' } },
  ]) {
    const calls = []
    const result = await read({ announced, programId }, { getAccountInfo }, calls)
    assert.equal(calls.length, 1)
    assert.deepEqual(stages(result), [])
    assert.match(result.errors[0], /Solana program/)
    assert.ok(!result.errors[0].includes('private'))
  }
})

test('a finalized dated success is required. An empty sample leaves mainnet evidence intact', async () => {
  const invalid = [
    { ...tx, err: {} }, { ...tx, err: undefined }, { ...tx, blockTime: null }, { ...tx, blockTime: 1 },
    { ...tx, blockTime: now.getTime() / 1000 + 1 }, { ...tx, signature: 'invalid' }, { ...tx, confirmationStatus: 'confirmed' },
  ]
  for (const sample of [[], invalid]) {
    const result = await read({ announced, programId }, { getSignaturesForAddress: rpc(sample) })
    assert.deepEqual(stages(result), ['mainnet'])
    assert.match(result.errors[0], /Solana activity/)
  }
  const result = await read({ announced, programId }, { getSignaturesForAddress: rpc([...invalid, tx]) })
  assert.deepEqual(stages(result), ['mainnet', 'usage'])
})

test('network failures redact details, are isolated, and cap streamed response size', async () => {
  let cancelled = false
  const oversized = new Response(new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(1_048_576)) },
    cancel() { cancelled = true },
  }))
  const result = await read(target, {
    pull: oversized, release: new Response('private', { status: 404 }),
    getSignaturesForAddress: new DOMException('private', 'TimeoutError'),
  })
  assert.equal(cancelled, true)
  assert.deepEqual(stages(result), ['mainnet'])
  assert.equal(result.errors.length, 3)
  assert.ok(result.errors.some(text => text.includes('2 MiB')))
  assert.ok(result.errors.some(text => text.includes('No public record')))
  assert.ok(result.errors.some(text => text.includes('15 seconds')))
  assert.ok(!JSON.stringify(result).includes('private'))
  const failed = await read(target, { pull: new Error('private'), release: new Response('private') })
  assert.deepEqual(stages(failed), ['mainnet', 'usage'])
  assert.equal(failed.errors.length, 2)
  assert.ok(!JSON.stringify(failed).includes('private'))
})

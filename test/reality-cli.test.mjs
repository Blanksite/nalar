import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import demo from '../examples/observations.json' with { type: 'json' }
import { projects } from '../src/checks.mjs'
import { runReality } from '../src/reality-cli.mjs'
import { reality, renderReality } from '../src/reality.mjs'

const cli = fileURLToPath(new URL('../src/reality-cli.mjs', import.meta.url))
const invoke = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' })

test('default command renders all projects offline through the last complete UTC day', async () => {
  const { status, stdout, stderr } = invoke()
  assert.equal(status, 0, stderr)
  assert.equal(stderr, '')
  const expected = renderReality(Object.keys(projects).map(id => reality(demo, id, '2026-12-15')))
  assert.ok(stdout.startsWith(expected))
  assert.match(stdout, /Demo data/)
  assert.equal((await runReality(['--demo'])).out, stdout)
})

test('a historical demo keeps the first occurrence and order of selected projects', async () => {
  const { code, out } = await runReality(['orca', '--date', '2026-12-14', '--demo', 'agenc', 'orca'])
  assert.equal(code, 0)
  assert.deepEqual(out.match(/^## \w+/gm), ['## Orca', '## AgenC'])
  assert.match(out, /Dec 8, 2026 to Dec 14, 2026/)
  assert.match(out, /Nov 15, 2026 to Dec 14, 2026/)
})

test('invalid arguments and help never collect data', async () => {
  let calls = 0
  const collect = async () => { calls++; return demo }
  for (const args of [
    ['--live', '--date', '2026-12-14'], ['--demo', '--live'], ['--live', '--unknown'],
    ['--date'], ['--date', '2026-2-10'], ['--date', '2026-02-29'], ['--date', '2026-12-16'],
    ['--date', '2026-12-14', '--date', '2026-12-15'], ['--live', 'constructor'], ['orca', 'unknown'],
  ]) {
    const { code, err, out } = await runReality(args, collect)
    assert.equal(code, 1, args.join(' '))
    assert.equal(out, undefined)
    assert.match(err, /--help/)
  }
  const help = await runReality(['--live', '--help'], collect)
  assert.equal(help.code, 0)
  assert.match(help.out, /--date YYYY-MM-DD/)
  assert.equal(calls, 0)
  const invalid = invoke('unknown')
  assert.equal(invalid.status, 1)
  assert.equal(invalid.stdout, '')
  assert.match(invalid.stderr, /Unsupported project/)
})

test('a partial demo still prints the report and exits with 2', () => {
  const { status, stdout } = invoke('--date', '2026-11-16', 'hylo', 'agenc')
  assert.equal(status, 2)
  assert.match(stdout, /Hylo · Insufficient evidence/)
  assert.match(stdout, /AgenC · Holds up/)
})

test('live mode uses fresh observations and only reports selected source failures', async () => {
  const data = { observedAt: '2026-12-15T00:00:00.001Z', fees: { orca: demo.fees.orca },
    agenc: null, errors: ['Hylo — connection failed.', 'AgenC — connection failed.'] }
  const collect = async () => data
  const success = await runReality(['--live', 'orca'], collect)
  assert.equal(success.code, 0)
  assert.equal(success.err, '')
  assert.match(success.out, /Dec 14, 2026 \(UTC\)/)
  assert.match(success.out, /Live data/)
  const partial = await runReality(['--live', 'orca', 'agenc'], collect)
  assert.equal(partial.code, 2)
  assert.equal(partial.err, 'AgenC — connection failed.\n')
  assert.match(partial.out, /AgenC · Insufficient evidence/)
})

test('an unavailable live collector does not fall back to demo data', async () => {
  const result = await runReality(['--live'], async () => { throw new Error('offline') })
  assert.equal(result.code, 2)
  assert.match(result.err, /Could not fetch live data/)
  assert.equal(result.out, undefined)
})

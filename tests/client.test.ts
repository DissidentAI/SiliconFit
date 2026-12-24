import { test } from 'node:test'
import assert from 'node:assert/strict'
import { serve } from '../src/server.ts'
import { request, checkSpace } from '../src/local.ts'
import { example, profile } from '../src/profile.ts'
import { spawnSync } from 'node:child_process'
test('Report rejects oversized and incoherent hardware', () => {
  for (const invalid of [
    { cpu: 'x'.repeat(512) },
    { freeRamGB: 50 },
    { gpus: new Array(40).fill(example.gpus[0]) },
    { serial: 'not allowed' },
  ])
    assert.equal(profile.safeParse({ ...example, ...invalid }).success, false)
})
test('Workload consent and storage are checked before inference or transfer', () => {
  for (const data of [
    { action: 'pull', id: 'qwen3:8b' },
    { action: 'pull', id: '../../secret', confirmed: true },
    { action: 'benchmark', id: 'qwen3:8b', options: { mode: 'quick', context: 512 } },
  ])
    assert.equal(request.safeParse(data).success, false)
  assert.throws(() => checkSpace(3, 1))
  assert.doesNotThrow(() => checkSpace(3, null))
})
test('Local API checks session, origin and paths before work', async (t) => {
  const { server, url } = await serve({
    '/index.html': Buffer.from('<meta name="sf-session" content="">').toString('base64'),
  })
  t.after(() => server.close())
  const home = await fetch(url)
  const session = (await home.text()).match(/content="([a-f0-9]+)"/)![1]
  const headers = { 'content-type': 'application/json', origin: url, 'x-siliconfit': session }
  const api = (h: Record<string, string>, body = '{}') =>
    fetch(url + '/api', { method: 'POST', headers: h, body })
  assert.equal((await fetch(url + '/%2e%2e/secret')).status, 404)
  assert.equal((await api({ ...headers, origin: 'https://outside.invalid' })).status, 403)
  assert.equal((await api({ ...headers, 'x-siliconfit': 'bad' })).status, 403)
  assert.equal((await api(headers, '{"action":"pull","id":"qwen3:8b"}')).status, 400)
  assert.equal((await api(headers, 'x'.repeat(140000))).status, 413)
})
test('Scriptable CLI refuses unconfirmed benchmarks and downloads', () => {
  for (const args of [
    ['install', 'qwen3:8b'],
    ['benchmark', '--model', 'qwen3:8b'],
  ]) {
    const r = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', ...args, '--json'], {
      encoding: 'utf8',
    })
    assert.equal(r.status, 2)
    assert.match(JSON.parse(r.stderr).error, /--yes/)
  }
})

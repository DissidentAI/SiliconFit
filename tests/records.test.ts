import test from 'node:test'
import assert from 'node:assert/strict'
import runs from '../research/cpu-runs.json' with { type: 'json' }
import native from '../research/native-matrix.json' with { type: 'json' }
import {
  archive,
  external,
  recordSchema,
  recordExport,
  selectRecords,
  highDispersion,
} from '../src/data/records.ts'
import { validateEntry } from '../src/data/index.ts'

const qa = archive('siliconfit')
const study = archive('external')

test('the QA directory retains completed measurements and excludes failed matrix jobs', () => {
  const original = runs
  const released = qa.filter((r) => r.series === 'package')
  assert.equal(qa.length, 37 + 5 * new Set(released.map((r) => r.tag)).size)
  assert.equal(qa.filter((r) => r.series === 'cpu').length, original.length)
  assert.equal(qa.filter((r) => r.series === 'native').length, native.rows.filter((h) => h.run).length)
  for (const [i, run] of original.entries()) {
    const row = qa[i]
    assert.ok(Math.abs(row.tps - run.median) <= 0.00051)
    assert.ok(Math.abs(row.spread! - run.mad) <= 0.00051)
    assert.equal(row.repeats, run.samples.length)
    assert.equal(row.context, run.options.context)
    assert.equal(row.revision, run.digest)
    assert.equal(row.depth, null)
  }
  assert.deepEqual(
    qa.filter((r) => r.series === 'depth').map((r) => r.depth),
    [256, 512, 768],
  )
  const release = released.filter((r) => r.tag === 'v0.2.0-beta.1')
  assert.equal(release.length, 5)
  assert.equal(new Set(release.map((r) => r.os + ' ' + r.arch)).size, 5)
  assert.ok(release.every((r) => r.cpu === null && r.ram === null && r.quant === null))
  assert.equal(
    qa
      .filter(
        (r) =>
          (!r.tag && !['single', 'paired', 'metal'].includes(r.series)) || r.tag === 'v0.2.0-beta.1',
      )
      .reduce((n, r) => n + r.repeats, 0),
    90,
  )
})

test('CC BY source retains credit, distinct protocol, memory class and deviations', () => {
  assert.equal(study.length, 219)
  assert.equal(new Set(study.map((r) => r.model)).size, 16)
  assert.equal(new Set(study.map((r) => r.quant)).size, 17)
  const vulkan = selectRecords(study, 'Intel Arc', { backend: 'Vulkan' })
  assert.equal(vulkan.length, 12)
  assert.ok(vulkan.every((r) => r.vram === null && r.ram === 32 && r.unit === 'GB'))
  assert.ok(study.filter((r) => r.repeats === 1).every((r) => r.spread === null))
  assert.equal(selectRecords(study, '', { protocol: 'kh-ollama' }).length, 8)
  const result = recordExport('external', vulkan)
  assert.ok('external' in result)
  assert.match(result.external.credit, /Khadim Hussain/)
  assert.equal(result.external.license, 'https://creativecommons.org/licenses/by/4.0/')
  assert.deepEqual(result.external, external)
  assert.deepEqual(result.rows, vulkan)
})

test('filters intersect across models, accelerators, quantization and depth with zero preserved', () => {
  assert.equal(selectRecords(study, 'rTx 4050', {}).length, 56)
  assert.equal(
    selectRecords(study, 'rTx 4050 LLaMa-3.1', {
      backend: 'CUDA',
      os: 'Windows',
      depth: '0',
      quant: 'Q4_K_M',
      protocol: 'kh-llama-bench',
    }).length,
    3,
  )
  assert.equal(selectRecords(study, 'RTX 5090', { backend: 'CPU' }).length, 0)
  assert.equal(selectRecords(qa, 'Apple', { context: '0' }).length, 0)
  assert.equal(
    selectRecords(
      qa.filter((r) => r.tag === 'v0.2.0-beta.1'),
      'macOS x64',
      {},
    ).length,
    1,
  )
  assert.equal(selectRecords(qa, '', { context: '1024', protocol: 'sf-ollama-v1' }).length, 1)
})

test('archive cannot carry private fields, account handles, raw host labels or mixed sources', () => {
  for (const bad of [
    { username: 'private' },
    { prompt: 'content' },
    { ip: '10.0.0.1' },
    { serial: '123' },
    { apiKey: 'secret' },
    { cpu: 'AMD EPYC on host' },
    { gpu: 'RTX 5090 pc01' },
    { model: '@private' },
    { date: '2026-12-24T12:00:00Z' },
    { arch: '/home/example' },
    { version: 'b13705-local' },
    { tps: 0 },
    { repeats: 1, spread: 0 },
    { revision: undefined },
    { protocol: 'kh-llama-bench' },
    { unit: 'GB' },
    { tag: 'v0.2.0-beta.1' },
    { logicalCPUs: 10000 },
  ])
    assert.equal(recordSchema.safeParse({ ...qa[0], ...bad }).success, false)
  assert.throws(() => recordExport('siliconfit', [qa[0], study[0]]))
  for (const r of [qa[0], study[0]]) assert.throws(() => validateEntry(r))
  assert.ok([...qa, ...study].every((r) => !JSON.stringify(r).includes('@')))
})

import gpuGroups from '../src/data/gpu-groups.json' with { type: 'json' }
test('aggregate GPU directory excludes identity fields and individual dispersion for small groups', () => {
  const { rows } = gpuGroups
  assert.equal(rows.length, 49)
  assert.equal(
    rows.reduce((n, r) => n + r.reports, 0),
    202,
  )
  assert.equal(new Set(rows.map((r) => r.gpu)).size, 19)
  for (const row of rows) {
    assert.deepEqual(Object.keys(row), [
      'gpu',
      'backend',
      'flash',
      'thread',
      'first',
      'last',
      'reports',
      'contributors',
      'tps',
      'mad',
    ])
    assert.ok([10879, 15013, 15021].includes(row.thread))
    assert.ok(row.contributors >= 2 && row.reports >= row.contributors)
    assert.ok(row.first <= row.last && row.tps > 0)
    assert.equal(row.mad === null, row.contributors < 3)
  }
})

test('held-out CPU studies preserve every depth and absent prompt counters', () => {
  const early = selectRecords(qa, 'single', { generated: '32' })
  const later = selectRecords(qa, 'paired', { generated: '32' })
  assert.equal(early.length, 9)
  assert.equal(later.length, 12)
  assert.ok(early.every((r) => r.promptTps === null))
  assert.ok(later.every((r) => r.promptTps !== null && r.promptTps > 0))
  assert.equal(recordSchema.safeParse({ ...later[0], promptTps: null }).success, false)
  assert.equal(recordSchema.safeParse({ ...early[0], promptTps: 123 }).success, false)
  assert.equal(selectRecords(later, '', { arch: 'arm64', context: '896' }).length, 1)
  assert.ok(
    [...early, ...later].every(
      (r) => r.backend === 'CPU' && r.repeats === 5 && r.threads === 1 && r.logicalCPUs && r.ram,
    ),
  )
  assert.equal(recordExport('siliconfit', early).schema, 3)
})

test('dispersion warnings compare like statistics and handle missing values', () => {
  assert.equal(highDispersion({ ...qa[0], tps: 20, spread: 3 }), false)
  assert.equal(highDispersion({ ...qa[0], tps: 20, spread: 3.1 }), true)
  assert.equal(highDispersion({ ...qa[0], spread: null }), false)
  assert.equal(highDispersion({ ...study[0], tps: 20, spread: 4 }), false)
})

test('published RC2 probes retain five anonymous configurations, even with unknown CPU family', () => {
  const rows = selectRecords(qa, '', { tag: 'v1.0.0-rc.2' })
  assert.equal(rows.length, 5)
  assert.equal(new Set(rows.map((r) => r.os + ' ' + r.arch)).size, 5)
  assert(
    rows.every(
      (r) => r.logicalCPUs && r.ram && r.repeats === 5 && r.generated === 16 && r.backend === 'CPU',
    ),
  )
  assert.equal(rows.find((r) => r.os === 'Linux' && r.arch === 'arm64')?.cpu, null)
  assert.equal(rows.filter(highDispersion).length, 1)
  assert.equal(rows.find(highDispersion)?.cpu, 'Apple M')
})

test('release candidate 3 retains all five packaged CPU reports and warns on high dispersion', () => {
  const rows = selectRecords(qa, '', { tag: 'v1.0.0-rc.3' })
  assert.equal(rows.length, 5)
  assert.equal(new Set(rows.map((r) => r.os + ' ' + r.arch)).size, 5)
  assert(rows.every((r) => r.repeats === 5 && r.backend === 'CPU' && r.gpuLayers === 0))
  assert.deepEqual(
    rows.filter(highDispersion).map((r) => [r.os, r.arch]),
    [['macOS', 'arm64']],
  )
})
import metal from '../research/gpu/metal.json' with { type: 'json' }
test('Metal execution requires its own protocol, no inferred GPU identity or dedicated memory', () => {
  const rows = selectRecords(qa, '', { backend: 'Metal' })
  assert.equal(rows.length, 1)
  const [row] = rows
  assert.equal(row.gpu, null)
  assert.equal(row.vram, null)
  assert.equal(row.protocol, 'sf-metal-smoke-v1')
  for (const change of [
    { series: 'cpu' },
    { protocol: 'sf-llama-bench-v1' },
    { backend: 'CPU' },
    { vram: 7 },
    { gpu: 'RTX 5090' },
  ]) {
    assert(!recordSchema.safeParse({ ...row, ...change }).success)
  }
  for (const [metric, tokens, observed] of [
    [metal.metrics.pp256, 256, row.promptTps],
    [metal.metrics.tg32, 32, row.tps],
  ] as const) {
    const rates = metric.samples_ns.map((t) => (tokens * 1e9) / t).sort((a, b) => a - b)
    assert.equal(rates.length, 5)
    assert.equal(metric.median, rates[2])
    assert.equal(Number(metric.median.toFixed(3)), observed)
  }
  assert(metal.evidence.metalBuffersMiB.compute > 0 && metal.evidence.metalBuffersMiB.KV > 0)
})

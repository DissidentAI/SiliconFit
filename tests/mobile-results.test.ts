import assert from 'node:assert/strict'
import test from 'node:test'
import snapshot from '../src/data/mobile-results.json' with { type: 'json' }

const { rows, sources } = snapshot
const expectedKeys =
  'source protocol date device os cpu gpu ram unit backend engine version model quant tps promptTps repeats statistic spread prompt generated depth gpuLayers threads trial'
    .split(' ')
    .sort()

test('phone measurements are credited technical records, separate from contributor data', () => {
  assert.equal(snapshot.schema, 1)
  assert.equal(rows.length, 290)
  assert.equal(new Set(rows.map((r) => JSON.stringify(r))).size, rows.length)
  assert.equal(new Set(rows.map((r) => r.device)).size, 45)
  assert.equal(rows.filter((r) => r.os === 'Android').length, 281)
  assert.equal(rows.filter((r) => r.os === 'iOS').length, 9)
  assert.equal(sources.length, 4)
  for (const source of sources) {
    assert.match(
      source.source,
      /^https:\/\/huggingface\.co\/datasets\/[\w-]+\/[\w-]+\/tree\/[\da-f]{40}$/,
    )
    assert.equal(source.license, 'https://creativecommons.org/licenses/by/4.0/')
    assert.ok(source.credit && source.changes)
  }
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), expectedKeys)
    assert.equal(sources.filter((s) => s.id === row.source).length, 1)
    assert.ok(row.tps > 0 && Number.isFinite(row.tps))
    assert.ok(row.promptTps === null || row.promptTps > 0)
    assert.ok(row.prompt === null || Number.isInteger(row.prompt))
    assert.ok(row.date === null || /^\d{4}-\d\d-\d\d$/.test(row.date))
    assert.match(row.device, /^[A-Za-z0-9 ]{2,40}$/)
    assert.match(row.model, /^[A-Za-z0-9 .-]{2,60}$/)
    assert.equal(row.gpu, null)
    assert.doesNotMatch(JSON.stringify(row), /@|https?:|\.gguf|\/home\/|\d{9,}/)
  }
})

test('sustained phone measurements use the final five minutes and keep slow runs', () => {
  const sustained = rows.filter((r) => r.protocol === 'fleet-10min')
  assert.equal(sustained.length, 43)
  assert.equal(new Set(sustained.map((r) => r.device)).size, 43)
  assert.ok(
    sustained.every(
      (r) =>
        r.statistic === 'last 5 min' && r.backend === 'CPU' && r.gpuLayers === 0 && r.unit === 'GiB',
    ),
  )
  assert.equal(sustained.find((r) => r.device === 'Samsung Galaxy A05s')?.tps, 3.83)
  assert.equal(sustained.find((r) => r.device === 'TECNO Pop 7')?.tps, 0.72)
  assert.equal(sustained.find((r) => r.device === 'Samsung Galaxy A16 5G')?.tps, 0.5)
})

test('both GPU APIs retain the requested offload without fabricating dedicated memory or fallback', () => {
  const configured = rows.filter((r) => r.protocol.startsWith('config-'))
  assert.equal(configured.filter((r) => r.protocol === 'config-randomized').length, 146)
  assert.equal(configured.filter((r) => r.protocol === 'config-fixed').length, 85)
  assert.ok(configured.every((r) => r.ram === null && r.prompt === 64 && r.statistic === 'overall'))
  const gpu = configured.filter((r) => r.gpuLayers === 99)
  assert.equal(gpu.filter((r) => r.backend === 'Vulkan').length, 48)
  assert.equal(gpu.filter((r) => r.backend === 'OpenCL').length, 30)
  assert.ok(gpu.every((r) => !['TECNO Spark 10C', 'Samsung Galaxy A05s'].includes(r.device)))
  assert.ok(configured.filter((r) => r.trial !== null).every((r) => r.date === '2026-11-22'))
})

test('iPhone speed uses measured open models only and keeps unspecified placement unknown', () => {
  const ios = rows.filter((r) => r.os === 'iOS')
  assert.equal(ios.filter((r) => r.engine === 'coreai').length, 8)
  assert.equal(ios.filter((r) => r.engine === 'litertlm').length, 1)
  assert.ok(
    ios.every(
      (r) =>
        r.device === 'iPhone 17 Pro' &&
        r.backend === null &&
        r.ram === null &&
        r.generated === 256 &&
        r.prompt === 128 &&
        r.repeats === 2,
    ),
  )
  assert.equal(ios.find((r) => r.model === 'Qwen3.5-0.8B')?.tps, 72)
  assert.ok(!ios.some((r) => /cloud|foundation/i.test(r.model)))
})

test('Neykosa matches prefill, decode and standard deviation by depth. TinyEdge keeps quantizations separate', () => {
  assert.deepEqual(
    rows
      .filter((r) => r.source === 'neykosa')
      .map((r) => [r.depth, r.promptTps, r.tps, r.spread, r.repeats]),
    [
      [0, 25.45, 14.82, 0.16, 3],
      [768, 20.33, 11.02, 0.01, 3],
    ],
  )
  const tiny = rows.filter((r) => r.source === 'tinyedge')
  assert.equal(new Set(tiny.map((r) => r.quant)).size, 5)
  assert.equal(tiny.find((r) => r.quant === 'Q4_K_M')?.tps, 17.69)
})

import { pairedCPU } from '../src/data/paired.ts'
test('within-session CPU comparisons cannot borrow a result from another day or setting', () => {
  const matches = rows.filter((r) => pairedCPU(r))
  assert.equal(matches.length, 54)
  assert.equal(matches.filter((r) => pairedCPU(r)!.ratio > 1).length, 19)
  const row = matches[0]
  const cpu = rows.find((r) => r.backend === 'CPU' && pairedCPU(row, [row, r]))!
  assert(cpu)
  assert.equal(pairedCPU(row, [row, cpu, cpu]), null)
  assert.equal(pairedCPU(row, [row, row, cpu]), null)
  for (const change of [
    { trial: 7 },
    { threads: 99 },
    { quant: 'Q8' },
    { protocol: 'config-fixed' },
    { date: null },
    { engine: 'unknown' },
  ]) {
    assert.equal(pairedCPU(row, [row, { ...cpu, ...change }]), null)
  }
})

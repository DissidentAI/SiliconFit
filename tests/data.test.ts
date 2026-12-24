// Synthetic records exercise the validator only. Nothing here is public benchmark data.
import { test } from 'node:test'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import type { Hardware, Run } from '../src/contracts.ts'
import { contribution, groupKey, validateEntry, entries } from '../src/data/index.ts'
import { validateDataset } from '../src/data/validation.ts'
import models from '../src/engine/catalog.json' with { type: 'json' }

const hardware: Hardware = {
  os: 'Linux',
  arch: 'x64',
  cpu: 'AMD Ryzen 7 7700 8-Core Processor',
  cores: 8,
  ramGB: 31.63,
  freeRamGB: 12,
  diskGB: 209,
  bandwidthGBs: null,
  watts: null,
  backend: 'CUDA',
  gpus: [
    {
      name: 'NVIDIA GeForce RTX 4070',
      vramGB: 11.99,
      freeGB: 10,
      memory: 'dedicated',
      driver: '555.42.06',
      bandwidthGBs: null,
    },
  ],
}
function fixture(): Run {
  const { id, quant, digest } = models[0]
  return {
    protocol: 'sf-ollama-v1',
    engine: 'ollama',
    backend: 'unknown',
    version: '0.17.1',
    date: '2026-01-03T15:02:03.005Z',
    id,
    quant,
    digest,
    options: { context: 4096, mode: 'standard', tokens: 128, repeats: 3 },
    samples: [100, 90, 95].map((tps) => ({
      durationMs: 2000,
      tps,
      tokens: 128,
      promptTokens: 37,
      promptTps: 760,
      loadMs: 4,
      ttftMs: 60,
      gpuWatts: 160,
    })),
    median: 95,
    mad: 5,
  }
}
const record = () => contribution(hardware, fixture())

test('v1 derives summaries from measurements, retaining unknown runtime backend', () => {
  const run = fixture()
  run.median = 999
  run.mad = 0
  const e = contribution(hardware, run)
  assert.equal(e.backend, 'unknown')
  assert.equal(e.tps, 95)
  assert.equal(e.spread, 5)
  assert.equal(e.energyJ, 2.5)
  assert.equal(e.ramGB, 32)
  assert.equal(e.vramGB, 12)
  assert.equal(e.driver, '555.42.06')
  assert.equal(e.date, '2026-01-03')
  assert.deepEqual(validateEntry(JSON.parse(JSON.stringify(e))), e)
})

test('no arbitrary labels, unreviewed model names, private fields or local timestamps', () => {
  const run = { ...fixture(), prompt: 'PRIVATE', path: '/home/PRIVATE' }
  const h = {
    ...hardware,
    ip: '127.0.0.1',
    hostname: 'PRIVATE',
    apiKey: 'PRIVATE',
    cpu: 'PRIVATE 13th Gen Intel(R) Core(TM) i7-13700K (PRIVATE)',
    gpus: [{ ...hardware.gpus[0], name: 'PRIVATE Radeon RX 7900 XTX', driver: '127.0.0.1' }],
  }
  const e = contribution(h, run)
  assert.equal(e.gpu, 'AMD Radeon RX 7900 XTX')
  assert.equal(e.cpu, 'Intel Core i7-13700K')
  assert.equal(e.driver, null)
  assert.equal(e.energyJ, null)
  assert.doesNotMatch(JSON.stringify(e), /PRIVATE|127\.0\.0\.1|home|15:02/)
  assert.equal(contribution({ ...h, cpu: 'PRIVATE' }, run).cpu, 'Unknown')
  assert.throws(() => contribution(h, { ...run, id: 'private:7b' }), /reviewed/)
  assert.throws(() => contribution(h, { ...run, digest: 'a'.repeat(64) }), /reviewed/)
  assert.throws(() => contribution(h, { ...run, quant: 'Q9_K' }), /reviewed/)
  for (const patch of [
    { hostname: 'PRIVATE' },
    { cpu: 'PRIVATE' },
    { gpu: 'PRIVATE' },
    { driver: '127.0.0.1' },
    { os: 'Linux PRIVATE' },
    { version: '1.2.3-PRIVATE' },
  ]) {
    assert.throws(
      () => validateEntry({ ...e, ...patch }),
      (err) => !String(err).includes('PRIVATE'),
    )
  }
})

test('shared, unified, missing and mixed VRAM are never added to dedicated capacity', () => {
  const run = fixture()
  run.samples.forEach((s) => {
    s.gpuWatts = null
  })
  const gpu = hardware.gpus[0]
  const mac: Hardware = {
    ...hardware,
    os: 'macOS',
    arch: 'arm64',
    cpu: 'Apple M3 Pro',
    gpus: [{ ...gpu, name: 'Apple M3 Pro', memory: 'unified', vramGB: null }],
  }
  const e = contribution(mac, run)
  assert.equal(e.gpu, 'Apple M3 PRO')
  assert.equal(e.unified, true)
  assert.equal(e.vramGB, null)
  assert.throws(() => validateEntry({ ...e, vramGB: 32 }), /graphics/)
  assert.equal(contribution({ ...mac, gpus: [] }, run).gpu, null)
  assert.equal(contribution({ ...hardware, gpus: [gpu, { ...gpu, memory: 'shared' }] }, run).vramGB, null)
  assert.equal(contribution({ ...hardware, gpus: [gpu, { ...gpu, vramGB: null }] }, run).vramGB, null)
  assert.equal(contribution({ ...hardware, gpus: [gpu, gpu] }, run).vramGB, 24)
})

test('a missing sample or CPU-only run cannot produce a GPU energy comparison', () => {
  const run = fixture()
  const cpu = contribution({ ...hardware, gpus: [] }, { ...run, backend: 'CPU' })
  assert.equal(cpu.energyJ, null)
  run.samples[1].gpuWatts = null
  run.samples[1].promptTps = null
  const incomplete = contribution(hardware, run)
  assert.equal(incomplete.energyJ, null)
  assert.equal(incomplete.promptTps, null)
  assert.throws(() => validateEntry({ ...cpu, energyJ: 12 }), /inconsistent/)
})

test('schema, date, parameter ranges, durations and robust statistics are enforced', () => {
  const e = record()
  for (const patch of [
    { schema: 2 },
    { engine: 'external' },
    { date: '9999-02-03' },
    { protocol: 'unknown' },
    { repeats: 1 },
    { samples: [100, 95] },
    { generated: [129, 128, 128] },
    { tps: 10 },
    { spread: 0 },
    { wallMs: [1, 2, 1] },
    { threads: -1 },
    { ttftMs: 9999 },
    { gpuLayers: 1000 },
    { samples: [Infinity, 4, 10] },
    { samples: [100, 90.00001, 95] },
  ]) {
    assert.throws(() => validateEntry({ ...e, ...patch }))
  }
  const outlier = fixture()
  outlier.samples[2].tps = 1200
  assert.throws(() => contribution(hardware, outlier), /outlier/)
})

test('deduplication resists date edits and object field reordering', () => {
  const e = record()
  const rewrapped = Object.fromEntries(Object.entries({ ...e, date: '2026-01-02' }).reverse())
  assert.throws(() => validateDataset([e, rewrapped], models), /duplicate/)
  assert.equal(validateDataset([e, { ...e, context: 8192 }], models).length, 2)
})

test('comparison groups isolate different protocols, builds, prompt caching, EOS and runtime settings', () => {
  const e = record()
  assert.equal(groupKey(e), groupKey({ ...e, os: 'Windows', cpu: 'Unknown' }))
  for (const patch of [
    { version: '0.18.0' },
    { revision: 'b'.repeat(64) },
    { context: 8192 },
    { threads: 8 },
    { batch: 512 },
    { gpuLayers: 0 },
    { tokens: 64 },
    { promptTokens: [0, 37, 37] },
    { generated: [20, 128, 128] },
  ]) {
    assert.notEqual(groupKey(e), groupKey({ ...e, ...patch }))
  }
})

test('quick and custom modes accept measured early stops without inventing throughput', () => {
  for (const mode of ['quick', 'custom'] as const) {
    const run = fixture()
    run.samples = [{ ...run.samples[0], tokens: 19, tps: 53.123456 }]
    run.options = { mode, context: 1024, repeats: 1, tokens: 32 }
    const e = contribution(hardware, run)
    assert.deepEqual(e.generated, [19])
    assert.equal(e.tps, 53.12)
    assert.equal(e.spread, 0)
  }
})

test('offline review emits only validated records and export never overwrites a directory', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'siliconfit-data-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const command = (...args: string[]) =>
    spawnSync(process.execPath, ['--import', 'tsx', 'scripts/data.ts', ...args], {
      encoding: 'utf8',
      timeout: 15000,
    })
  const source = join(dir, 'entry.json')
  const out = join(dir, 'release')
  const e = record()
  await writeFile(source, JSON.stringify(e))
  const accepted = command('review', source)
  assert.equal(accepted.status, 0, accepted.stderr)
  assert.deepEqual(JSON.parse(accepted.stdout), e)
  await writeFile(source, JSON.stringify({ ...e, privateNotes: 'PRIVATE' }))
  const rejected = command('review', source)
  assert.equal(rejected.status, 1)
  assert.doesNotMatch(rejected.stdout + rejected.stderr, /PRIVATE|privateNotes/)
  const exported = command('export', out)
  assert.equal(exported.status, 0, exported.stderr)
  const ndjson = await readFile(join(out, 'benchmarks.jsonl'), 'utf8')
  assert.deepEqual(
    ndjson
      .split('\n')
      .filter(Boolean)
      .map((x) => JSON.parse(x)),
    entries,
  )
  const schema = JSON.parse(await readFile(join(out, 'benchmark-v1.schema.json'), 'utf8'))
  assert.equal(schema.additionalProperties, false)
  assert.equal(command('export', out).status, 1)
})

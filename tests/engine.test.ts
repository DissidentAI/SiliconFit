import assert from 'node:assert/strict'
import test from 'node:test'
import type { Hardware, GPU } from '../src/contracts.ts'
import { seeds } from '../scripts/catalog-seeds.ts'
import { catalogSchema } from '../src/engine/catalog-schema.ts'
import {
  energy,
  goals,
  kvBytes,
  makeCalibration,
  models,
  predict,
  recommend,
} from '../src/engine/index.ts'

// Deliberately synthetic resource budgets. These are not measurements or product claims.
const cpu: Hardware = {
  os: 'Linux',
  arch: 'x64',
  cpu: 'Fixture',
  cores: 8,
  ramGB: 16,
  freeRamGB: null,
  diskGB: null,
  gpus: [],
  backend: 'CPU',
  bandwidthGBs: 64,
  watts: null,
}
const card: GPU = {
  name: 'NVIDIA fixture',
  memory: 'dedicated',
  vramGB: 12,
  freeGB: null,
  bandwidthGBs: 500,
  tflops: 30,
}
const cuda: Hardware = { ...cpu, backend: 'CUDA', ramGB: 32, gpus: [card] }
const llama = models.find((m) => m.id === 'llama3.1:8b')!
const smaller = models.find((m) => m.id === 'llama3.2:3b')!
const large = models.find((m) => m.id === 'llama3.1:70b')!
const qwen = models.find((m) => m.id === 'qwen3:8b')!
const ctx = 4096

test('all curated entries pass the snapshot schema, match the allowlist and disclose publisher provenance', () => {
  assert.deepEqual(catalogSchema.parse(models), models)
  assert.deepEqual(
    models.map((m) => m.id),
    seeds.flatMap((seed) => seed.tags),
  )
  assert(models.every((m) => m.goals.every((g) => goals.includes(g))))
  assert(models.every((m) => m.paramsB >= m.activeB && m.weightBytes > 0))
  assert(models.some((m) => m.quality.length > 0))
  assert(!catalogSchema.safeParse([llama, llama]).success)
  for (const id of ['../../models:8b', 'llama3.1:8b;echo', 'llama3.1:8b-cloud']) {
    assert(!catalogSchema.safeParse([{ ...llama, id }]).success)
  }
  assert(!catalogSchema.safeParse([{ ...llama, source: 'http://localhost/anything' }]).success)
  assert(!catalogSchema.safeParse([{ ...llama, weightBytes: 0 }]).success)
})

test('GQA KV geometry uses K and V times two bytes times layers and KV heads', () => {
  assert.equal(kvBytes(llama, ctx), 2 ** 29)
  assert.equal(kvBytes(llama, ctx * 2), 2 * kvBytes(llama, ctx))
  assert.equal(kvBytes(qwen, ctx), (2 ** 29 * 36) / 32)
})

test('CPU has no VRAM budget and available memory pressure overrides nominal capacity', () => {
  const plan = predict(llama, { ...cuda, backend: 'CPU' }, ctx)
  assert.equal(plan.offload, 0)
  assert.equal(plan.vramGB, 0)
  assert.equal(plan.ramGB, llama.weightBytes / 2 ** 30 + 0.5 + plan.overheadGB)
  for (const h of [
    { ...cpu, ramGB: 2 },
    { ...cpu, freeRamGB: 0 },
    { ...cpu, freeRamGB: 1 },
  ]) {
    const p = predict(llama, h, ctx)
    assert.equal(p.fit, 'incompatible')
    assert.equal(p.speed, null)
    assert.equal(p.maxContext, 0)
  }
})

test('a missing reading cannot produce a confident match or invented speed', () => {
  const missing = predict(llama, { ...cpu, ramGB: null }, ctx)
  assert.equal(missing.fit, 'experimental')
  assert.equal(missing.speed, null)
  assert.equal(missing.maxContext, null)
  const missingVRAM = predict(llama, { ...cuda, gpus: [{ ...card, vramGB: null }] }, ctx)
  assert.equal(missingVRAM.offload, null)
  assert.equal(missingVRAM.vramGB, null)
  const noBW = predict(llama, { ...cpu, bandwidthGBs: null }, ctx)
  assert.equal(noBW.basis, 'unknown')
  assert.equal(noBW.speed, null)
  assert.equal(noBW.promptSpeed, null)
})

test('single Apple unified pool is counted once, shared iGPU never creates dedicated capacity', () => {
  const apple: Hardware = {
    ...cpu,
    os: 'macOS',
    arch: 'arm64',
    backend: 'Metal',
    gpus: [{ ...card, name: 'Apple M fixture', memory: 'unified', vramGB: 16 }],
  }
  const plan = predict(llama, apple, ctx)
  assert.equal(plan.offload, 1)
  assert.equal(plan.vramGB, 0)
  assert.equal(plan.ramGB, llama.weightBytes / 2 ** 30 + 0.5 + plan.overheadGB)
  assert.equal(predict(llama, { ...apple, ramGB: 4 }, ctx).fit, 'incompatible')
  const igpu: GPU = { ...card, name: 'Intel Iris', memory: 'shared' }
  const vulkan = predict(llama, { ...cpu, backend: 'Vulkan', gpus: [igpu] }, ctx)
  assert.equal(vulkan.vramGB, 0)
  assert.equal(vulkan.fit, 'experimental')
  assert.deepEqual(predict(llama, { ...cuda, gpus: [igpu, card] }, ctx), predict(llama, cuda, ctx))
})

test('a backend mismatch, absent driver or incompatible OS suppresses timing estimates', () => {
  for (const h of [
    { ...cuda, os: 'macOS' },
    { ...cuda, backends: ['CPU'] as Hardware['backends'] },
    { ...cuda, gpus: [{ ...card, name: 'AMD Radeon' }] },
  ]) {
    const p = predict(llama, h, ctx)
    assert.equal(p.fit, 'experimental')
    assert(p.reasons.includes('backend'))
    assert.equal(p.speed, null)
  }
})

test('partial offload conserves payload and gives a slower estimate than full residency', () => {
  const p = predict(llama, { ...cuda, gpus: [{ ...card, freeGB: 3 }] }, ctx)
  const fast = predict(llama, cuda, ctx)
  assert(p.offload! > 0 && p.offload! < 1)
  assert.equal(p.fit, 'limited')
  assert(p.reasons.includes('partial'))
  assert(p.speed![1] < fast.speed![1])
  assert(Math.abs(p.ramGB! + p.vramGB! - (fast.ramGB! + fast.vramGB!)) < 1e-8)
  assert.equal(fast.offload, 1)
  assert.equal(fast.fit, 'excellent')
})

test('multiple dedicated cards add usable layers, never an assumed interconnect speedup', () => {
  const h = { ...cuda, ramGB: 64, gpus: [{ ...card, vramGB: 24 }] }
  const multi = predict(large, { ...h, gpus: [...h.gpus, ...h.gpus] }, ctx)
  assert(multi.offload! > predict(large, h, ctx).offload!)
  assert.equal(multi.fit, 'experimental')
  assert.equal(multi.speed, null)
  assert(multi.reasons.includes('multi-gpu'))
  assert.equal(predict(large, cpu, ctx).fit, 'incompatible')
})

test('context cap and binary-search memory boundary agree for every tagged variant', () => {
  for (const h of [cpu, cuda]) {
    for (const m of models) {
      const cap = predict(m, h, ctx).maxContext!
      if (cap > 0) assert.notEqual(predict(m, h, cap).fit, 'incompatible', m.id)
      assert.equal(predict(m, h, cap + 1).fit, 'incompatible', m.id)
      assert(cap <= m.context)
      assert.equal(predict(m, h, m.context + 1).speed, null)
    }
  }
})

test('download budget compares decimal bytes with GiB and does not prevent running a cached model', () => {
  const smallDisk = { ...cuda, diskGB: 1 }
  const p = predict(llama, smallDisk, ctx)
  assert(p.reasons.includes('storage'))
  assert.equal(p.fit, 'excellent')
  assert(recommend(smallDisk, 'general', ctx)[0].model.sizeGB * 1e9 <= 2 ** 30)
})

test('all goals sort the full snapshot without changing other recommendations', () => {
  const baseline = recommend(cuda, 'general', ctx)
  for (const g of goals)
    assert.equal(new Set(recommend(cuda, g, ctx).map((p) => p.model.id)).size, models.length)
  assert.deepEqual(recommend(cuda, 'general', ctx), baseline)
  assert(recommend(cuda, 'coding', ctx)[0].model.goals.includes('coding'))
  assert(recommend(cuda, 'multimodal', ctx)[0].model.vision)
  // The new Q6 math variant fits exactly at its 4K cap. One more token
  // excludes that card and restores the original long-context choice.
  assert.equal(recommend(cuda, 'reasoning', ctx)[0].model.id, 'qwen2-math:7b-instruct-q6_K')
  assert.equal(recommend(cuda, 'reasoning', ctx + 1)[0].model.id, 'deepseek-r1:8b')
  assert(baseline.some((p) => p.pareto))
  assert(baseline.some((p) => !p.pareto && p.fit === 'excellent'))
  assert(baseline.every((p) => !p.pareto || p.speed))
  assert(recommend({ ...cpu, bandwidthGBs: null }, 'general', ctx).every((p) => !p.pareto))
})

test('compute ceiling limits generation, prefill and warm TTFT', () => {
  const normal = predict(llama, cuda, ctx)
  const slow = predict(llama, { ...cuda, gpus: [{ ...card, tflops: 0.01 }] }, ctx)
  assert(slow.speed![1] < normal.speed![1])
  assert(slow.promptSpeed![1] < normal.promptSpeed![1])
  assert(slow.ttftMs![0] > normal.ttftMs![0])
  assert.equal(predict(llama, cpu, ctx).promptSpeed, null)
})

test('calibration handles missing bandwidth and refuses extrapolation across backends, contexts and geometries', () => {
  const blind = { ...cpu, bandwidthGBs: null }
  const c = makeCalibration(llama, blind, ctx, 8)!
  const restored = predict(smaller, blind, ctx, [c])
  assert.equal(restored.basis, 'calibrated')
  assert(restored.speed![0] > 0 && restored.speed![1] > restored.speed![0])
  assert.equal(predict(smaller, cuda, ctx, [c]).basis, 'theoretical')
  assert.equal(predict(smaller, { ...blind, cores: 12 }, ctx, [c]).basis, 'unknown')
  assert.equal(predict(qwen, blind, ctx, [c]).basis, 'unknown')
  assert.equal(predict(smaller, blind, 4 * ctx, [c]).basis, 'unknown')
  assert.equal(predict(large, { ...blind, ramGB: 64 }, ctx, [c]).basis, 'unknown')
  assert.equal(makeCalibration(llama, blind, ctx, NaN), null)
  assert.equal(makeCalibration(large, cpu, ctx, 3), null)
})

test('calibration median is robust to a single slow outlier', () => {
  const records = [10, 10, 0.02].map((tps) => makeCalibration(llama, cpu, ctx, tps)!)
  const calibrated = predict(llama, cpu, ctx, records)
  assert.equal(calibrated.basis, 'calibrated')
  assert(Math.abs(calibrated.speed![0] - 7) < 1e-8)
  assert(Math.abs(calibrated.speed![1] - 13) < 1e-8)
})

test('power scope remains explicit, conversions and tariff units are consistent', () => {
  const e = energy([10, 20], 100, 0.3, 1_000_000, 360)
  assert.deepEqual(e.joulesPerToken, [5, 10])
  assert.deepEqual(e.requestWh, [0.5, 1])
  assert.equal(e.hourEUR, 0.03)
  assert.deepEqual(e.monthlyEUR, e.millionEUR)
  assert.equal(predict(llama, { ...cuda, gpus: [{ ...card, watts: 100 }] }, ctx).energyJ, null)
  assert(predict(llama, { ...cuda, watts: 150 }, ctx).energyJ)
  assert.throws(() => energy([0, 20], 100, 0.3, 1))
})

test('reject invalid contexts and unsupported goals', () => {
  for (const n of [-1, 0, Infinity, 1.1, 2 ** 30]) assert.throws(() => predict(llama, cpu, n))
  assert.throws(() => recommend(cpu, 'unlisted', ctx))
})

test('inconsistent local samples make the predictor revert to theory', () => {
  const conflicting = [1, 80].map((tps) => makeCalibration(llama, cpu, ctx, tps)!)
  assert.equal(predict(llama, cpu, ctx, conflicting).basis, 'theoretical')
  const q8 = models.find((m) => m.id === 'llama3.1:8b-instruct-q8_0')!
  assert.equal(predict(q8, cpu, ctx, conflicting.slice(0, 1)).basis, 'theoretical')
})

test('sparse model residency includes inactive experts', () => {
  const sparse = models.find((m) => m.id === 'gpt-oss:20b')!
  assert(sparse.paramsB > sparse.activeB)
  const plan = predict(sparse, { ...cpu, ramGB: 8 }, ctx)
  assert.equal(plan.fit, 'incompatible')
  assert(plan.ramGB! > sparse.weightBytes / 2 ** 30)
  assert(plan.reasons.includes('sparse'))
})

test('network failure during refresh preserves the last valid catalogue', async () => {
  const { readFile } = await import('node:fs/promises')
  const { spawnSync } = await import('node:child_process')
  const path = new URL('../src/engine/catalog.json', import.meta.url)
  const before = await readFile(path, 'utf8')
  const child = spawnSync(
    process.execPath,
    [
      '--import',
      'tsx',
      '--input-type=module',
      '--eval',
      `
    globalThis.fetch = async () => { throw Error('test-offline') }
    globalThis.setTimeout = (cb) => queueMicrotask(cb)
    await import('./scripts/catalog.ts')
  `,
    ],
    { cwd: new URL('..', import.meta.url), encoding: 'utf8', timeout: 10000 },
  )
  assert.equal(child.status, 1, child.stderr)
  assert.match(child.stderr, /test-offline/)
  assert.equal(await readFile(path, 'utf8'), before)
})

test('decode occupancy changes throughput independently of reserved KV memory and prefill', () => {
  const empty = predict(llama, cuda, ctx, [], 0)
  const full = predict(llama, cuda, ctx, [], ctx)
  const half = predict(llama, cuda, ctx)
  assert.equal(half.occupiedTokens, ctx / 2)
  assert.deepEqual(half, predict(llama, cuda, ctx, [], ctx / 2))
  assert.equal(empty.kvGB, full.kvGB)
  assert.equal(empty.vramGB, full.vramGB)
  assert.equal(empty.ramGB, full.ramGB)
  assert.deepEqual(empty.promptSpeed, full.promptSpeed)
  assert(empty.speed![0] > half.speed![0] && half.speed![0] > full.speed![0])
  assert.deepEqual(full.speed, predict(llama, cuda, ctx * 2, [], ctx).speed)
  assert(recommend(cuda, 'coding', ctx, [], 512).every((p) => p.occupiedTokens === 512))
  for (const invalid of [-1, 1.5, NaN, Infinity, ctx + 1]) {
    assert.throws(() => predict(llama, cuda, ctx, [], invalid), /occupancy/)
    assert.equal(makeCalibration(llama, cpu, ctx, 8, invalid), null)
  }
})

test('preserve available theory on a single proxy, even if repeated, or on extrapolation', () => {
  const low = models.find((m) => m.id === 'llama3.2:1b-instruct-q4_K_M')!
  const rate = (m: typeof llama, bw: number) => {
    const sample = makeCalibration(m, cpu, ctx, 1)!
    return makeCalibration(m, cpu, ctx, bw / sample.workGB)!
  }
  const highRecord = rate(llama, 25)
  const lowRecord = rate(low, 25)
  const baseline = predict(smaller, cpu, ctx)
  assert.deepEqual(predict(smaller, cpu, ctx, [highRecord, highRecord]), baseline)
  assert.equal(predict(llama, cpu, ctx, [lowRecord, rate(smaller, 25)]).basis, 'theoretical')
  const interpolated = predict(smaller, cpu, ctx, [highRecord, lowRecord])
  assert.equal(interpolated.basis, 'calibrated')
  assert.deepEqual(predict(smaller, cpu, ctx, [highRecord, highRecord, lowRecord]), interpolated)
  assert.deepEqual(predict(smaller, cpu, ctx, [rate(llama, 180), rate(low, 185)]), baseline)
  assert.deepEqual(predict(smaller, cpu, ctx, [rate(llama, 5), rate(low, 42)]), baseline)
})

test('exact model history wins and incompatible calibration geometries cannot cross', () => {
  const blind = { ...cpu, bandwidthGBs: null }
  const record = makeCalibration(smaller, blind, ctx, 11, 90)!
  const foreign = makeCalibration(llama, blind, ctx, 4, 90)!
  const disagreement = makeCalibration(llama, blind, ctx, 15, 90)!
  assert.equal(predict(smaller, blind, ctx, [foreign, disagreement]).basis, 'unknown')
  assert.deepEqual(
    predict(smaller, blind, ctx, [foreign, record, foreign]),
    predict(smaller, blind, ctx, [record]),
  )
  assert.equal(predict(smaller, { ...blind, threads: 1 }, ctx, [record]).basis, 'unknown')
  assert.equal(
    predict({ ...smaller, windowed: !smaller.windowed }, blind, ctx, [record]).basis,
    'unknown',
  )
  assert.equal(predict(smaller, blind, ctx, [{ ...record, kvFraction: NaN }]).basis, 'unknown')
  const deep = 32768
  const shallowSample = makeCalibration(smaller, blind, deep, 11, 90)!
  assert.equal(predict(smaller, blind, deep, [shallowSample], deep).basis, 'unknown')
  assert.equal(predict(smaller, blind, deep, [shallowSample], 90).basis, 'calibrated')
})

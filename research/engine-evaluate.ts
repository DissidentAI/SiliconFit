/**
 * Standalone, read-only evaluation of measurements. Attribution, protocol assumptions,
 * licences and limits are in engine-evaluation.md. No records are imported into the app.
 */
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { join } from 'node:path'
import type { Hardware } from '../src/contracts.ts'
import {
  estimate,
  makeCalibration,
  models,
  predict,
  type ModelGeometry,
  type Range,
} from '../src/engine/index.ts'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { check: { type: 'boolean' }, json: { type: 'boolean' } },
})
assert(positionals.length <= 1, 'Expected at most one input directory')
const pilot: {
  depth: number
  count: number
  matched: number
  engineMAPE: number
  pairedMAPE: number
}[] = []
async function pinned(repo: string, file: string, digest: string) {
  const dir = positionals[0]
  let bytes: Uint8Array
  if (dir) bytes = await readFile(join(dir, file))
  else {
    const response = await fetch('https://huggingface.co/datasets/' + repo + '/data/' + file, {
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) throw Error('Dataset unavailable: ' + file)
    bytes = new Uint8Array(await response.arrayBuffer())
  }
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, file)
  return new TextDecoder().decode(bytes)
}
const mean = (xs: number[]) => xs.reduce((sum, x) => sum + x, 0) / xs.length
const mid = (s: Range) => mean(s)
function median(xs: number[]) {
  assert(xs.length)
  const sorted = [...xs].sort((a, b) => a - b)
  return mid([sorted[Math.floor((xs.length - 1) / 2)], sorted[Math.floor(xs.length / 2)]])
}
const error = (predicted: number, actual: number) => (100 * (predicted - actual)) / actual
const one = (n: number) => Number(n.toFixed(1))
const inside = (s: Range, y: number) => s[0] <= y && y <= s[1]
type Accelerator = 'Metal' | 'CUDA' | 'ROCm'
function rig(backend: Accelerator, name: string, memory: number, bandwidth: number): Hardware {
  const apple = backend === 'Metal'
  return {
    os: apple ? 'macOS' : 'Linux',
    arch: apple ? 'arm64' : 'x64',
    cpu: 'Unspecified',
    cores: null,
    ramGB: apple ? memory : 32,
    freeRamGB: null,
    diskGB: null,
    backend,
    bandwidthGBs: null,
    watts: null,
    gpus: [
      {
        name,
        vramGB: apple ? null : memory,
        freeGB: null,
        memory: apple ? 'unified' : 'dedicated',
        bandwidthGBs: bandwidth,
      },
    ],
  }
}

// Revisit the alpha pilot with distinct allocation and occupancy inputs.
const consumer = await pinned(
  'khadim-hussain/llama-bench-consumer-gpus/raw/2d8973a712df9f9f06fdddeb2041dde94e581c8a',
  'measurements.csv',
  'ac2a8ce6f6409edf9a0e9ec29e371cf272f26fb0c91e4d69370c9b32e1f6d487',
)
const [header, ...rows] = consumer.trim().split(/\r?\n/)
const keys = header.split(',')
for (const depth of [0, 4096]) {
  const context = depth + 512
  const occupancy = depth + 64
  const data = rows
    .filter(
      (r) =>
        /^Llama-3\..+,CUDA,.+,512,128,(?:0|4096),1,.+,99,0,/.test(r) &&
        r.includes(',512,128,' + depth + ',1,'),
    )
    .map((row) => {
      assert(!row.includes('"'))
      const fields = row.split(',')
      assert.equal(fields.length, keys.length)
      const r = Object.fromEntries(keys.map((k, i) => [k, fields[i]]))
      assert(r.engine === 'llama.cpp' && r.quant === 'Q4_K_M' && r.repeats === '3')
      const model = models.find(
        (m) => m.source === 'https://huggingface.co/' + r.hf_id && m.quant === r.quant,
      )
      assert(model)
      const bw = ({ 'RTX 4050 Laptop': 192, 'RTX 5090': 1792 } as Record<string, number>)[r.hardware]
      assert(bw)
      const hardware = rig('CUDA', r.hardware, Number(r.vram_gb), bw)
      hardware.os = r.hardware === 'RTX 5090' ? 'Linux' : 'Windows'
      hardware.cpu = r.cpu
      return { model, hardware, bw, actual: Number(r.tg_tps) }
    })
  assert.equal(data.length, 4)
  const folds = data.map(({ model, hardware, bw, actual }) => {
    const local = data.find((v) => v.bw === bw && v.model.id !== model.id)!
    const record = makeCalibration(local.model, local.hardware, context, local.actual, occupancy)
    const applied = predict(model, hardware, context, record ? [record] : [], occupancy)
    const theory = predict(model, hardware, context, [], occupancy)
    const alpha = predict(model, hardware, 2 * depth + 128)
    const unguarded =
      record && theory.offload === 1
        ? record.effectiveGBs / makeCalibration(model, hardware, context, 1, occupancy)!.workGB
        : null
    const ape = (pred: number) => Math.abs(error(pred, actual))
    return {
      gpu: hardware.gpus[0].name,
      model: model.id,
      alpha: alpha.speed ? ape(mid(alpha.speed)) : null,
      theory: theory.speed ? ape(mid(theory.speed)) : null,
      unguarded: unguarded === null ? null : ape(unguarded),
      applied: applied.speed ? ape(mid(applied.speed)) : null,
      basis: applied.basis,
      inside: applied.speed ? inside(applied.speed, actual) : null,
    }
  })
  if (!values.json) {
    console.log('Llama 3 pilot, initial depth', depth)
    console.table(folds)
  }
  const matched = folds.filter(
    (f) => f.alpha !== null && f.theory !== null && f.unguarded !== null && f.applied !== null,
  )
  for (const key of ['alpha', 'theory', 'unguarded', 'applied'] as const) {
    const eligible = folds.flatMap((f) => f[key] ?? [])
    assert(matched.length > 0)
    if (key === 'applied')
      pilot.push({
        depth,
        count: eligible.length,
        matched: matched.length,
        engineMAPE: one(mean(eligible)),
        pairedMAPE: one(mean(matched.map((f) => f.applied!))),
      })
    if (!values.json)
      console.log(
        key,
        one(mean(eligible)),
        '% MAPE',
        eligible.length,
        'of',
        data.length,
        '| matched',
        one(mean(matched.map((f) => f[key]!))),
        '% on',
        matched.length,
      )
  }
}

// Llama 2 is outside the shipping catalogue. Use the geometry and Q4_0 file from the
// benchmark instructions. No models are downloaded. The digest identifies the reference
// file and does not certify the identity of every community submission.
const reference: ModelGeometry = {
  architecture: 'llama',
  context: 4096,
  layers: 32,
  kvHeads: 32,
  headDim: 128,
  windowed: false,
  paramsB: 6.738417664,
  activeB: 6.738417664,
  quant: 'Q4_0',
  sizeGB: 3.82580704,
  weightBytes: 3825807040,
  digest: '78b8f9777dd620ad29cd2cffb6653b17fa8a5b1fddc1b8821180d60eedd24d48',
}
const repo = 'localai4/localai-hardware-dataset/raw/2c2c78305f0ca2b94c7a934c8ac1dbf4bc5827c3'
interface Device {
  slug: string
  name: string
  vramGb: number
  memoryBandwidthGbps: number
}
interface Observation {
  sourceId: string
  gpuSlug: string
  modelSlug: string
  quant: string
  backend: string
  runtime: string
  generatedTokens: number
  promptTokens: number
  flashAttention: string | null
  tokensPerSec: number
}
const inventory: Device[] = JSON.parse(
  await pinned(repo, 'gpus.json', '6817153cee7d7c25811f1f6b332fd13db23a32e7cb6aeec882188502bb8e0d7e'),
).rows
const runs: Observation[] = JSON.parse(
  await pinned(
    repo,
    'measured-benchmarks.json',
    'b348e6eb1d8f470627b48b48652b51f8ab34511f0f01f9b2e083afe3aada3959',
  ),
).rows
assert.equal(runs.length, 908)
const devices = new Map(inventory.map((x) => [x.slug, x]))
const groups = [
  ['CUDA', '15013', 'off'],
  ['CUDA', '15013', 'on'],
  ['ROCm', '15021', 'off'],
  ['ROCm', '15021', 'on'],
  ['Metal', '4167', null],
  ['Metal', '4167', 'on'],
] as const
const all = new Set<string>()
const report = groups.map(([backend, thread, fa]) => {
  const selected = runs.filter(
    (r) =>
      r.runtime === 'llama.cpp' &&
      r.modelSlug === 'meta-llama-llama-2-7b-hf' &&
      r.quant === 'Q4_0' &&
      r.sourceId === 'llamacpp-discussion-' + thread &&
      r.backend === backend &&
      r.generatedTokens === 128 &&
      r.promptTokens === 512 &&
      r.flashAttention === fa &&
      !['rtx-4050-laptop', 'rtx-5090'].includes(r.gpuSlug),
  )
  const slugs = new Set(selected.map((r) => r.gpuSlug))
  const targets = [...slugs].flatMap((slug) => {
    const g = devices.get(slug)
    if (!g || !(g.vramGb > 0 && g.memoryBandwidthGbps > 0)) return []
    if (backend === 'ROCm' && !/^(rx-|amd-instinct-|amd-radeon-pro-)/.test(slug)) return []
    const bw = g.memoryBandwidthGbps
    const h = rig(backend, g.name, g.vramGb, bw)
    const p = estimate(reference, h, 512, [], 64)
    if (!p.speed || p.offload !== 1) return []
    const speeds = selected.filter((r) => r.gpuSlug === slug).map((r) => r.tokensPerSec)
    assert(speeds.every((s) => Number.isFinite(s) && s > 0))
    all.add(slug)
    return [{ slug, bw, speed: p.speed, actual: median(speeds), count: speeds.length }]
  })
  assert(targets.length)
  // One fold per GPU label. No result for the held-out label contributes to its baseline.
  const folds = targets.map((t) => {
    const train = targets.filter((r) => r.slug !== t.slug)
    const remote = train.length ? median(train.map((r) => r.actual / r.bw)) * t.bw : null
    return {
      ideal: Math.abs(error(t.bw / reference.sizeGB, t.actual)),
      remote: remote === null ? null : Math.abs(error(remote, t.actual)),
      signed: error(mid(t.speed), t.actual),
      inside: inside(t.speed, t.actual),
      relativeWidth: (t.speed[1] - t.speed[0]) / t.actual,
    }
  })
  const average = (f: (r: (typeof folds)[number]) => number) => one(mean(folds.map(f)))
  return {
    backend,
    fa: fa ?? 'unspecified',
    rows: selected.length,
    used: targets.reduce((n, t) => n + t.count, 0),
    devices: slugs.size,
    scored: targets.length,
    cohort: createHash('sha256')
      .update(
        JSON.stringify(
          targets.map((t) => [t.slug, t.count]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)),
        ),
      )
      .digest('hex'),
    idealMAPE: average((r) => r.ideal),
    remoteMAPE: targets.length === 1 ? null : average((r) => r.remote!),
    engineMAPE: average((r) => Math.abs(r.signed)),
    bias: average((r) => r.signed),
    meanWidthPct: average((r) => 100 * r.relativeWidth),
    medianAPE: one(median(folds.map((r) => Math.abs(r.signed)))),
    inside: folds.filter((f) => f.inside).length,
  }
})
const summary = {
  pilot,
  distinct: all.size,
  used: report.reduce((n, r) => n + r.used, 0),
  groups: report,
}
if (values.json) console.log(JSON.stringify(summary, null, 2))
else {
  console.log('Llama 2, pp512/tg128, by backend and flash attention. Errors in percent.')
  console.table(report)
  console.log('Distinct GPU labels scored', summary.distinct, 'rows used', summary.used)
}
if (values.check) {
  const baseline: typeof summary = JSON.parse(
    await readFile(new URL('./beta-reference.json', import.meta.url), 'utf8'),
  )
  // Compare only identical cohorts. Any change requires reviewing exclusions and rerunning the study.
  assert.equal(summary.distinct, baseline.distinct)
  assert.equal(summary.used, baseline.used)
  assert.equal(pilot.length, baseline.pilot.length)
  for (const [i, p] of pilot.entries()) {
    const b = baseline.pilot[i]
    assert.deepEqual([p.depth, p.count, p.matched], [b.depth, b.count, b.matched])
    assert(
      p.engineMAPE <= b.engineMAPE && p.pairedMAPE <= b.pairedMAPE,
      'Pilot regression at depth ' + p.depth,
    )
  }
  assert.equal(report.length, baseline.groups.length)
  for (const [i, g] of report.entries()) {
    const b = baseline.groups[i]
    assert.deepEqual(
      [g.backend, g.fa, g.rows, g.used, g.devices, g.scored],
      [b.backend, b.fa, b.rows, b.used, b.devices, b.scored],
    )
    assert.equal(g.cohort, b.cohort, 'Device label set changed')
    const cohort = g.backend + ' FA ' + g.fa
    assert(g.engineMAPE <= b.engineMAPE, cohort + ' midpoint error increased')
    assert(g.inside >= b.inside, cohort + ' fewer medians inside the range')
    assert(g.meanWidthPct <= b.meanWidthPct, cohort + ' widening ranges requires review')
  }
}

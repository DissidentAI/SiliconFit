import assert from 'node:assert/strict'
import { llamaBench } from '../../src/native/bench.ts'
import { scan } from '../../src/native/scan.ts'
import { estimate, makeCalibration, type ModelGeometry } from '../../src/engine/index.ts'

const geometry: ModelGeometry = {
  architecture: 'llama',
  digest: '270cba1bd5109f42d03350f60406024560464db173c0e387d91f0426d3bd256d',
  quant: 'unknown',
  paramsB: 0.00026,
  activeB: 0.00026,
  context: 2048,
  layers: 5,
  kvHeads: 4,
  headDim: 8,
  windowed: false,
  weightBytes: 1185376,
  sizeGB: 0.001185376,
}
async function measure(context: number) {
  const r = await llamaBench(
    process.argv[2],
    { mode: 'custom', context, threads: 1, batch: 64, gpuLayers: 0, tokens: 32, repeats: 5 },
    AbortSignal.timeout(30000),
  )
  assert(
    r.backend === 'CPU' &&
      r.digest === geometry.digest &&
      r.version.startsWith('b13705-b3c478156') &&
      r.protocol === 'sf-llama-bench-v1',
  )
  assert(
    r.samples.length === 5 &&
      r.samples.every((s) => s.tokens === 32 && s.promptTokens === 256 && s.tps > 0),
  )
  return {
    context,
    rate: r.median,
    date: r.date.slice(0, 10),
    prompt: r.samples.map((s) => s.promptTps),
    mad: r.mad,
    samples: r.samples.map((s) => s.tps),
    version: r.version,
  }
}

const h = { ...(await scan()), backend: 'CPU' as const, gpus: [], bandwidthGBs: null }
const occupied = (n: number) => n - 256 + 16
const source = await measure(512)
const anchor = makeCalibration(geometry, h, 512, source.rate, occupied(512))
assert(anchor)
const second = process.argv[3] === '--pair' ? await measure(768) : null
let forecasts
if (second) {
  const additional = makeCalibration(geometry, h, 768, second.rate, occupied(768))
  assert(additional)
  forecasts = [640, 896].map((context) => {
    const p = estimate(geometry, h, context, [anchor, additional], occupied(context))
    const t0 = 1 / source.rate
    const dt = Math.max(0, 1 / second.rate - t0)
    const seconds = t0 + (dt * (occupied(context) - occupied(512))) / (occupied(768) - occupied(512))
    const trusted = [source, second].every(
      (r) => r.mad / r.rate <= 0.15 && r.samples.every((v) => Math.abs(v / r.rate - 1) <= 0.35),
    )
    return {
      context,
      rate: trusted ? 1 / seconds : null,
      range: p.speed,
      baseline: context <= 640 ? source.rate : second.rate,
    }
  })
} else {
  forecasts = [768, 1024].map((context) => {
    const p = estimate(geometry, h, context, [anchor], occupied(context))
    assert(p.basis === 'calibrated' && p.speed)
    return { context, range: p.speed, baseline: source.rate }
  })
  assert.equal(estimate(geometry, h, 1536, [anchor], occupied(1536)).basis, 'unknown')
}
console.log('SFFORECAST ' + JSON.stringify(forecasts))
const observations = []
for (const { context } of forecasts) observations.push(await measure(context))
const hosted =
  process.env.GITHUB_ACTIONS === 'true' &&
  process.env.RUNNER_ENVIRONMENT === 'github-hosted' &&
  process.env.GITHUB_REPOSITORY === 'DissidentAI/SiliconFit'
const machine = hosted
  ? {
      os: process.platform,
      arch: process.arch,
      threads: h.threads ?? null,
      ramGiB: h.ramGB ? Math.round(h.ramGB) : null,
    }
  : null
console.log(
  'SFRESULT ' +
    JSON.stringify({ machine, source, ...(second ? { second } : {}), forecasts, observations }),
)

// Isolated experiment. Local history and automatic Ollama calibration never mix with these records.
import { strict as assert } from 'node:assert'
import type { Hardware } from '../../src/contracts.ts'
import { estimate, makeCalibration, models } from '../../src/engine/index.ts'
import source from './512.json' with { type: 'json' }

const snapshot = models.find((m) => m.weightsDigest === source.digest)
assert(snapshot && snapshot.quant === source.quant && snapshot.id === 'smollm2:135m-instruct-q2_K')
// Match the verified GGUF bytes, not the digest of its container manifest.
const geometry = { ...snapshot, digest: source.digest }
const host: Hardware = {
  os: 'Linux',
  arch: 'x64',
  cpu: 'AMD EPYC',
  cores: 8,
  threads: 8,
  backend: 'CPU',
  gpus: [],
  ramGB: 31,
  freeRamGB: null,
  diskGB: null,
  bandwidthGBs: null,
  watts: null,
}
const occupied = (n: number) => n - 256 + source.options.tokens / 2
const anchor = makeCalibration(geometry, host, 512, source.median, occupied(512))
assert(anchor && source.options.context === 512 && source.samples.length === 3)
assert.equal(source.median, source.samples.map((s) => s.tps).sort((a, b) => a - b)[1])
const forecasts = [768, 1024, 1536].map((context) => {
  const p = estimate(geometry, host, context, [anchor], occupied(context))
  return {
    context,
    occupied: occupied(context),
    baseline: source.median,
    basis: p.basis,
    range: p.speed,
    midpoint: p.speed ? (p.speed[0] + p.speed[1]) / 2 : null,
  }
})
assert.deepEqual(
  forecasts.map((f) => f.basis),
  ['calibrated', 'calibrated', 'unknown'],
)
console.log(JSON.stringify(forecasts, null, 2))

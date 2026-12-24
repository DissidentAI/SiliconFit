// Scores the frozen forecasts only. Never refit after observing the answers.
import { strict as assert } from 'node:assert'
import source from './512.json' with { type: 'json' }
import a from './768.json' with { type: 'json' }
import b from './1024.json' with { type: 'json' }
import forecasts from './forecast.json' with { type: 'json' }
const frozen = Date.parse('2026-12-24T23:32:51Z')
const median = (xs: number[]) => xs.sort((x, y) => x - y)[1]
const mean = (xs: number[]) => xs.reduce((x, y) => x + y, 0) / xs.length
assert(Date.parse(source.date) < frozen)
for (const run of [source, a, b]) {
  assert.equal(run.protocol, 'sf-llama-bench-v1')
  for (const key of ['digest', 'version', 'backend', 'quant', 'engine'] as const)
    assert.equal(run[key], source[key])
  assert.deepEqual({ ...run.options, context: 512 }, source.options)
  assert.equal(run.samples.length, 3)
  for (const sample of run.samples) {
    assert.equal(sample.tokens, 32)
    assert.equal(sample.promptTokens, 256)
    assert(Math.abs(sample.tps * sample.durationMs - 32000) < 1e-6)
  }
  assert.equal(run.median, median(run.samples.map((s) => s.tps)))
  assert.equal(run.mad, median(run.samples.map((s) => Math.abs(s.tps - run.median))))
}
const results = [a, b].map((r) => {
  assert(Date.parse(r.date) > frozen)
  const prediction = forecasts.find((f) => f.context === r.options.context)
  assert(prediction && prediction.range && prediction.midpoint)
  const [lo, hi] = prediction.range
  assert.equal(prediction.baseline, source.median)
  assert.equal(prediction.occupied, r.options.context - 256 + 16)
  assert.equal(prediction.midpoint, (lo + hi) / 2)
  const error = (rate: number) => 100 * Math.abs(rate / r.median - 1)
  return {
    capacity: r.options.context,
    observed: r.median,
    mad: r.mad,
    mid: prediction.midpoint,
    inside: r.median >= lo && r.median <= hi,
    errorPct: error(prediction.midpoint),
    constantPct: error(source.median),
  }
})
console.table(results)
for (const key of ['errorPct', 'constantPct'] as const)
  console.log(key, mean(results.map((r) => r[key])).toFixed(1))

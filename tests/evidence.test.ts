import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assess, reviewHistory, type RecordPair } from '../src/evidence.ts'
import { models } from '../src/engine/index.ts'
import { summarize } from '../src/native/bench.ts'
import { presets, optionsSchema } from '../src/profile.ts'
import { spawnSync } from 'node:child_process'
const runtime = '1.2.3'
function fixture(time: number, rates = [100, 98, 102]): RecordPair {
  const { id, quant, digest } = models[0]
  return {
    hardware: { ...presets['CPU only'], bandwidthGBs: null },
    run: {
      date: new Date(time).toISOString(),
      id,
      quant,
      digest,
      engine: 'ollama',
      version: runtime,
      backend: 'CPU',
      protocol: 'sf-ollama-v1',
      verifiedContext: true,
      options: { mode: 'custom', context: 512, repeats: rates.length, tokens: 48 },
      ...summarize(
        rates.map((tps) => ({
          tps,
          promptTokens: 53,
          promptTotalTokens: 77,
          tokens: 48,
          ttftMs: 10,
          loadMs: 2,
          promptTps: 1200,
          durationMs: 48000 / tps + 80,
        })),
      ),
    },
  }
}
test('calibration derives KV occupancy from the full prompt and excludes missing counters', () => {
  const pair = fixture(0)
  assert.equal(assess(pair, runtime).candidate?.occupiedTokens, 101)
  delete pair.run.samples[1].promptTotalTokens
  assert.equal(assess(pair, runtime).status, 'depth')
  pair.run.samples[1].promptTotalTokens = 500
  assert.equal(assess(pair, runtime).candidate, null)
})
test('quick samples, outliers, mismatched placements or revisions cannot calibrate', () => {
  for (const rates of [[100], [88, 88], [100, 100, 200], [65.9, 40.9, 174.8], [90, 110, 130]]) {
    assert.equal(assess(fixture(0, rates), runtime).candidate, null)
  }
  for (const invalid of [
    { quant: null },
    { digest: 'f'.repeat(64) },
    { version: '0.1.1' },
    { backend: 'unknown' as const },
    { verifiedContext: false },
    { mad: 0 },
  ]) {
    const pair = fixture(0)
    Object.assign(pair.run, invalid)
    assert.equal(assess(pair, runtime).candidate, null)
  }
})
test('runtime, threads, batch and GPU settings must match', () => {
  const pair = fixture(0)
  assert.equal(assess(pair, 'unknown').status, 'runtime')
  for (const tuning of [{ threads: 1 }, { batch: 8 }, { gpuLayers: 0 }]) {
    assert.equal(assess(pair, runtime, tuning).status, 'settings')
    const row = fixture(1)
    Object.assign(row.run.options, tuning)
    assert.equal(assess(row, runtime, tuning).status, 'eligible')
  }
})
test('replay never fits on the current or a future measurement, including equal timestamps', () => {
  const rows = [fixture(32, [124, 125, 126]), fixture(12), fixture(12)]
  const { audit } = reviewHistory(rows, runtime)
  assert.equal(audit[1].replay, null)
  assert.equal(audit[2].replay, null)
  assert.ok(Math.abs(audit[0].replay!.errorPct + 20) < 1e-6)
  rows[0].hardware.cpu = 'Different CPU'
  assert.equal(reviewHistory(rows, runtime).audit[0].replay, null)
})
test('short contexts require an explicit safe cap', () => {
  const o = { mode: 'custom', context: 128, tokens: 32 }
  assert.ok(optionsSchema.safeParse(o).success)
  for (const invalid of [{ context: 127 }, { tokens: 33 }, { tokens: undefined }, { mode: 'deep' }])
    assert.equal(optionsSchema.safeParse({ ...o, ...invalid }).success, false)
})
test('CLI rejects occupancy outside the reservation', () => {
  for (const invalid of ['-1', '513', '1.5', 'NaN']) {
    const out = spawnSync(
      process.execPath,
      [
        '--import',
        'tsx',
        'src/cli.ts',
        'simulate',
        '--context',
        '512',
        '--occupied=' + invalid,
        '--json',
      ],
      { encoding: 'utf8' },
    )
    assert.equal(out.status, 2)
    assert.match(JSON.parse(out.stderr).error, /occupied/)
  }
})

test('public CPU evidence reproduces summaries, quality decisions and the prior 1024 forecast', async () => {
  const raw = (await import('../research/cpu-runs.json', { with: { type: 'json' } })).default
  const records: RecordPair[] = raw.map((run) => ({
    hardware: fixture(0).hardware,
    run: run as RecordPair['run'],
  }))
  for (const { run: r } of records) {
    const stats = summarize(r.samples)
    assert.equal(stats.median, r.median)
    assert.equal(stats.mad, r.mad)
    assert.equal(r.verifiedContext, true)
    assert.equal(r.samples.length, r.options.repeats)
  }
  const { audit } = reviewHistory(records, raw[0].version, { threads: 1 })
  assert.equal(assess(records[0], raw[0].version).status, 'variable')
  assert.deepEqual(
    audit.slice(1, 4).map((x) => x.status),
    ['eligible', 'eligible', 'eligible'],
  )
  assert.equal(audit[4].occupied, 101)
  assert.deepEqual(audit[4].replay?.range, [83.36186492400674, 154.81489200172678])
  assert.ok(audit[5].noisy && audit[6].noisy)
})

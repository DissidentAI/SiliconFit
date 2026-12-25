import test from 'node:test'
import assert from 'node:assert/strict'
import { forecast, holdout, profiles, measuredCount } from '../src/data/depth.ts'

test('latency interpolation requires bounded distinct anchors, with no production extrapolation', () => {
  const a = { depth: 0, tps: 100 },
    b = { depth: 100, tps: 50 }
  assert.equal(forecast(a, b, 50)?.latency, 1 / 0.015)
  assert.equal(forecast(a, b, 50)?.nearest, 100)
  assert.equal(forecast(a, b, 150), null)
  assert.equal(forecast(a, b, 150, true)?.latency, 40)
  for (const v of [0, -1, NaN, Infinity]) assert.equal(forecast({ ...a, tps: v }, b, 50), null)
  assert.equal(forecast(b, a, 50), null)
  assert.equal(forecast(a, { ...b, tps: 150 }, 50)?.latency, 100)
})
test('matched CUDA workloads preserve CPU offload and the withheld rate cannot affect its forecast', () => {
  assert.equal(measuredCount, 634)
  assert.equal(profiles.length, 235)
  const complete = profiles.filter((r) => holdout(r))
  assert.equal(complete.length, 182)
  const large = complete.filter((r) => r.paramsB >= 20)
  assert.equal(large.length, 93)
  assert.equal(large.filter((r) => r.count === 2).length, 7)
  assert.equal(large.filter((r) => r.cpuExperts > 0).length, 28)
  for (const p of profiles) {
    assert.deepEqual(Object.keys(p), [
      'gpu',
      'count',
      'cpu',
      'ram',
      'driver',
      'date',
      'threads',
      'model',
      'quant',
      'paramsB',
      'sizeGiB',
      'cpuExperts',
      'gguf',
      'points',
    ])
    assert(!JSON.stringify(p).includes('@'))
    assert.match(p.gguf, /^unsloth\/[\w./-]+\.gguf$/)
    assert(!p.gguf.includes('..'))
    assert(
      p.points.every(
        (m, i) => m.tps > 0 && m.sd >= 0 && m.promptTps > 0 && (!i || m.depth > p.points[i - 1].depth),
      ),
    )
  }
  for (const stress of [false, true]) {
    const scores = large.map((p) => holdout(p, stress)!)
    assert.equal(
      (scores.reduce((s, x) => s + x.error, 0) / scores.length).toFixed(2),
      stress ? '8.24' : '2.80',
    )
    for (const p of large) {
      const s = holdout(p, stress)!
      const changed = {
        ...p,
        points: p.points.map((x) => (x.depth === s.target ? { ...x, tps: 1 } : x)),
      }
      assert.equal(holdout(changed, stress)?.latency, s.latency)
      assert.equal(holdout({ ...p, points: p.points.concat(p.points[0]) }, stress), null)
    }
  }
})
import { transferAudit } from '../src/data/paired.ts'
test('UI transfer audit reports only matched single GPU profiles, separate from interpolation', () => {
  const evaluated = profiles.flatMap(transferAudit)
  assert.equal(evaluated.length, 88)
  for (const depth of [0, 4096]) {
    const rows = evaluated.filter((r) => r.depth === depth)
    assert.equal(rows.length, 44)
    assert(rows.every((r) => r.peers >= 3))
    const error = rows.reduce((s, r) => s + 100 * Math.abs(r.estimate / r.actual - 1), 0) / rows.length
    assert(Math.abs(error - (depth === 0 ? 4.71 : 5.91)) < 0.01)
  }
  const r = profiles.find((r) => transferAudit(r).length)!
  for (const change of [{ count: 2 }, { cpuExperts: 2 }, { gguf: 'unknown' }, { gpu: 'unknown' }])
    assert.deepEqual(transferAudit({ ...r, ...change }), [])
})

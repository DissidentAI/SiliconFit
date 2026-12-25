import test from 'node:test'
import assert from 'node:assert/strict'
import { browserVariation, loadTiny, bytes, expected, verifyTokens } from '../src/tiny.ts'

test('the benchmark validates the specific file and every generated token', async () => {
  const { signal } = new AbortController()
  for (const n of [0, bytes - 1, bytes + 1, bytes]) {
    await assert.rejects(
      loadTiny(new File([new Uint8Array(n)], 'stories260K.gguf'), signal),
      n === bytes ? /hash/ : /size/,
    )
  }
  verifyTokens(expected)
  assert.throws(() => verifyTokens(expected.slice(1)))
  for (const i of expected.keys()) {
    const ids = expected.slice()
    ids[i]++
    assert.throws(() => verifyTokens(ids))
  }
})

test('browser spread flags a single outlying duration even with low MAD', () => {
  const noisy = (rates: number[], madTps: number) =>
    browserVariation({ milliseconds: rates.map((r) => 16000 / r), medianTps: rates[1], madTps })
  assert.equal(noisy([340, 352, 914], 12), true)
  assert.equal(noisy([340, 352, 354], 2), false)
  assert.equal(noisy([65, 100, 105], 5), false)
  assert.equal(noisy([60, 100, 105], 5), true)
  assert.equal(noisy([80, 100, 120], 20), true)
})

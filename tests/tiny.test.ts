import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTiny, bytes, expected, verifyTokens } from '../src/tiny.ts'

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

import assert from 'node:assert/strict'
import http from 'node:http'
import type { TestContext } from 'node:test'
import { test } from 'node:test'
import type { Options, Progress } from '../src/contracts.ts'
import { chat, inventory, pull, sampleFromOllama } from '../src/native/ollama.ts'
import { benchmark, llamaBench, parseLlamaBench, plan } from '../src/native/bench.ts'

const id = 'tiny:1b',
  digest = 'a'.repeat(64)
const row = { name: id, digest, size: 1_000_000_000, details: { quantization_level: 'Q4_K_M' } }
const info = { model_info: { 'general.architecture': 'llama' } }
const sample = {
  done: true,
  eval_count: 5,
  eval_duration: 500_000_000,
  prompt_eval_count: 9,
  prompt_eval_cached_count: 5,
  prompt_eval_duration: 100_000_000,
  load_duration: 4_000_000,
}
const quick: Options = { mode: 'quick', context: 1024 }
const messages = [{ role: 'user' as const, content: 'Test' }]
const signal = () => new AbortController().signal
const ignore = () => {}

// This fixture binds an ephemeral test port. Redirect only our client's port so
// no running Ollama service is accessed and real model weights are never pulled.
async function localFixture(
  t: TestContext,
  handler: (path: string, body: Record<string, unknown>, res: http.ServerResponse) => void,
) {
  const server = http.createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    handler(req.url!, raw ? JSON.parse(raw) : {}, res)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const request = http.request
  t.mock.method(
    http,
    'request',
    (opts: http.RequestOptions, cb: (res: http.IncomingMessage) => void) => {
      assert.equal(opts.host, '127.0.0.1')
      assert.equal(opts.port, 11434)
      assert.equal(opts.agent, false)
      return request({ ...opts, port: address.port }, cb)
    },
  )
}

function metadata(path: string, res: http.ServerResponse) {
  const replies: Record<string, unknown> = {
    '/api/version': { version: '0.14.0' },
    '/api/ps': { models: [{ size: 2 ** 30, size_vram: 0, digest }] },
    '/api/show': info,
    '/api/tags': { models: [row] },
  }
  if (replies[path]) {
    res.end(JSON.stringify(replies[path]))
    return true
  }
  return false
}

test('reject cloud aliases, malformed names and remote metadata before sharing a prompt', async (t) => {
  const paths: string[] = []
  await localFixture(t, (path, _body, res) => {
    paths.push(path)
    if (path === '/api/tags')
      res.end(
        JSON.stringify({
          models: [
            row,
            { ...row, name: 'foo:cloud' },
            { ...row, name: 'proxy:1b', remote_host: 'https://example.invalid' },
          ],
        }),
      )
    else res.end(JSON.stringify({ ...info, remote_model: 'proxy' }))
  })
  assert.deepEqual(await inventory(), [{ id, digest, quant: 'Q4_K_M', sizeGB: 1 }])
  for (const invalid of [
    'foo:32b-cloud',
    'foo:cloud',
    '../secret',
    'https://localhost:80',
    'a;whoami',
    'a\nfoo',
  ]) {
    await assert.rejects(chat(invalid, messages, quick, signal(), ignore), /local Ollama/)
  }
  await assert.rejects(chat(id, messages, quick, signal(), ignore), /remotely/)
  assert.deepEqual(paths, ['/api/tags', '/api/tags', '/api/show'])
})

test('no redirects followed and no daemon response body in errors', async (t) => {
  let requests = 0
  await localFixture(t, (_p, _b, res) => {
    requests++
    res.writeHead(302, { Location: 'http://127.0.0.1:11434/api/tags' })
    res.end('secret')
  })
  await assert.rejects(inventory(), /HTTP 302/)
  assert.equal(requests, 1)
})

test('chat assembles fragmented NDJSON, streams visible output and times the first emitted token', async (t) => {
  await localFixture(t, (path, body, res) => {
    if (metadata(path, res)) return
    assert.equal(path, '/api/chat')
    assert.deepEqual(body.options, { temperature: 0, seed: 42, num_ctx: 1024, num_predict: 256 })
    res.write('{"message":{"thinking":"hidden"}}\n{"mess')
    res.end('age":{"content":"Très bien"}}\n' + JSON.stringify(sample))
  })
  const stream: Progress[] = []
  const result = await chat(id, messages, quick, signal(), (e) => stream.push(e))
  assert.deepEqual(stream, [{ text: 'Très bien' }])
  assert.equal(result.tokens, 5)
  assert.equal(result.tps, 10)
  assert.equal(result.promptTps, 40)
  assert.equal(result.promptTokens, 4)
  assert.equal(result.loadMs, 4)
  assert.ok(result.ttftMs !== null && result.ttftMs <= result.durationMs)
})

test('layer progress, completed digest verification, partial download and offline failures', async (t) => {
  let attempt = 0
  await localFixture(t, (path, body, res) => {
    if (metadata(path, res)) return
    assert.equal(path, '/api/pull')
    assert.deepEqual(body, { model: id, stream: true })
    attempt++
    if (attempt === 4) {
      res.destroy()
      return
    }
    res.write('{"status":"pulling","completed":6,"total":10}\n')
    res.end(attempt <= 2 ? '{"status":"success"}\n' : '')
  })
  const stream: Progress[] = []
  await pull(id, signal(), (e) => stream.push(e), digest)
  assert.deepEqual(stream, [{ status: 'pulling', completed: 6, total: 10 }, { status: 'success' }])
  await assert.rejects(pull(id, signal(), ignore, 'b'.repeat(64)), /manifest differs/)
  await assert.rejects(pull(id, signal(), ignore), /interrupted/)
  await assert.rejects(pull(id, signal(), ignore), /unavailable/)
  await assert.rejects(pull('thirdparty/name:1', signal(), ignore), /library/)
})

test('benchmark records actual counts, excludes warm-up and reports median and MAD', async (t) => {
  const samples = [1, 10, 12, 6]
  const requests: Record<string, unknown>[] = []
  await localFixture(t, (path, body, res) => {
    if (metadata(path, res)) return
    assert.equal(path, '/api/chat')
    requests.push(body)
    res.end(JSON.stringify({ ...sample, eval_count: samples.shift() }))
  })
  const result = await benchmark(id, { mode: 'standard', context: 4096 }, signal(), ignore)
  assert.equal(result.protocol, 'sf-ollama-v1')
  assert.deepEqual(
    requests.map((r) => (r.options as { num_predict: number }).num_predict),
    [8, 128, 128, 128],
  )
  assert.equal(new Set(requests.map((r) => JSON.stringify(r.messages))).size, 4)
  assert.equal(result.median, 20)
  assert.equal(result.mad, 4)
  assert.equal(result.samples.length, 3)
  assert.equal(result.backend, 'CPU')
  assert.equal(result.digest, digest)
  assert.equal(result.version, '0.14.0')
  assert.ok(!JSON.stringify(result).includes('Explain in detail'))
})

test('abort interrupts an active inference with no partial run', async (t) => {
  const ac = new AbortController()
  await localFixture(t, (path, _body, res) => {
    if (metadata(path, res)) return
    res.write('{"message":{"content":"word"}}\n')
    setTimeout(() => ac.abort(), 10)
  })
  await assert.rejects(benchmark(id, quick, ac.signal, ignore), { name: 'AbortError' })
})

test('reject malformed responses and resource limit violations', async () => {
  assert.throws(() => sampleFromOllama({ ...sample, eval_duration: 0 }, 1, 2))
  assert.throws(() => sampleFromOllama({ ...sample, prompt_eval_cached_count: 10 }, 1, 2))
  assert.equal(sampleFromOllama({ ...sample, prompt_eval_cached_count: 9 }, 1, 2).promptTps, null)
  assert.deepEqual(plan({ ...quick, tokens: 100, repeats: 2 }), {
    ...quick,
    tokens: 32,
    repeats: 1,
  })
  assert.equal(plan({ ...quick, mode: 'deep' }).repeats, 5)
  for (const x of [
    { context: 99999999 },
    { threads: -1 },
    { repeats: 11 },
    { tokens: '2' },
    { batch: 2049 },
    { gpuLayers: -1 },
    { other: true },
  ])
    assert.throws(() => plan({ ...quick, ...x } as Options), /Invalid inference options/)
  for (const f of ['../path.bin', 'model1.gguf,model2.gguf', '//remote/model.gguf'])
    await assert.rejects(llamaBench(f, quick, signal()), /local .gguf/)
})

test('llama-bench uses raw samples_ns, separate prompt workload and no file names', () => {
  const base = {
    build_commit: '932b88aa',
    build_number: 5163,
    n_gpu_layers: 0,
    backends: 'CPU',
    model_filename: '/private/file.gguf',
  }
  const raw = JSON.stringify([
    { ...base, n_prompt: 256, n_gen: 0, samples_ns: [1e9] },
    { ...base, n_prompt: 0, n_gen: 32, samples_ns: [2e9] },
  ])
  const run = parseLlamaBench(raw, quick, digest, new Date().toISOString())
  assert.equal(run.median, 16)
  assert.equal(run.samples[0].promptTps, 256)
  assert.equal(run.protocol, 'sf-llama-bench-v1')
  assert.equal(run.samples[0].ttftMs, null)
  assert.ok(!JSON.stringify(run).includes('private'))
  assert.throws(() => parseLlamaBench(raw, { ...quick, mode: 'standard' }, digest, ''))
})

test('discard an Ollama run when ps reports a different effective context', async (t) => {
  await localFixture(t, (path, _body, res) => {
    if (path === '/api/ps') {
      res.end(
        JSON.stringify({ models: [{ digest, size: 1024, size_vram: 0, context_length: 512 }] }),
      )
      return
    }
    if (!metadata(path, res)) res.end(JSON.stringify(sample))
  })
  await assert.rejects(benchmark(id, quick, signal(), ignore), /requested context/)
})

test('a positive GPU allocation cannot identify the actual accelerator API', async (t) => {
  await localFixture(t, (path, _body, res) => {
    if (path === '/api/ps') {
      res.end(
        JSON.stringify({ models: [{ digest, size: 1024, size_vram: 512, context_length: 1024 }] }),
      )
      return
    }
    if (!metadata(path, res)) res.end(JSON.stringify(sample))
  })
  const result = await benchmark(id, quick, signal(), ignore)
  assert.equal(result.backend, 'unknown')
})

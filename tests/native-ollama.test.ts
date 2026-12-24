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
  eval_duration: 500_000,
  prompt_eval_count: 9,
  prompt_eval_cached_count: 5,
  prompt_eval_duration: 100_000,
  load_duration: 4_000,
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
  assert.equal(result.tps, 10000)
  assert.equal(result.promptTps, 40000)
  assert.equal(result.promptTokens, 4)
  assert.equal(result.promptTotalTokens, 9)
  assert.equal(result.loadMs, 0.004)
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
  assert.equal(result.median, 20000)
  assert.equal(result.mad, 4000)
  assert.equal(result.samples.length, 3)
  assert.equal(result.backend, 'CPU')
  assert.equal(result.verifiedContext, false)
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

const llamaConfig = {
  build_commit: 'b3c478156',
  build_number: 13705,
  n_gpu_layers: 0,
  backends: 'CPU',
  model_filename: '/private/file.gguf',
  model_type: 'llama 1B Q4_K_M',
  model_size: 500000000,
  model_n_params: 1000000000,
  embeddings: false,
  type_k: 'f16',
  type_v: 'f16',
  n_threads: 2,
  n_depth: 768,
  n_batch: 64,
  n_ubatch: 512,
}
function llamaFixture(common = {}, generation = {}) {
  const base = { ...llamaConfig, ...common }
  return JSON.stringify([
    { ...base, n_prompt: 256, n_gen: 0, samples_ns: [1e9] },
    { ...base, n_prompt: 0, n_gen: 32, samples_ns: [2e9], ...generation },
  ])
}

test('llama-bench uses raw samples_ns, separate prompt workload and no file names', () => {
  const raw = llamaFixture()
  const run = parseLlamaBench(raw, quick, digest, new Date().toISOString())
  assert.equal(run.median, 16)
  assert.equal(run.samples[0].promptTps, 256)
  assert.equal(run.protocol, 'sf-llama-bench-v1')
  assert.equal(run.options.threads, 2)
  assert.equal(run.options.batch, 64)
  assert.equal(run.quant, 'Q4_K_M')
  assert.equal(run.version, 'b13705-b3c478156')
  assert.equal(run.samples[0].ttftMs, null)
  assert.ok(!JSON.stringify(run).includes('private'))
  assert.throws(() => parseLlamaBench(raw, { ...quick, mode: 'standard' }, digest, ''))
})

test('llama-bench rejects mixed measurements, implausible times and switches of build or model', () => {
  const date = new Date().toISOString()
  for (const changed of [
    { build_commit: 'abc12345' },
    { build_number: 10 },
    { model_filename: '/other.gguf' },
    { model_type: 'llama 2B F32' },
    { model_size: 123 },
    { model_n_params: 42 },
    { n_threads: 4 },
    { n_gpu_layers: 1 },
    { backends: 'CUDA' },
    { n_batch: 32 },
    { n_depth: 0 },
    { n_ubatch: 64 },
    { type_v: 'q8_0' },
    { flash_attn: 1 },
    { samples_ns: [0] },
    { samples_ns: [0.1] },
    { samples_ns: [Number.MAX_SAFE_INTEGER + 1] },
  ]) {
    assert.throws(() => parseLlamaBench(llamaFixture({}, changed), quick, digest, date))
  }
  assert.throws(() => parseLlamaBench(llamaFixture(), quick, digest, date, '/other.gguf'))
  assert.throws(() => parseLlamaBench(llamaFixture(), quick, '1234', date))
})

test('llama-bench checks workload against the requested depth, threads, batch, GPU and output cap', () => {
  const date = new Date().toISOString()
  for (const settings of [{ threads: 6 }, { batch: 8 }, { gpuLayers: 1 }, { context: 4096 }]) {
    assert.throws(() => parseLlamaBench(llamaFixture(), { ...quick, ...settings }, digest, date))
  }
  for (const both of [{ n_depth: undefined }, { n_depth: 0 }, { type_k: 'q8_0' }, { embeddings: true }])
    assert.throws(() => parseLlamaBench(llamaFixture(both), quick, digest, date))
  const long: Options = { ...quick, mode: 'custom', tokens: 512, repeats: 1 }
  const run = parseLlamaBench(llamaFixture({ n_depth: 512 }, { n_gen: 512 }), long, digest, date)
  assert.equal(run.samples[0].tokens, 512)
  assert.throws(() => parseLlamaBench(llamaFixture({}, { n_gen: 512 }), long, digest, date))
})

test('llama-bench identifies explicit quantizations and leaves guessed ones unknown', () => {
  for (const [label, quant] of [
    ['Q4_K - Medium', 'Q4_K_M'],
    ['Q2_K - Medium', 'Q2_K'],
    ['Q3_K - Large', 'Q3_K_L'],
    ['IQ4_XS - 4.25 bpw', 'IQ4_XS'],
    ['MXFP4 MoE', 'MXFP4'],
    ['all F32', 'F32'],
    ['(guessed) F32', null],
    ['ambiguous', null],
  ]) {
    const raw = llamaFixture({ model_type: 'llama 1B ' + label })
    assert.equal(parseLlamaBench(raw, quick, digest, new Date().toISOString()).quant, quant)
  }
})

test('short custom contexts are valid only for limited Ollama runs', async () => {
  const short: Options = { context: 128, mode: 'custom', tokens: 32, repeats: 1 }
  assert.equal(plan(short).context, 128)
  assert.throws(() => plan({ ...short, tokens: 33 }))
  assert.throws(() => parseLlamaBench(llamaFixture(), short, digest, ''), /512/)
  await assert.rejects(llamaBench('test.gguf', short, signal()), /512/)
})

test('older Ollama prompt counts give no evidence of total occupied cache', () => {
  const old = sampleFromOllama({ ...sample, prompt_eval_cached_count: undefined }, 1, 2)
  assert.equal(old.promptTokens, 9)
  assert.equal(old.promptTotalTokens, null)
  const cached = sampleFromOllama({ ...sample, prompt_eval_cached_count: 9 }, 1, 2)
  assert.equal(cached.promptTotalTokens, 9)
  assert.equal(cached.promptTokens, 0)
  assert.equal(cached.promptTps, null)
})

test('reject impossible wall, first-token, and generation durations', () => {
  for (const [first, wall] of [
    [-1, 1],
    [2, 1],
    [0, 0],
    [NaN, 1],
    [0, Infinity],
  ])
    assert.throws(() => sampleFromOllama(sample, first, wall))
  assert.throws(() => sampleFromOllama({ ...sample, eval_duration: 5e9 }, 1, 2))
})

test('reject Ollama tag changes during the last measured request', async (t) => {
  let calls = 0
  await localFixture(t, (path, _body, res) => {
    if (path === '/api/tags' && calls === 2) {
      res.end(JSON.stringify({ models: [{ ...row, digest: 'b'.repeat(64) }] }))
    } else if (!metadata(path, res)) {
      calls++
      res.end(JSON.stringify(sample))
    }
  })
  await assert.rejects(benchmark(id, quick, signal(), ignore), /revision changed/)
  assert.equal(calls, 2)
})

test('reject version changes during the benchmark, and ambiguous local tags', async (t) => {
  let versions = 0
  await localFixture(t, (path, _body, res) => {
    if (path === '/api/version') {
      res.end(JSON.stringify({ version: '1.0.' + versions++ }))
    } else if (path === '/api/tags' && versions >= 2) {
      res.end(JSON.stringify({ models: [row, row] }))
    } else if (!metadata(path, res)) res.end(JSON.stringify(sample))
  })
  await assert.rejects(benchmark(id, quick, signal(), ignore), /version changed/)
  await assert.rejects(chat(id, messages, quick, signal(), ignore), /Ambiguous/)
})

test('reject Ollama responses with unexpected model identity or excess generation', async (t) => {
  const replies = [{ ...sample, model: 'another-model' }, sample, { ...sample, eval_count: 33 }]
  await localFixture(t, (path, _body, res) => {
    if (!metadata(path, res)) res.end(JSON.stringify(replies.shift()))
  })
  await assert.rejects(chat(id, messages, quick, signal(), ignore), /Unexpected model/)
  await assert.rejects(benchmark(id, quick, signal(), ignore), /exceeded/)
})

test('discard a run that switched from CPU to accelerator between repetitions', async (t) => {
  let placement = 0
  await localFixture(t, (path, _body, res) => {
    if (path === '/api/ps') {
      res.end(JSON.stringify({ models: [{ digest, size: 1024, size_vram: placement++ * 256 }] }))
    } else if (!metadata(path, res)) res.end(JSON.stringify(sample))
  })
  await assert.rejects(
    benchmark(id, { ...quick, mode: 'standard' }, signal(), ignore),
    /placement changed/,
  )
})

test('discard an Ollama run when ps reports a different effective context', async (t) => {
  await localFixture(t, (path, _body, res) => {
    if (path === '/api/ps') {
      res.end(JSON.stringify({ models: [{ digest, size: 1024, size_vram: 0, context_length: 512 }] }))
      return
    }
    if (!metadata(path, res)) res.end(JSON.stringify(sample))
  })
  await assert.rejects(benchmark(id, quick, signal(), ignore), /requested context to 512/)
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
  assert.equal(result.verifiedContext, true)
})

test('one missing context observation disqualifies the entire run for calibration', async (t) => {
  let count = 0
  await localFixture(t, (path, _body, res) => {
    if (path === '/api/ps') {
      const context_length = count++ === 1 ? undefined : 1024
      res.end(JSON.stringify({ models: [{ digest, size: 1024, size_vram: 0, context_length }] }))
    } else if (!metadata(path, res)) res.end(JSON.stringify(sample))
  })
  const result = await benchmark(id, { ...quick, mode: 'standard' }, signal(), ignore)
  assert.equal(result.backend, 'CPU')
  assert.equal(result.verifiedContext, false)
})

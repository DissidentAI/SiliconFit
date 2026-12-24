import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import type { BigIntStats } from 'node:fs'
import { open, realpath, stat } from 'node:fs/promises'
import { relative } from 'node:path'
import { promisify } from 'node:util'
import { z } from 'zod'
import type { Backend, Options, Progress, Run, Sample } from '../contracts.ts'
import { chat, checkedOptions, localModel, placement, version } from './ollama.ts'
import { executable, toolEnvironment } from './platform.ts'

const plans = { quick: [32, 1], standard: [128, 3], deep: [256, 5] }
export function plan(input: Options) {
  const opts = checkedOptions(input)
  const [tokens, repeats] =
    opts.mode === 'custom' ? [opts.tokens ?? 128, opts.repeats ?? 3] : plans[opts.mode]
  return { ...opts, tokens, repeats }
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const i = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2
}
export function summarize(samples: Sample[]) {
  if (!samples.length) throw new Error('No measurements')
  const middle = median(samples.map((x) => x.tps))
  return { samples, median: middle, mad: median(samples.map((x) => Math.abs(x.tps - middle))) }
}

// A deterministic leading letter reduces reuse of previously cached prompt text.
function prompt(index: number) {
  return (
    String.fromCharCode(65 + index) +
    '. Explain in detail how a computer stores and retrieves information. Describe the roles of registers, cache, main memory and storage. Give a concrete example for each layer, then trace a file read from disk to a running program.'
  )
}

/** Call only after consent. Warm-up is excluded and partial runs are discarded. */
export async function benchmark(
  id: string,
  input: Options,
  signal: AbortSignal,
  report: (event: Progress) => void,
): Promise<Run> {
  const options = plan(input)
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(60 * 60 * 1000)])
  const [model, v, hasSMI] = await Promise.all([
    localModel(id, timeout),
    version(timeout).catch(() => 'unknown'),
    executable('nvidia-smi'),
  ])
  const samples: Sample[] = []
  const date = new Date().toISOString()
  report({ status: 'Warm-up', completed: 0, total: options.repeats })
  await chat(id, [{ role: 'user', content: prompt(0) }], { ...options, tokens: 8 }, timeout, () => {}, {
    gpu: false,
    revision: model.digest,
    warmup: true,
  })
  let backend: Backend = 'CPU'
  let observedCpu: boolean | null = null
  let verifiedContext = true
  for (let i = 1; i <= options.repeats; i++) {
    timeout.throwIfAborted()
    report({ status: 'Run ' + i, completed: i - 1, total: options.repeats })
    const sample = await chat(id, [{ role: 'user', content: prompt(i) }], options, timeout, () => {}, {
      gpu: !!hasSMI,
      revision: model.digest,
    })
    samples.push(sample)
    const device = await placement(model.digest, timeout).catch(() => null)
    timeout.throwIfAborted()
    if (device?.context == null) verifiedContext = false
    if (device?.context && device.context !== options.context)
      throw new Error(
        'Ollama changed the requested context to ' +
          device.context +
          ' tokens. Choose the effective context and retry.',
      )
    if (device?.cpu != null) {
      if (observedCpu !== null && observedCpu !== device.cpu)
        throw new Error('Ollama device placement changed during the benchmark')
      observedCpu = device.cpu
    }
    if (!device?.cpu) backend = 'unknown'
    report({ status: 'Run ' + i, completed: i, total: options.repeats })
  }
  // A tag can be moved while the final request is still generating.
  const [after, current] = await Promise.all([
    localModel(id, timeout),
    version(timeout).catch(() => 'unknown'),
  ])
  timeout.throwIfAborted()
  if (model.digest !== after.digest || model.quant !== after.quant)
    throw new Error('Model revision changed during the benchmark')
  if (v !== 'unknown' && current !== 'unknown' && current !== v)
    throw new Error('Ollama version changed during the benchmark')
  return {
    protocol: 'sf-ollama-v1',
    date,
    id,
    quant: model.quant,
    digest: model.digest,
    engine: 'ollama',
    version: current === v ? v : 'unknown',
    backend,
    verifiedContext,
    options,
    ...summarize(samples),
  }
}

// The two synthetic tests must describe one model, build and configuration.
// Keep these fields transient. In particular, the filename never enters a Run.
const llamaSettings = z.object({
  build_commit: z.string().regex(/^(?:[0-9a-f]{6,64}|unknown)$/i),
  build_number: z.number().int().nonnegative(),
  backends: z.string().min(1),
  n_gpu_layers: z.int().min(-1).max(999),
  n_depth: z.int().nonnegative(),
  n_threads: z.int().min(1).max(256),
  n_batch: z.int().min(1).max(2048),
  n_ubatch: z.int().positive(),
  model_filename: z.string().min(1),
  model_type: z.string().min(1),
  model_size: z.int().positive(),
  model_n_params: z.int().positive(),
  type_k: z.literal('f16'),
  type_v: z.literal('f16'),
  embeddings: z.literal(false),
  flash_attn: z.union([z.int(), z.boolean()]).optional(),
  devices: z.string().optional(),
  split_mode: z.string().optional(),
  tensor_split: z.string().optional(),
})

const llamaRow = llamaSettings.extend({
  n_prompt: z.number().int().nonnegative(),
  n_gen: z.number().int().nonnegative(),
  samples_ns: z.array(z.int().positive()).max(10),
})

function initialDepth(options: ReturnType<typeof plan>) {
  return Math.max(0, options.context - Math.max(256, options.tokens))
}

function llamaPlan(input: Options) {
  const options = plan(input)
  if (options.context < 512) throw new Error('llama-bench requires at least 512 context tokens')
  return options
}

// b13705's llama_ftype_name uses spelled-out K variants and explicitly
// identifies inferences made from the tensor types of older GGUFs.
function quantization(type: string) {
  if (/\(guessed\)/i.test(type)) return null
  const label = type.trim().toUpperCase()
  const k = label.match(/(?:^|\s)(Q[2-5]_K) - (SMALL|MEDIUM|LARGE)$/)
  if (k) {
    if (k[1] === 'Q2_K' && k[2] === 'MEDIUM') return 'Q2_K'
    if (k[2] === 'LARGE' && k[1] !== 'Q3_K') return null
    return k[1] + '_' + k[2][0]
  }
  if (/(?:^|\s)MXFP4 MOE$/.test(label)) return 'MXFP4'
  return (
    label.match(
      /(?:^|\s)(F32|F16|BF16|F8_E4M3|NVFP4|MXFP4|(?:I|P?T)?Q\d[_A-Z0-9]*)(?: - [\d.]+ BPW(?: TERNARY)?)?$/,
    )?.[1] ?? null
  )
}

export function parseLlamaBench(
  raw: string,
  input: Options,
  hash: string,
  date: string,
  path?: string,
): Run {
  const options = llamaPlan(input)
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('Invalid GGUF digest')
  let result: unknown
  try {
    result = JSON.parse(raw)
  } catch {
    throw new Error('Invalid llama-bench output')
  }
  const parsed = z.array(llamaRow).length(2).safeParse(result)
  if (!parsed.success) throw new Error('Expected recent llama-bench JSON with sample times')
  const pp = parsed.data.find((x) => x.n_prompt === 256 && x.n_gen === 0)
  const tg = parsed.data.find((x) => x.n_prompt === 0 && x.n_gen === options.tokens)
  if (
    !pp ||
    !tg ||
    !Object.keys(llamaSettings.shape).every(
      (key) => pp[key as keyof typeof pp] === tg[key as keyof typeof tg],
    ) ||
    tg.n_depth !== initialDepth(options) ||
    (path !== undefined && relative(path, tg.model_filename) !== '') ||
    (options.threads !== undefined && tg.n_threads !== options.threads) ||
    (options.batch !== undefined && tg.n_batch !== options.batch) ||
    (options.gpuLayers !== undefined && tg.n_gpu_layers !== options.gpuLayers) ||
    pp.samples_ns.length !== options.repeats ||
    tg.samples_ns.length !== options.repeats
  )
    throw new Error('Unexpected llama-bench workload')
  const samples = tg.samples_ns.map((ns, i) => ({
    tps: (tg.n_gen * 1e9) / ns,
    promptTps: (pp.n_prompt * 1e9) / pp.samples_ns[i],
    tokens: tg.n_gen,
    promptTokens: pp.n_prompt,
    durationMs: ns / 1e6,
    ttftMs: null,
    loadMs: null,
  }))
  options.threads = tg.n_threads
  options.batch = tg.n_batch
  if (tg.n_gpu_layers >= 0) options.gpuLayers = tg.n_gpu_layers
  return {
    protocol: 'sf-llama-bench-v1',
    date,
    id: 'gguf:' + hash.slice(0, 12),
    digest: hash,
    quant: quantization(tg.model_type),
    engine: 'llama-bench',
    version: 'b' + tg.build_number + '-' + tg.build_commit,
    backend: tg.n_gpu_layers === 0 || tg.backends === 'CPU' ? 'CPU' : 'unknown',
    options,
    ...summarize(samples),
  }
}

function checkFile(before: BigIntStats, after: BigIntStats) {
  if (
    !after.isFile() ||
    before.dev !== after.dev ||
    before.ino !== after.ino ||
    before.size !== after.size ||
    before.mtimeNs !== after.mtimeNs ||
    before.ctimeNs !== after.ctimeNs
  )
    throw new Error('GGUF file changed during the benchmark')
}

async function hashGGUF(file: string, before: BigIntStats, signal: AbortSignal) {
  const handle = await open(file, 'r')
  try {
    checkFile(before, await handle.stat({ bigint: true }))
    const magic = Buffer.alloc(4)
    await handle.read(magic, 0, 4, 0)
    if (!magic.equals(Buffer.from('GGUF'))) throw new Error('Expected a GGUF file')
    const hash = createHash('sha256')
    for await (const chunk of handle.createReadStream({ start: 0, autoClose: false, signal }))
      hash.update(chunk)
    return hash.digest('hex')
  } finally {
    await handle.close()
  }
}

/** Local CLI only. No web API exposes paths or process arguments. */
export async function llamaBench(file: string, input: Options, signal: AbortSignal): Promise<Run> {
  const opts = llamaPlan(input)
  signal.throwIfAborted()
  if (!/\.gguf$/i.test(file) || /[\x00-\x1f,]/.test(file) || /^[\\/]{2}/.test(file))
    throw new Error('Expected a local .gguf file')
  const path = await realpath(file)
  if (
    !/\.gguf$/i.test(path) ||
    /[\x00-\x1f,]/.test(path) ||
    /^[\\/]{2}/.test(path) ||
    /-\d{5}-of-\d{5}\.gguf$/i.test(path)
  )
    throw new Error('Expected one regular, unsharded local .gguf file')
  const before = await stat(path, { bigint: true })
  if (!before.isFile()) throw new Error('Expected one regular, unsharded local .gguf file')
  const exe = await executable('llama-bench')
  if (!exe) throw new Error('Install llama-bench from llama.cpp and add it to PATH')
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(60 * 60 * 1000)])
  const hash = await hashGGUF(path, before, timeout)
  checkFile(before, await stat(path, { bigint: true }))
  timeout.throwIfAborted()
  const depth = initialDepth(opts)
  const args = [
    '-m',
    path,
    '-o',
    'json',
    '-r',
    String(opts.repeats),
    '-p',
    '256',
    '-n',
    String(opts.tokens),
    '-d',
    String(depth),
  ]
  if (opts.threads !== undefined) args.push('-t', String(opts.threads))
  if (opts.batch !== undefined) args.push('-b', String(opts.batch))
  if (opts.gpuLayers !== undefined) args.push('-ngl', String(opts.gpuLayers))
  const date = new Date().toISOString()
  const { stdout } = await promisify(execFile)(exe, args, {
    signal: timeout,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 2 ** 20,
    env: toolEnvironment(),
  }).catch(() => {
    timeout.throwIfAborted()
    throw new Error('llama-bench failed. Check the local GGUF, memory and llama.cpp version.')
  })
  checkFile(before, await stat(path, { bigint: true }))
  timeout.throwIfAborted()
  return parseLlamaBench(stdout, opts, hash, date, path)
}

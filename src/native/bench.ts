import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { open, realpath, stat } from 'node:fs/promises'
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
  await chat(
    id,
    [{ role: 'user', content: prompt(0) }],
    { ...options, tokens: 8 },
    timeout,
    () => {},
  )
  let backend: Backend = 'CPU'
  for (let i = 1; i <= options.repeats; i++) {
    timeout.throwIfAborted()
    report({ status: 'Run ' + i, completed: i - 1, total: options.repeats })
    const sample = await chat(
      id,
      [{ role: 'user', content: prompt(i) }],
      options,
      timeout,
      () => {},
      { gpu: !!hasSMI, revision: model.digest },
    )
    samples.push(sample)
    const device = await placement(model.digest, timeout).catch(() => null)
    timeout.throwIfAborted()
    if (device?.context && device.context !== options.context)
      throw new Error(
        'Ollama changed the requested context. Choose the effective context and retry.',
      )
    if (!device?.cpu) backend = 'unknown'
    report({ status: 'Run ' + i, completed: i, total: options.repeats })
  }
  return {
    protocol: 'sf-ollama-v1',
    date,
    id,
    quant: model.quant,
    digest: model.digest,
    engine: 'ollama',
    version: v,
    backend,
    options,
    ...summarize(samples),
  }
}

const llamaRow = z.object({
  build_commit: z.string().regex(/^(?:[0-9a-f]{6,64}|unknown)$/i),
  build_number: z.number().int().nonnegative(),
  backends: z.string(),
  n_gpu_layers: z.number().int(),
  n_prompt: z.number().int().nonnegative(),
  n_gen: z.number().int().nonnegative(),
  n_threads: z.number().int().positive().optional(),
  n_batch: z.number().int().positive().optional(),
  model_type: z.string().optional(),
  samples_ns: z.array(z.number().positive()).max(10),
})

export function parseLlamaBench(raw: string, input: Options, hash: string, date: string): Run {
  const options = plan(input)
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
  if (tg.n_threads) options.threads = tg.n_threads
  if (tg.n_batch) options.batch = tg.n_batch
  if (tg.n_gpu_layers >= 0) options.gpuLayers = tg.n_gpu_layers
  const quant =
    tg.model_type?.match(/(?:^|\s)(F32|F16|BF16|I?Q\d[_A-Z0-9]*)$/i)?.[1].toUpperCase() ?? null
  return {
    protocol: 'sf-llama-bench-v1',
    date,
    id: 'gguf:' + hash.slice(0, 12),
    digest: hash,
    quant,
    engine: 'llama-bench',
    version: 'b' + tg.build_number + '-' + tg.build_commit,
    backend: tg.n_gpu_layers === 0 || tg.backends === 'CPU' ? 'CPU' : 'unknown',
    options,
    ...summarize(samples),
  }
}

async function hashGGUF(file: string, signal: AbortSignal) {
  const handle = await open(file, 'r')
  try {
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
  const opts = plan(input)
  signal.throwIfAborted()
  if (!/\.gguf$/i.test(file) || /[\x00-\x1f,]/.test(file) || /^[\\/]{2}/.test(file))
    throw new Error('Expected a local .gguf file')
  const path = await realpath(file)
  if (
    !/\.gguf$/i.test(path) ||
    /[\x00-\x1f,]/.test(path) ||
    /^[\\/]{2}/.test(path) ||
    /-\d{5}-of-\d{5}\.gguf$/i.test(path) ||
    !(await stat(path)).isFile()
  )
    throw new Error('Expected one regular, unsharded local .gguf file')
  const exe = await executable('llama-bench')
  if (!exe) throw new Error('Install llama-bench from llama.cpp and add it to PATH')
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(60 * 60 * 1000)])
  const hash = await hashGGUF(path, timeout)
  const depth = Math.max(0, opts.context - Math.max(256, opts.tokens))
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
  timeout.throwIfAborted()
  return parseLlamaBench(stdout, opts, hash, date)
}

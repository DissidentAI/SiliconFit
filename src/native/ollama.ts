import http, { type IncomingMessage } from 'node:http'
import { z } from 'zod'
import { observe } from './monitor.ts'
import { optionsSchema } from '../profile.ts'
import type { Installed, Message, Options, Progress, Sample } from '../contracts.ts'

type Report = (event: Progress) => void
type JSONRecord = Record<string, unknown>

const num = z.int().nonnegative()
const positiveInt = z.number().int().positive()
const digest = z.string().regex(/^[0-9a-f]{64}$/)
const validId = z
  .string()
  .max(200)
  .regex(/^(?:[a-zA-Z0-9][\w-]*\/)?[a-zA-Z0-9][\w.-]*(?::[a-zA-Z0-9][\w.-]*)?$/)
  .refine((id) => !id.includes('..') && !/(?:^|[-:./_])cloud(?:$|[-:./_])/i.test(id))
export function checkedOptions(input: Options): Options {
  const parsed = optionsSchema.safeParse(input)
  if (!parsed.success) throw new Error('Invalid inference options')
  return parsed.data
}

const messageSchema = z
  .array(
    z
      .object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1).max(65536),
      })
      .strict(),
  )
  .min(1)
  .max(64)
  .refine((xs) => xs.reduce((n, x) => n + x.content.length, 0) <= 131072)

function isRemote(x: JSONRecord) {
  return !!(x.remote_host || x.remote_model)
}

function record(x: unknown): x is JSONRecord {
  return !!x && typeof x === 'object' && !Array.isArray(x)
}

function checkId(id: string) {
  if (!validId.safeParse(id).success) throw new Error('Expected a local Ollama model name')
}

// Connect directly to the numeric loopback address. Never use a user-supplied
// hostname, follow redirects, send credentials, or log server response bodies.
async function connect(path: string, payload: JSONRecord | undefined, signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<IncomingMessage>((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        family: 4,
        port: 11434,
        agent: false,
        path: '/api/' + path,
        method: payload ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' },
        signal,
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.destroy()
          reject(new Error('Ollama rejected ' + path + ' (HTTP ' + res.statusCode + ')'))
        } else resolve(res)
      },
    )
    req.on('error', () =>
      reject(signal.aborted ? signal.reason : new Error('Ollama unavailable at 127.0.0.1:11434')),
    )
    req.end(payload && JSON.stringify(payload))
  })
}

function parse(line: string) {
  let x: unknown
  try {
    x = JSON.parse(line)
  } catch {
    throw new Error('Invalid Ollama JSON response')
  }
  if (!record(x) || x.error || isRemote(x)) throw new Error('Ollama request failed or routed remotely')
  return x
}

async function* chunks(res: IncomingMessage, signal: AbortSignal) {
  res.setEncoding('utf8')
  try {
    for await (const chunk of res) {
      signal.throwIfAborted()
      yield String(chunk)
    }
  } catch {
    signal.throwIfAborted()
    throw new Error('Interrupted Ollama connection')
  }
  signal.throwIfAborted()
}

// Endpoint names are internal constants; never pass arbitrary request paths.
async function metadata(
  path: 'tags' | 'version' | 'ps' | 'show',
  signal: AbortSignal,
  payload?: JSONRecord,
) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(5000)])
  const res = await connect(path, payload, timeout)
  let body = ''
  for await (const chunk of chunks(res, timeout)) {
    body += chunk
    if (body.length > 8 * 1024 * 1024) throw new Error('Ollama metadata too large')
  }
  return parse(body)
}

async function* streamJSON(path: 'pull' | 'chat', payload: JSONRecord, signal: AbortSignal) {
  const res = await connect(path, payload, signal)
  let line = '',
    total = 0
  for await (const chunk of chunks(res, signal)) {
    total += chunk.length
    if (total > 64 * 1024 * 1024) throw new Error('Ollama stream too large')
    line += chunk
    if (line.length > 1024 * 1024) throw new Error('Ollama event too large')
    const lines = line.split('\n')
    line = lines.pop()!
    for (const item of lines) {
      signal.throwIfAborted()
      if (item.trim()) yield parse(item)
    }
  }
  signal.throwIfAborted()
  if (line.trim()) yield parse(line)
}

export async function inventory(signal: AbortSignal = AbortSignal.timeout(4000)): Promise<Installed[]> {
  const raw = await metadata('tags', signal)
  if (!Array.isArray(raw.models)) throw new Error('Malformed Ollama model list')
  return raw.models.flatMap((item) => {
    if (!record(item) || isRemote(item)) return []
    const id = validId.safeParse(item.name ?? item.model)
    const hash = digest.safeParse(item.digest)
    if (
      !id.success ||
      !hash.success ||
      typeof item.size !== 'number' ||
      !Number.isSafeInteger(item.size) ||
      item.size <= 0
    )
      return []
    const q = record(item.details) ? item.details.quantization_level : null
    return [
      {
        id: id.data,
        digest: hash.data,
        quant: typeof q === 'string' && /^[\w.-]{1,32}$/.test(q) ? q : null,
        sizeGB: item.size / 1e9,
      },
    ]
  })
}

export async function localModel(id: string, signal: AbortSignal) {
  checkId(id)
  const [item, duplicate] = (await inventory(signal)).filter((m) => m.id === id)
  if (duplicate) throw new Error('Ambiguous local Ollama tag')
  if (!item) throw new Error('Install this model locally first')
  // Refuse remote aliases even when their name does not contain "cloud".
  const info = await metadata('show', signal, { model: id })
  if (!record(info.model_info) || !Object.keys(info.model_info).length) {
    throw new Error('Local model metadata unavailable')
  }
  return item
}

export async function version(signal: AbortSignal) {
  const v = (await metadata('version', signal)).version
  return typeof v === 'string' && /^[\w.+-]{1,80}$/.test(v) ? v : 'unknown'
}

export async function placement(hash: string, signal: AbortSignal) {
  const models = (await metadata('ps', signal)).models
  if (!Array.isArray(models)) return null
  const [row, duplicate] = models.filter((x) => record(x) && x.digest === hash)
  // A positive size_vram indicates offloading but does not distinguish APIs.
  if (!record(row) || duplicate) return null
  const size = positiveInt.safeParse(row.size)
  const vram = num.safeParse(row.size_vram)
  return {
    cpu: size.success && vram.success ? vram.data === 0 : null,
    context:
      typeof row.context_length === 'number' && row.context_length > 0 ? row.context_length : null,
  }
}

/** The caller must check the bundled catalog and obtain explicit consent. */
export async function pull(id: string, signal: AbortSignal, report: Report, expectedDigest?: string) {
  checkId(id)
  if (id.includes('/') || !id.includes(':')) throw new Error('Expected a library model tag')
  if (expectedDigest !== undefined && !digest.safeParse(expectedDigest).success)
    throw new Error('Invalid expected digest')
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(4 * 60 * 60 * 1000)])
  let done = false
  for await (const event of streamJSON('pull', { model: id, stream: true }, timeout)) {
    if (done || typeof event.status !== 'string') throw new Error('Malformed pull stream')
    const status = event.status
    const { total, completed } = event
    if (status === 'success') {
      done = true
      continue
    }
    const progress: Progress = { status: /^[\w :.-]{1,96}$/.test(status) ? status : 'Downloading' }
    if (
      typeof total === 'number' &&
      Number.isSafeInteger(total) &&
      total > 0 &&
      typeof completed === 'number' &&
      Number.isSafeInteger(completed) &&
      completed >= 0 &&
      completed <= total
    ) {
      progress.total = total
      progress.completed = completed
    }
    report(progress)
  }
  if (!done) throw new Error('Pull interrupted. Retry to resume available layers.')
  const installed = await localModel(id, timeout)
  if (expectedDigest && installed.digest !== expectedDigest)
    throw new Error('Installed manifest differs from catalogue. Verify the new revision before use.')
  report({ status: 'success' })
}

const finalStats = z.object({
  eval_count: positiveInt,
  eval_duration: positiveInt,
  prompt_eval_count: num.optional(),
  prompt_eval_cached_count: num.optional(),
  prompt_eval_duration: num.optional(),
  load_duration: num.optional(),
})
export function sampleFromOllama(raw: unknown, ttftMs: number | null, durationMs: number): Sample {
  const parsed = finalStats.safeParse(raw)
  if (!parsed.success) throw new Error('No valid Ollama generation counters')
  const v = parsed.data
  if (
    !Number.isFinite(durationMs) ||
    durationMs <= 0 ||
    (ttftMs !== null && (!Number.isFinite(ttftMs) || ttftMs < 0 || ttftMs > durationMs)) ||
    Math.max(v.eval_duration, v.load_duration ?? 0, v.prompt_eval_duration ?? 0) / 1e6 >
      durationMs * 1.01 + 2
  )
    throw new Error('Inconsistent Ollama timing counters')
  const uncached = (v.prompt_eval_count ?? 0) - (v.prompt_eval_cached_count ?? 0)
  if (uncached < 0) throw new Error('Inconsistent Ollama prompt counters')
  return {
    tps: (v.eval_count * 1e9) / v.eval_duration,
    tokens: v.eval_count,
    promptTokens: uncached,
    // Older servers can omit cache accounting. Never treat their prompt
    // counters as proof of actual KV occupancy.
    promptTotalTokens: v.prompt_eval_cached_count === undefined ? null : (v.prompt_eval_count ?? null),
    promptTps: v.prompt_eval_duration && uncached ? (uncached * 1e9) / v.prompt_eval_duration : null,
    ttftMs,
    durationMs,
    loadMs: v.load_duration === undefined ? null : v.load_duration / 1e6,
  }
}

export async function chat(
  id: string,
  messages: Message[],
  options: Options,
  signal: AbortSignal,
  report: Report,
  monitor?: { gpu: boolean; revision: string; warmup?: boolean },
): Promise<Sample> {
  const opts = checkedOptions(options)
  const valid = messageSchema.safeParse(messages)
  if (!valid.success) throw new Error('Invalid messages or conversation too long')
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(30 * 60 * 1000)])
  const installed = await localModel(id, timeout)
  if (monitor && installed.digest !== monitor.revision)
    throw new Error('Model revision changed during the benchmark')
  const payload = {
    model: id,
    stream: true,
    messages: valid.data,
    keep_alive: '5m',
    options: {
      temperature: 0,
      seed: 42,
      num_ctx: opts.context,
      num_thread: opts.threads,
      num_batch: opts.batch,
      num_gpu: opts.gpuLayers,
      num_predict: opts.tokens ?? 256,
    },
  }
  const finish = monitor && !monitor.warmup ? observe(timeout, monitor.gpu) : undefined
  let metrics: Partial<Sample> | undefined
  const start = performance.now()
  let first: number | null = null,
    final: JSONRecord | undefined,
    elapsed = 0
  try {
    for await (const event of streamJSON('chat', payload, timeout)) {
      if (final) throw new Error('Unexpected events after completion')
      if (event.model !== undefined && event.model !== id)
        throw new Error('Unexpected model in Ollama response')
      const message = event.message
      if (record(message)) {
        const visible = typeof message.content === 'string' && message.content.length > 0
        const thinking = typeof message.thinking === 'string' && message.thinking.length > 0
        if (first === null && (visible || thinking)) first = performance.now() - start
        if (typeof message.content === 'string' && message.content) report({ text: message.content })
      }
      if (event.done === true) final = event
    }
  } finally {
    elapsed = performance.now() - start
    metrics = finish?.()
  }
  if (!final) throw new Error('Ollama stream interrupted')
  const sample = sampleFromOllama(final, first, elapsed)
  if (
    monitor &&
    (sample.tokens > payload.options.num_predict ||
      (sample.promptTotalTokens ?? sample.promptTokens) > opts.context)
  )
    throw new Error('Ollama exceeded the requested benchmark workload')
  return { ...sample, ...metrics }
}

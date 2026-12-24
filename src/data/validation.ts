import { z } from 'zod'
import type { Hardware, Run } from '../contracts.ts'
import { publicHardware, validCpu, validGpu, versionFormat } from './hardware.ts'

const integer = (lo: number, hi: number) => z.number().int().min(lo).max(hi)
const positive = (max: number) => z.number().positive().max(max)
const rate = positive(50_000)
const count = integer(1, 512)
const duration = positive(3_600_000)
const vector = <T extends z.ZodType>(type: T) => z.array(type).min(1).max(10)

// This is the portable structural schema. Public catalogue pins, canonical
// labels and cross-field invariants are additionally checked in validate().
export const pinSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9.-]{0,79}:[a-z0-9][a-zA-Z0-9._-]{0,79}$/),
  digest: z.string().regex(/^[0-9a-f]{64}$/),
  quant: z.string().regex(/^[A-Z0-9_]{1,24}$/),
})
export type Pin = z.infer<typeof pinSchema>

export const entrySchema = z.strictObject({
  schema: z.literal(1),
  protocol: z.literal('sf-ollama-v1'),
  date: z.iso.date(),
  model: pinSchema.shape.id,
  revision: pinSchema.shape.digest,
  quant: pinSchema.shape.quant,
  engine: z.literal('ollama'),
  version: z.string().regex(/^\d{1,2}\.\d{1,3}\.\d{1,3}$/),
  backend: z.enum(['CPU', 'unknown']),
  os: z.enum(['Linux', 'Windows', 'macOS']),
  arch: z.enum(['arm64', 'x64']),
  cpu: z.string().max(48).refine(validCpu),
  cores: integer(1, 4096).nullable(),
  ramGB: integer(1, 65536).nullable(),
  gpu: z.string().max(48).refine(validGpu).nullable(),
  gpuCount: integer(0, 64),
  memory: z.enum(['none', 'dedicated', 'unified', 'shared', 'unknown', 'mixed']),
  unified: z.boolean(),
  vramGB: integer(1, 16384).nullable(),
  driver: z.string().regex(versionFormat).nullable(),
  context: integer(512, 131072),
  mode: z.enum(['quick', 'standard', 'deep', 'custom']),
  threads: integer(1, 256).nullable(),
  batch: integer(1, 2048).nullable(),
  gpuLayers: integer(0, 999).nullable(),
  tokens: count,
  repeats: integer(1, 10),
  samples: vector(rate),
  generated: vector(count),
  promptTokens: vector(integer(0, 131072)),
  wallMs: vector(duration),
  gpuWatts: vector(positive(100_000).nullable()),
  tps: rate,
  spread: z.number().min(0).max(50_000),
  promptTps: positive(1_000_000).nullable(),
  ttftMs: z.number().min(0).max(3_600_000).nullable(),
  energyJ: positive(360_000_000).nullable(),
})
export type Entry = z.infer<typeof entrySchema>

const round = (x: number) => Number(x.toPrecision(4))
function median(values: number[]) {
  const v = [...values].sort((a, b) => a - b)
  const n = Math.floor(v.length / 2)
  return v.length % 2 === 1 ? v[n] : (v[n - 1] + v[n]) / 2
}
function completeMedian(values: (number | null)[]) {
  if (values.some((v) => v === null)) return null
  return round(median(values.filter((v) => v !== null)))
}

function summaries(e: Pick<Entry, 'samples' | 'wallMs' | 'gpuWatts' | 'generated'>) {
  const middle = median(e.samples)
  const joules = e.gpuWatts.map((w, i) => (w === null ? null : (w * e.wallMs[i]) / (1000 * e.generated[i])))
  return {
    tps: round(middle),
    spread: round(median(e.samples.map((t) => Math.abs(t - middle)))),
    energyJ: completeMedian(joules),
  }
}

// A mixed or unrecognized adapter set does not provide a reliable scope
// for an NVIDIA-only sensor. CPU-only hardware can have idle GPUs too.
function boardScope(backend: string, gpu: string | null) {
  return backend !== 'CPU' && Boolean(gpu?.startsWith('NVIDIA '))
}

const plans = { quick: [32, 1], standard: [128, 3], deep: [256, 5] }
function requireValid(ok: boolean, reason: string) {
  if (!ok) throw new Error('Open Data v1 — ' + reason)
}

export function validate(value: unknown, pins: readonly Pin[]): Entry {
  const parsed = entrySchema.safeParse(value)
  // Errors deliberately omit untrusted values, extra keys, and model names.
  if (!parsed.success) throw new Error('Open Data v1 — invalid record or unsupported metadata')
  const e = parsed.data
  requireValid(
    pins.some((p) => e.model === p.id && e.revision === p.digest && e.quant === p.quant),
    'model, quantization and digest must match a reviewed public release',
  )
  requireValid(e.date <= new Date().toISOString().slice(0, 10), 'future date')
  if (e.mode !== 'custom') {
    const [tokens, repeats] = plans[e.mode]
    requireValid(e.tokens === tokens && e.repeats === repeats, 'incorrect benchmark parameters')
  }
  requireValid(
    [e.samples, e.generated, e.promptTokens, e.wallMs, e.gpuWatts].every((v) => v.length === e.repeats),
    'incomplete run',
  )
  requireValid(
    [...e.samples, ...e.wallMs, ...e.gpuWatts, e.promptTps, e.ttftMs].every(
      (v) => v === null || round(v) === v,
    ),
    'noncanonical sample precision',
  )
  requireValid(
    (e.gpuCount === 0) === (e.gpu === null) &&
      (e.gpuCount === 0) === (e.memory === 'none') &&
      e.unified === (e.memory === 'unified') &&
      (e.memory === 'dedicated' || e.vramGB === null) &&
      (e.gpuCount > 1 || (e.memory !== 'mixed' && e.gpu !== 'Mixed')) &&
      (boardScope(e.backend, e.gpu) || e.gpuWatts.every((w) => w === null)) &&
      (e.gpuCount > 0 || (e.driver === null && e.gpuWatts.every((w) => w === null))),
    'inconsistent graphics memory or telemetry',
  )
  for (const [i, speed] of e.samples.entries()) {
    requireValid(e.generated[i] <= e.tokens && e.promptTokens[i] <= e.context, 'incorrect token count')
    // Server decode must fit inside the client wall clock. Tolerate rounding
    // and timer jitter. Do not infer time from partial token counts.
    requireValid(
      (1000 * e.generated[i]) / speed <= 1.01 * e.wallMs[i] + 2,
      'decode duration exceeds wall time',
    )
  }
  requireValid(
    e.ttftMs === null || e.ttftMs <= median(e.wallMs) * 1.01 + 2,
    'first token time exceeds wall time',
  )
  requireValid(
    e.promptTps === null || e.promptTokens.every((n) => n > 0),
    'prompt rate requires uncached tokens',
  )
  const stats = summaries(e)
  requireValid(
    e.tps === stats.tps && e.spread === stats.spread && e.energyJ === stats.energyJ,
    'inconsistent median, dispersion or energy',
  )
  requireValid(
    e.tps <= 3000 && e.spread <= 0.5 * e.tps && e.samples.every((n) => n >= e.tps / 5 && n <= e.tps * 5),
    'outlier held for manual investigation',
  )
  return e
}

// Construct a fresh allowlisted object. Never spread raw hardware or run data.
export function prepare(h: Hardware, run: Run, pins: readonly Pin[]) {
  const o = run.options
  const rows = run.samples
  if (!rows.length || rows.length > 10) throw new Error('Open Data v1 — invalid sample count')
  const publicDevice = publicHardware(h)
  const measured = boardScope(run.backend, publicDevice.gpu)
  const readings = {
    samples: rows.map((s) => round(s.tps)),
    generated: rows.map((s) => s.tokens),
    promptTokens: rows.map((s) => s.promptTokens),
    wallMs: rows.map((s) => round(s.durationMs)),
    gpuWatts: rows.map((s) => (!measured || s.gpuWatts == null ? null : round(s.gpuWatts))),
  }
  return validate(
    {
      schema: 1,
      protocol: run.protocol,
      date: run.date.slice(0, 10),
      model: run.id,
      revision: run.digest,
      quant: run.quant,
      engine: run.engine,
      version: run.version,
      backend: run.backend,
      ...publicDevice,
      context: o.context,
      mode: o.mode,
      threads: o.threads ?? null,
      batch: o.batch ?? null,
      gpuLayers: o.gpuLayers ?? null,
      tokens: o.tokens,
      repeats: o.repeats,
      ...readings,
      ...summaries(readings),
      promptTps: completeMedian(rows.map((s) => s.promptTps)),
      ttftMs: completeMedian(rows.map((s) => s.ttftMs)),
    },
    pins,
  )
}

// Only hardware and the active backend can vary within a comparison group.
// Even equal ceilings can hide different workloads due to caching or EOS.
export function groupKey(e: Entry) {
  return JSON.stringify([
    e.schema,
    e.protocol,
    e.model,
    e.revision,
    e.quant,
    e.engine,
    e.version,
    e.context,
    e.mode,
    e.threads,
    e.batch,
    e.gpuLayers,
    e.tokens,
    e.repeats,
    e.generated,
    e.promptTokens,
  ])
}

export function validateDataset(rows: unknown, pins: readonly Pin[]) {
  if (!Array.isArray(rows)) throw new Error('Open Data v1 — expected a JSON array')
  const seen = new Set<string>()
  return rows.map((row, index) => {
    const e = validate(row, pins)
    const key = JSON.stringify([
      groupKey(e),
      e.backend,
      e.os,
      e.arch,
      e.cpu,
      e.cores,
      e.ramGB,
      e.gpu,
      e.gpuCount,
      e.memory,
      e.vramGB,
      e.driver,
      e.samples,
      e.wallMs,
    ])
    requireValid(!seen.has(key), 'duplicate submission at row ' + (index + 1))
    seen.add(key)
    return e
  })
}

import { z } from 'zod'
import snapshot from './records.json' with { type: 'json' }

// This is a closed, reviewed snapshot of published studies, outside Open Data.
// No scan, private history or free-text contribution can be passed into the UI.
const count = z.int().positive()
const amount = z.int().nonnegative().nullable()
const rate = z.number().positive()
export const recordSchema = z
  .strictObject({
    series: z.enum([
      'metal',
      'cpu',
      'depth',
      'alpha',
      'native',
      'package',
      'single',
      'paired',
      'consumer',
    ]),
    tag: z
      .string()
      .regex(/^v\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)\.\d+)?$/)
      .optional(),
    logicalCPUs: count.max(4096).nullable().optional(),
    protocol: z.enum([
      'sf-metal-smoke-v1',
      'sf-ollama-v1',
      'sf-llama-bench-v1',
      'kh-llama-bench',
      'kh-ollama',
    ]),
    date: z.iso.date(),
    model: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9. -]{1,48}$/),
    quant: z
      .string()
      .regex(/^[A-Z0-9_-]{1,24}$/)
      .nullable(),
    revision: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .optional(),
    engine: z.enum(['ollama', 'llama-bench', 'llama.cpp']),
    version: z.string().regex(/^(?:b\d{5}(?:-[a-f\d]{9,40})?|\d{1,2}\.\d{1,3}\.\d{1,3})$/),
    backend: z.enum(['CPU', 'CUDA', 'Vulkan', 'Metal']),
    os: z.enum(['Linux', 'Windows', 'macOS']),
    arch: z.enum(['x64', 'arm64']).optional(),
    cpu: z
      .enum([
        'Apple M',
        'AMD EPYC',
        'AMD Ryzen',
        'Intel Xeon',
        'Intel Core',
        'Arm Neoverse',
        'Ampere Altra',
        'Intel Core Ultra 9 285H',
        'Intel Core i7-13620H',
        'QEMU',
      ])
      .nullable(),
    gpu: z.enum(['Intel Arc 140T', 'RTX 4050 Laptop', 'RTX 5090']).nullable(),
    ram: count.nullable(),
    vram: count.nullable(),
    unit: z.enum(['GB', 'GiB']),
    context: count.nullable(),
    depth: amount,
    threads: count.nullable(),
    batch: count.nullable().optional(),
    gpuLayers: amount,
    cpuExperts: amount.optional(),
    cache: z.enum(['f16', 'q4_0', 'q8_0']).nullable(),
    flash: z.enum(['auto', 'on']).nullable().optional(),
    split: z.enum(['100% GPU', '25%/75% CPU/GPU', '67%/33% CPU/GPU']).nullable().optional(),
    prompt: count,
    generated: count,
    repeats: count,
    tps: rate,
    promptTps: rate.nullable(),
    spread: z.number().nonnegative().nullable(),
  })
  .refine((r) => {
    if (r.series === 'metal' || r.backend === 'Metal') {
      return (
        r.series === 'metal' &&
        r.backend === 'Metal' &&
        r.engine === 'llama-bench' &&
        r.protocol === 'sf-metal-smoke-v1' &&
        r.os === 'macOS' &&
        r.arch === 'arm64' &&
        r.cpu === null &&
        r.gpu === null &&
        r.vram === null &&
        r.unit === 'GiB' &&
        r.ram === 7 &&
        r.model === 'Stories260K' &&
        r.repeats === 5 &&
        r.generated === 32 &&
        r.prompt === 256 &&
        r.promptTps !== null &&
        r.depth === 256 &&
        r.threads === 1 &&
        r.batch === 64 &&
        r.gpuLayers === 99 &&
        !!r.revision &&
        !r.tag &&
        r.spread !== null
      )
    }
    const external = r.series === 'consumer'
    const ollama = r.engine === 'ollama'
    return (
      (external
        ? ollama
          ? 'kh-ollama'
          : 'kh-llama-bench'
        : ollama
          ? 'sf-ollama-v1'
          : 'sf-llama-bench-v1') === r.protocol &&
      (r.promptTps === null) === (r.series === 'single') &&
      external === !r.revision &&
      (r.series === 'package') === !!r.tag &&
      external === (r.unit === 'GB') &&
      (!r.vram || r.gpu?.startsWith('RTX ')) &&
      (r.repeats > 1 || r.spread === null) &&
      (r.context === null || r.depth === null || r.depth + r.generated <= r.context)
    )
  })

export type Measurement = z.infer<typeof recordSchema>
// Only comparable on a SiliconFit median and its unscaled MAD.
// A small MAD alone cannot establish stability or eligibility for calibration.
export function highDispersion(row: Measurement) {
  return row.series !== 'consumer' && row.spread !== null && row.spread / row.tps > 0.15
}
export type Archive = 'siliconfit' | 'external'

export const { external, sources } = snapshot
export function archive(group: Archive) {
  return recordSchema
    .array()
    .parse(snapshot.rows.filter((row) => (row.series === 'consumer') === (group === 'external')))
}

export function recordExport(group: Archive, rows: Measurement[]) {
  if (rows.some((row) => (row.series === 'consumer') !== (group === 'external')))
    throw Error('Select a single source')
  return {
    schema: snapshot.schema,
    ...(group === 'external' ? { external } : { statistic: snapshot.statistic, sources }),
    rows: recordSchema.array().parse(rows),
  }
}

export type Facet =
  | 'model'
  | 'backend'
  | 'os'
  | 'quant'
  | 'gpu'
  | 'cpu'
  | 'ram'
  | 'vram'
  | 'depth'
  | 'context'
  | 'protocol'
  | 'arch'
  | 'tag'
  | 'logicalCPUs'
  | 'generated'
  | 'threads'
export type Filters = Partial<Record<Facet, string>>
export function selectRecords(rows: Measurement[], search: string, filters: Filters) {
  const terms = search.toLowerCase().trim().split(/\s+/)
  const keys = Object.keys(filters) as Facet[]
  return rows.filter((r) => {
    if (!keys.every((k) => !filters[k] || String(r[k]) === filters[k])) return false
    const text = [
      r.model,
      r.quant,
      r.os,
      r.arch,
      r.cpu,
      r.gpu,
      r.backend,
      r.protocol,
      r.tag,
      r.series,
      r.engine,
      r.version,
    ]
      .join(' ')
      .toLowerCase()
    return terms.every((word) => text.includes(word))
  })
}

export const studySize = snapshot.rows.filter((r) => r.series === 'consumer').length
export const qaSize = snapshot.rows.length - studySize

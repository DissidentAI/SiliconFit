import { z } from 'zod'
import type { Hardware } from './contracts.ts'
const text = z
  .string()
  .min(1)
  .max(240)
  .regex(/^[^\p{Cc}]+$/u)
const unit = z.number().min(0).max(1e7).nullable()
const positive = z.number().positive().max(1e7).nullable()
export const backend = z.enum([
  'CPU',
  'CUDA',
  'ROCm',
  'Metal',
  'Vulkan',
  'SYCL',
  'OpenVINO',
  'DirectML',
  'unknown',
])
export const profile = z
  .strictObject({
    os: text,
    device: text.optional(),
    appLimitGB: positive.optional(),
    arch: text,
    cpu: text,
    cores: z.int().min(1).max(65536).nullable(),
    ramGB: positive,
    freeRamGB: unit,
    diskGB: unit,
    bandwidthGBs: positive,
    watts: positive,
    tflops: positive.optional(),
    threads: unit.optional(),
    instructions: z.array(text).max(2048).optional(),
    engines: z.array(text).max(50).optional(),
    backend,
    backends: z.array(backend).max(10).optional(),
    clockMHz: unit.optional(),
    temperatureC: unit.optional(),
    gpus: z
      .array(
        z.strictObject({
          name: text,
          vramGB: unit,
          freeGB: unit,
          memory: z.enum(['unified', 'shared', 'dedicated', 'unknown']),
          bandwidthGBs: positive,
          driver: text.nullable().optional(),
          tflops: positive.optional(),
          temperatureC: unit.optional(),
          watts: unit.optional(),
          clockMHz: unit.optional(),
          utilizationPct: unit.optional(),
        }),
      )
      .max(32),
  })
  .refine(
    (h) =>
      (h.freeRamGB === null || h.ramGB === null || h.freeRamGB <= h.ramGB) &&
      h.gpus.every((g) => g.freeGB === null || g.vramGB === null || g.freeGB <= g.vramGB),
    'Free memory exceeds total',
  )
export const contextSchema = z.int().min(512).max(131072)
export const optionsSchema = z
  .strictObject({
    mode: z.enum(['quick', 'standard', 'deep', 'custom']),
    context: z.int().min(128).max(131072),
    threads: z.int().min(1).max(256).optional(),
    batch: z.int().min(1).max(2048).optional(),
    gpuLayers: z.int().min(0).max(999).optional(),
    tokens: z.int().min(1).max(512).optional(),
    repeats: z.int().min(1).max(10).optional(),
  })
  .refine(
    (o) => o.context >= 512 || (o.mode === 'custom' && (o.tokens ?? 128) <= 32),
    'Short Ollama contexts require custom mode and an explicit cap of 32 tokens or less',
  )
// Explicit editable scenarios, not readings or vendor specifications.
export const example: Hardware = {
  os: 'Windows',
  arch: 'x64',
  cpu: 'Ryzen 7 7700',
  cores: 8,
  ramGB: 32,
  freeRamGB: null,
  diskGB: null,
  backend: 'CUDA',
  bandwidthGBs: 60,
  watts: null,
  tflops: null,
  gpus: [
    {
      name: 'GeForce RTX 4070',
      vramGB: 12,
      freeGB: null,
      memory: 'dedicated',
      bandwidthGBs: 500,
      tflops: 29,
    },
  ],
}
export const presets: Record<string, Hardware> = {
  'RTX 4070': example,
  'CPU only': { ...example, os: 'Linux', backend: 'CPU', gpus: [], ramGB: 16 },
  'Apple M2': {
    ...example,
    cpu: 'Apple M2',
    os: 'macOS',
    arch: 'arm64',
    ramGB: 16,
    backend: 'Metal',
    bandwidthGBs: 100,
    gpus: [{ name: 'Apple M2', vramGB: null, freeGB: null, memory: 'unified', bandwidthGBs: 100 }],
  },
  '2 × RTX 4090': {
    ...example,
    os: 'Linux',
    ramGB: 64,
    gpus: Array.from({ length: 2 }, () => ({
      ...example.gpus[0],
      name: 'GeForce RTX 4090',
      vramGB: 24,
      bandwidthGBs: 1000,
      tflops: 80,
    })),
  },
}

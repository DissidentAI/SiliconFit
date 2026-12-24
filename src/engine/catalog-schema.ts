import { z } from 'zod'
const digest = z.string().regex(/^[0-9a-f]{64}$/)
const id = z
  .string()
  .regex(/^[a-z0-9.-]+:[a-zA-Z0-9_.-]+$/)
  .refine((id) => !id.includes('cloud') && !id.includes('..'))
const source = z.string().regex(/^https:\/\/huggingface\.co\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/)
const positive = z.number().positive()
export const catalogSchema = z
  .array(
    z
      .strictObject({
        id,
        name: z.string().min(1),
        family: z.string().min(1),
        architecture: z.string().regex(/^[\w-]+$/),
        publisher: z.string().min(1),
        source,
        configSource: source,
        revision: z.string().regex(/^[0-9a-f]{40}$/),
        configRevision: z.string().regex(/^[0-9a-f]{40}$/),
        updated: z.iso.datetime(),
        created: z.iso.datetime(),
        license: z.string().regex(/^[a-z0-9.-]+$/),
        languages: z.array(z.string().regex(/^[\w-]{1,30}$/)),
        tools: z.boolean().nullable(),
        vision: z.boolean(),
        goals: z.array(z.string()).nonempty(),
        quality: z.array(
          z.strictObject({
            protocol: z.string(),
            metric: z.string(),
            value: z.number().min(0).max(100),
          }),
        ),
        context: z
          .int()
          .min(512)
          .max(2 ** 23),
        layers: z.int().min(1).max(512),
        kvHeads: z.int().min(1).max(256),
        headDim: z.int().min(1).max(1024),
        windowed: z.boolean(),
        paramsB: positive.max(1000),
        activeB: positive,
        quant: z.enum(['Q2_K', 'Q3_K_M', 'Q4_K_M', 'Q5_K_M', 'Q6_K', 'Q8_0', 'F16', 'BF16', 'MXFP4']),
        sizeGB: positive.max(1024),
        weightBytes: z.int().positive(),
        digest,
        weightsDigest: digest,
      })
      .refine(
        (m) =>
          m.activeB <= m.paramsB &&
          m.weightBytes <= Math.ceil(m.sizeGB * 1e9) &&
          m.sizeGB / m.paramsB >= 0.15 &&
          m.sizeGB / m.paramsB <= 3,
      ),
  )
  .min(1)
  .refine((ms) => new Set(ms.map((m) => m.id)).size === ms.length, 'Duplicate Ollama tag')

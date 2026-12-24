import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Hardware, Run, Progress } from './contracts.ts'
import { models, makeCalibration, type Calibration } from './engine/index.ts'
import { scan, diskSpace } from './native/scan.ts'
import { pull, chat, inventory } from './native/ollama.ts'
import { benchmark } from './native/bench.ts'
import { optionsSchema } from './profile.ts'

const dir = join(homedir(), '.siliconfit')
const file = join(dir, 'measurements-v1.json')
export type RecordPair = { hardware: Hardware; run: Run }
export async function history(): Promise<RecordPair[]> {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'))
    if (!Array.isArray(data)) throw Error('Invalid measurement store')
    return data
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw e
  }
}
export async function save(pair: RecordPair) {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const tmp = join(dir, randomUUID() + '.tmp')
  await writeFile(tmp, JSON.stringify([pair, ...(await history())].slice(0, 100)), {
    mode: 0o600,
    flag: 'wx',
  })
  await rename(tmp, file)
}
export function calibrations(records: RecordPair[]): Calibration[] {
  return records.flatMap(({ run, hardware: h }) => {
    const m = models.find((m) => m.id === run.id && m.digest === run.digest.replace(/^sha256:/, ''))
    if (
      !m ||
      run.backend === 'unknown' ||
      run.backend !== h.backend ||
      run.engine !== 'ollama' ||
      run.options.gpuLayers !== undefined
    )
      return []
    const c = makeCalibration(m, h, run.options.context, run.median)
    return c ? [c] : []
  })
}
export function catalogModel(id: string) {
  const model = models.find((m) => m.id === id)
  if (!model) throw Error('Unknown catalogue tag. Run siliconfit models --catalog.')
  return model
}
export function checkSpace(sizeGB: number, availableGiB: number | null) {
  if (availableGiB !== null && availableGiB * 2 ** 30 < sizeGB * 1e9)
    throw Error('Insufficient space on the model volume.')
}
const id = z
  .string()
  .min(1)
  .max(180)
  .regex(/^[a-zA-Z0-9][\w./:-]*$/)
  .refine((v) => !v.includes('..'))
const confirmed = z.literal(true)
export const request = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('scan') }),
  z.strictObject({ action: z.literal('inventory') }),
  z.strictObject({ action: z.literal('history') }),
  z.strictObject({ action: z.literal('pull'), id, confirmed }),
  z.strictObject({ action: z.literal('benchmark'), id, options: optionsSchema, confirmed }),
  z.strictObject({
    action: z.literal('chat'),
    id,
    options: optionsSchema,
    messages: z
      .array(
        z.strictObject({ role: z.enum(['assistant', 'user']), content: z.string().min(1).max(16384) }),
      )
      .min(1)
      .max(32),
  }),
])
export async function execute(raw: unknown, signal: AbortSignal, stream: (e: Progress) => void) {
  const p = request.parse(raw)
  switch (p.action) {
    case 'history': {
      const records = await history()
      return { records, calibration: calibrations(records) }
    }
    case 'scan':
      return scan()
    case 'inventory':
      return inventory()
    case 'pull': {
      const m = catalogModel(p.id)
      checkSpace(m.sizeGB, await diskSpace())
      await pull(m.id, signal, stream, m.digest)
      return { id: m.id }
    }
    case 'chat':
      return chat(p.id, p.messages, p.options, signal, stream)
    case 'benchmark': {
      const hardware = await scan()
      const run = await benchmark(p.id, p.options, signal, stream)
      await save({ hardware, run })
      return run
    }
  }
}

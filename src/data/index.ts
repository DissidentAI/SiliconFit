import archive from '../../data/archive.json' with { type: 'json' }
import dataset from '../../data/benchmarks.json' with { type: 'json' }
import type { Hardware, Run } from '../contracts.ts'
import models from '../engine/catalog.json' with { type: 'json' }
import { pinSchema, prepare, validate, validateDataset } from './validation.ts'

export { groupKey, type Entry } from './validation.ts'

// An explicit pin archive lets maintainers retain reviewed old revisions
// when a mutable registry tag moves to a different public manifest.
const publicPins = models.map(({ id, digest, quant }) => ({ id, digest, quant }))
const pins = pinSchema.array().parse([...publicPins, ...archive])

export const validateEntry = (value: unknown) => validate(value, pins)
export const contribution = (hardware: Hardware, run: Run) => prepare(hardware, run, pins)
export const entries = validateDataset(dataset, pins)
export const review = (value: unknown) => validateDataset([...entries, value], pins).at(-1)!

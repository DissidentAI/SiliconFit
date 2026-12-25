import mobile from './mobile-results.json' with { type: 'json' }
import audit from './transfer.json' with { type: 'json' }
import { profiles, type Curve } from './depth.ts'

type Row = (typeof mobile.rows)[number]
type Phone = { [Key in keyof Row]: Row[Key] }
type Estimate = (typeof audit)[keyof typeof audit]
const checked: Record<string, Estimate> = audit

// The study matches settings within one randomized session. Reject duplicates on either side.
export function pairedCPU(row: Phone, all: Phone[] = mobile.rows) {
  if (
    row.source !== 'edgemodels' ||
    row.protocol !== 'config-randomized' ||
    !row.date ||
    !row.trial ||
    !row.threads ||
    (row.backend !== 'OpenCL' && row.backend !== 'Vulkan') ||
    row.gpuLayers !== 99
  )
    return null
  const fields: Array<keyof Phone> = [
    'source',
    'protocol',
    'date',
    'trial',
    'os',
    'device',
    'cpu',
    'engine',
    'version',
    'prompt',
    'threads',
    'model',
    'quant',
    'statistic',
  ]
  const group = all.filter((r) => fields.every((key) => r[key] === row[key]))
  const cpu = group.filter((r) => r.backend === 'CPU' && r.gpuLayers === 0)
  if (cpu.length !== 1 || group.filter((r) => r.backend === row.backend).length !== 1) return null
  return { tps: cpu[0].tps, ratio: row.tps / cpu[0].tps }
}

// Audit the exact archived configuration. Never reuse a prediction for a simulator profile.
export function transferAudit(curve: Curve) {
  if (!profiles.includes(curve) || curve.count !== 1 || curve.cpuExperts || curve.paramsB < 20)
    return []
  return curve.points.flatMap((point) => {
    const found = checked[[curve.gpu, curve.gguf, point.depth].join('|')]
    return found && found.actual === point.tps ? [{ ...found, depth: point.depth }] : []
  })
}

import type { Hardware } from '../contracts.ts'
import type { ModelGeometry as Model } from './types.ts'

const GiB = 2 ** 30

// Upper planning envelope for full attention, one sequence, F16 K and V.
export function kvBytes(m: Model, context: number) {
  return 2 * 2 * m.layers * m.kvHeads * m.headDim * context
}

function budget(total: number | null, free: number | null, system: boolean) {
  if (total === null) return null
  const reserve = system ? Math.min(4, Math.max(1, total * 0.12)) : Math.max(0.4, total * 0.08)
  return Math.max(0, Math.min(total - reserve, free === null ? total : free * 0.92))
}

// A CPU iGPU and a discrete NVIDIA card often coexist in laptops. Never pool
// memory across known-incompatible vendors for a selected backend.
function selectedCards(h: Hardware) {
  if (h.backend === 'CPU' || isMobile(h)) return []
  const nvidia = /NVIDIA|GeForce|RTX|GTX|Tesla|Quadro/i
  const amd = /AMD|Radeon|Instinct|Navi/i
  const intel = /Intel|Iris|Arc |UHD /i
  if (h.backend === 'CUDA')
    return h.gpus.filter(
      (g) =>
        nvidia.test(g.name) || (!intel.test(g.name) && !amd.test(g.name) && !/apple/i.test(g.name)),
    )
  if (h.backend === 'ROCm')
    return h.gpus.filter(
      (g) =>
        amd.test(g.name) || (!intel.test(g.name) && !nvidia.test(g.name) && !/apple/i.test(g.name)),
    )
  return h.gpus
}
export const isMobile = (h: Hardware) => /^(Android|iOS|iPadOS|Mobile|HarmonyOS)\b/i.test(h.os)
export function uncertainBackend(h: Hardware) {
  if (isMobile(h)) return true
  if (h.backend === 'CPU') return false
  if (!selectedCards(h).length || h.backend === 'unknown') return true
  if (h.backends?.length && !h.backends.includes(h.backend)) return true
  if (h.backend === 'Metal') return !/mac|darwin/i.test(h.os)
  if (h.backend === 'CUDA' || h.backend === 'ROCm') return /mac|darwin/i.test(h.os)
  return true
}
export function systemBudget(h: Hardware) {
  const available = budget(h.ramGB, h.freeRamGB, true)
  return h.appLimitGB == null ? available : Math.min(h.appLimitGB, available ?? Infinity)
}
export function planMemory(m: Model, h: Hardware, context: number) {
  const selected = selectedCards(h)
  const devices = selected.filter((g) => g.memory === 'dedicated')
  const shared = selected.some((g) => g.memory === 'shared')
  const unified = selected.some((g) => g.memory === 'unified')
  const accelerated = selected.length > 0
  const system = systemBudget(h)
  const deviceBudgets = devices.map((g) => budget(g.vramGB, g.freeGB, false))
  const unknown =
    system === null ||
    deviceBudgets.includes(null) ||
    selected.some((g) => g.memory === 'unknown') ||
    (unified && devices.length > 0)
  const weights = m.weightBytes / GiB
  const gpuOverhead = 0.48 + 0.03 * weights
  const cpuOverhead = 0.38 + 0.025 * weights
  const overheadGB = cpuOverhead + (accelerated ? Math.max(1, devices.length) * gpuOverhead : 0)

  // A splitter cannot make a layer fit if no one card can hold it.
  function allocation(n: number) {
    const kvGB = kvBytes(m, n) / GiB
    const payload = weights + kvGB
    const layerGB = payload / m.layers
    const layers = deviceBudgets.reduce<number>(
      (sum, v) => sum + Math.max(0, Math.floor(((v ?? 0) - gpuOverhead) / layerGB)),
      0,
    )
    const offload = devices.length ? Math.min(1, layers / m.layers) : accelerated ? 1 : 0
    const vramGB = devices.length ? offload * payload + devices.length * gpuOverhead : 0
    const ramGB = payload + overheadGB - vramGB
    const used = Math.max(
      ramGB / (system || Number.EPSILON),
      ...deviceBudgets.map((v) => {
        const part = Math.max(0, Math.floor(((v ?? 0) - gpuOverhead) / layerGB))
        return (Math.min(part, m.layers) * layerGB + gpuOverhead) / (v || Number.EPSILON)
      }),
    )
    return { ramGB, vramGB, offload, kvGB, used }
  }
  const result = allocation(context)
  const cannotFit = system !== null && result.ramGB > system
  const blocked = deviceBudgets.some((v) => v !== null && v < gpuOverhead)
  let lo = 0,
    hi = m.context
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (!blocked && allocation(mid).ramGB <= (system ?? 0)) lo = mid
    else hi = mid - 1
  }
  return {
    ...result,
    overheadGB,
    unknown,
    shared,
    unified,
    devices,
    accelerated,
    selected,
    insufficient: !unknown && (cannotFit || blocked),
    maxContext: unknown ? null : lo,
    storage: h.diskGB !== null && h.diskGB * GiB < m.sizeGB * 1e9,
  }
}

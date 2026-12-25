import catalog from './catalog.json' with { type: 'json' }
import type { Hardware } from '../contracts.ts'
import type { Calibration, Fit, Model, ModelGeometry, Prediction } from './types.ts'
import { planMemory, uncertainBackend, isMobile } from './memory.ts'
import { energy, throughput } from './performance.ts'

export type { Calibration, Fit, Model, ModelGeometry, Prediction, Range } from './types.ts'
export { energy, makeCalibration } from './performance.ts'
export { kvBytes } from './memory.ts'
// The schema is validated during refresh and in CI. Keep Zod out of the browser engine.
export const models: Model[] = catalog as Model[]
export const goals = [
  'general',
  'coding',
  'reasoning',
  'science',
  'agents',
  'documents',
  'rag',
  'writing',
  'translation',
  'multimodal',
  'speed',
  'quality',
  'energy',
  'balanced',
]

export function predict(
  model: Model,
  h: Hardware,
  context: number,
  calibration: Calibration[] = [],
  occupiedTokens?: number,
): Prediction {
  return { model, ...estimate(model, h, context, calibration, occupiedTokens) }
}

export function estimate(
  model: ModelGeometry,
  h: Hardware,
  context: number,
  calibration: Calibration[] = [],
  occupiedTokens: number = Math.floor(context / 2),
): Omit<Prediction, 'model'> {
  if (!Number.isSafeInteger(context) || context < 1 || context > 2 ** 26)
    throw RangeError('Invalid context length')
  if (!Number.isSafeInteger(occupiedTokens) || occupiedTokens < 0 || occupiedTokens > context)
    throw RangeError('Invalid KV occupancy')
  const plan = planMemory(model, h, context)
  const { unknown, offload, insufficient, storage, shared } = plan
  const backend = uncertainBackend(h)
  const invalid = context > model.context || insufficient
  const partial = plan.devices.length > 0 && offload < 1 && !unknown
  const multiple = plan.devices.length > 1
  const risk = unknown ? 'unknown' : plan.used > 0.9 ? 'high' : plan.used > 0.75 ? 'medium' : 'low'
  const supported = !invalid && !unknown && !backend && !shared && !multiple
  const { speed, promptSpeed, ttftMs, corrected } = supported
    ? throughput(model, h, plan, context, calibration, occupiedTokens)
    : { speed: null, promptSpeed: null, ttftMs: null, corrected: null }
  const energyJ = speed && h.watts && h.watts > 0 ? energy(speed, h.watts, 0, 0).joulesPerToken : null
  const poor = speed && speed[1] < 8
  const fit: Fit = invalid
    ? 'incompatible'
    : !supported
      ? 'experimental'
      : partial || risk === 'high' || poor
        ? 'limited'
        : speed && speed[0] >= 15 && risk === 'low'
          ? 'excellent'
          : 'good'
  const reasons: string[] = []
  if (context > model.context) reasons.push('context')
  if (insufficient) reasons.push('memory')
  if (unknown) reasons.push('unknown-memory')
  if (storage) reasons.push('storage')
  if (isMobile(h)) reasons.push('mobile')
  else if (backend) reasons.push('backend')
  if (multiple) reasons.push('multi-gpu')
  if (shared) reasons.push('shared')
  if (partial) reasons.push('partial')
  if (risk === 'high') reasons.push('headroom')
  if (supported && !speed) reasons.push('bandwidth')
  if (model.paramsB > model.activeB) reasons.push('sparse')
  if (model.windowed) reasons.push('window')
  if (supported && speed && !promptSpeed) reasons.push('compute-unknown')
  return {
    occupiedTokens,
    fit,
    speed,
    promptSpeed,
    ttftMs,
    energyJ,
    basis: corrected ? 'calibrated' : speed ? 'theoretical' : 'unknown',
    ramGB: unknown && plan.devices.length ? null : plan.ramGB,
    vramGB: unknown && plan.devices.length ? null : plan.vramGB,
    kvGB: plan.kvGB,
    overheadGB: plan.overheadGB,
    offload: unknown ? null : offload,
    maxContext: plan.maxContext,
    risk,
    reasons,
    pareto: false,
  }
}

// Ordinal preference only. Never pool publisher benchmark scores across protocols.
function utility(p: Prediction, goal: string) {
  const { model: m } = p
  const penalty: Record<string, number> = {
    Q2_K: 1.5,
    Q3_K_M: 0.7,
    Q4_K_M: 0.28,
    Q5_K_M: 0.16,
    Q6_K: 0.09,
    Q8_0: 0.03,
    MXFP4: 0.28,
  }
  const capacity = Math.log2(1 + Math.sqrt(m.paramsB * m.activeB)) - (penalty[m.quant] ?? 0)
  const match = m.goals.includes(goal)
  const specialist = match && m.goals.length <= 2 && goal !== 'general'
  const longForm = ['documents', 'rag', 'science'].includes(goal)
  const contextValue = longForm && p.maxContext ? 0.25 * Math.log2(1 + p.maxContext / 8192) : 0
  const quality = capacity + (match ? 2 : 0) + (specialist ? 1.5 : 0) + contextValue
  // Unknown placement does not mean the workload takes no memory.
  const memory = m.weightBytes / 2 ** 30 + (p.kvGB ?? 0) + p.overheadGB
  const speed = p.speed ? (p.speed[0] + p.speed[1]) / 2 : null
  const energy = p.energyJ ? (p.energyJ[0] + p.energyJ[1]) / 2 : null
  const performance = speed === null ? 0 : Math.log2(1 + speed)
  const conserve = Math.log2(1 + memory)
  const practical = quality + Math.min(5.5, performance) * 0.45 - conserve * 0.28
  const score =
    goal === 'speed' && speed !== null
      ? performance
      : goal === 'energy' && energy !== null
        ? -energy
        : goal === 'quality'
          ? quality
          : practical
  return { p, score, quality, memory, speed, energy, match }
}

type Candidate = ReturnType<typeof utility>
function dominates(a: Candidate, b: Candidate) {
  // Missing observations cannot be treated as zero or substituted for measured energy.
  if (a.speed === null || b.speed === null || a.p.fit === 'incompatible' || a.p.fit === 'experimental')
    return false
  if ((a.energy === null) !== (b.energy === null)) return false
  const ae = a.energy ?? 0,
    be = b.energy ?? 0
  return (
    a.quality >= b.quality &&
    a.speed >= b.speed &&
    a.memory <= b.memory &&
    ae <= be &&
    (a.quality > b.quality || a.speed > b.speed || a.memory < b.memory || ae < be)
  )
}

export function recommend(
  h: Hardware,
  goal: string,
  context: number,
  calibration: Calibration[] = [],
  occupiedTokens?: number,
): Prediction[] {
  if (!goals.includes(goal)) throw RangeError('Unknown use case')
  const candidates = models.map((m) =>
    utility(predict(m, h, context, calibration, occupiedTokens), goal),
  )
  const priority = { excellent: 0, good: 1, limited: 2, experimental: 3, incompatible: 4 }
  const tier = ({ p }: Candidate) => {
    const available = priority[p.fit]
    const metricAvailable =
      (goal === 'speed' && p.speed) || (goal === 'energy' && p.energyJ) || goal === 'quality'
    const feasible = available <= 1 && metricAvailable ? 0 : available
    const unavailable = p.reasons.includes('capability') || p.reasons.includes('storage')
    // Thermal and per-process headroom is unknown on mobile. Prefer less pressure within a fit tier.
    const pressure =
      isMobile(h) && p.fit === 'experimental' && goal !== 'quality'
        ? p.risk === 'high'
          ? 0.6
          : p.risk === 'medium'
            ? 0.3
            : 0
        : 0
    return (unavailable ? 5 : 0) + feasible + pressure
  }
  for (const c of candidates) {
    const { p } = c
    if (c.match) p.reasons.unshift('task')
    if (goal === 'multimodal' && !p.model.vision) p.reasons.push('capability')
    if (goal === 'energy' && !p.energyJ) p.reasons.push('no-power')
  }
  for (const c of candidates) {
    c.p.pareto =
      c.speed !== null && tier(c) <= 2 && !candidates.some((a) => tier(a) <= 2 && dominates(a, c))
  }
  candidates.sort(
    (a, b) =>
      tier(a) - tier(b) ||
      b.score - a.score ||
      a.memory - b.memory ||
      (a.p.model.id < b.p.model.id ? -1 : a.p.model.id > b.p.model.id ? 1 : 0),
  )
  return candidates.map((c) => c.p)
}

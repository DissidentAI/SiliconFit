import type { Hardware } from '../contracts.ts'
import type { ModelGeometry as Model, Range, Calibration } from './types.ts'
import { planMemory, kvBytes, uncertainBackend } from './memory.ts'
type Plan = ReturnType<typeof planMemory>

// Decode reads occupied KV only. Memory planning reserves the entire configured context.
function work(m: Model, occupiedTokens: number) {
  return ((m.weightBytes * m.activeB) / m.paramsB + kvBytes(m, occupiedTokens)) / 1e9
}
function profile(m: Model, h: Hardware, plan: Plan) {
  // Only compared locally. Omit volatile free memory, power, clocks and temperatures.
  return JSON.stringify([
    h.os,
    h.arch,
    h.cpu,
    h.cores,
    h.threads,
    h.ramGB,
    h.backend,
    h.gpus.map((g) => [g.name, g.memory, g.vramGB, g.driver]),
    m.architecture,
    m.quant,
    m.windowed,
    m.paramsB > m.activeB,
    plan.offload,
  ])
}

export function makeCalibration(
  m: Model,
  h: Hardware,
  context: number,
  tps: number,
  occupiedTokens: number = Math.floor(context / 2),
): Calibration | null {
  if (
    !Number.isFinite(tps) ||
    tps <= 0 ||
    tps > 100000 ||
    !Number.isSafeInteger(context) ||
    context < 1 ||
    context > m.context ||
    !Number.isSafeInteger(occupiedTokens) ||
    occupiedTokens < 0 ||
    occupiedTokens > context
  )
    return null
  const plan = planMemory(m, h, context)
  if (
    plan.unknown ||
    plan.insufficient ||
    plan.shared ||
    plan.devices.length > 1 ||
    uncertainBackend(h) ||
    (plan.accelerated && plan.offload < 1)
  )
    return null
  const workGB = work(m, occupiedTokens)
  const kvFraction = kvBytes(m, occupiedTokens) / 1e9 / workGB
  return {
    profile: profile(m, h, plan),
    context,
    occupiedTokens,
    kvFraction,
    digest: m.digest,
    workGB,
    effectiveGBs: tps * workGB,
  }
}

function calibratedSpeed(
  m: Model,
  h: Hardware,
  plan: Plan,
  n: number,
  records: Calibration[],
  occupiedTokens: number,
  theory: Range | null,
): Range | null {
  if (!records.length) return null
  const key = profile(m, h, plan)
  const bytes = work(m, occupiedTokens)
  const kvFraction = kvBytes(m, occupiedTokens) / 1e9 / bytes
  const matching = records.filter(
    (c) =>
      c.profile === key &&
      typeof c.digest === 'string' &&
      c.digest.length > 0 &&
      Number.isFinite(c.effectiveGBs) &&
      c.effectiveGBs > 0 &&
      Number.isSafeInteger(c.context) &&
      Number.isSafeInteger(c.occupiedTokens) &&
      c.occupiedTokens >= 0 &&
      c.occupiedTokens <= c.context &&
      Number.isFinite(c.kvFraction) &&
      c.kvFraction >= 0 &&
      c.kvFraction <= 1 &&
      Math.abs(c.kvFraction - kvFraction) <= 0.2 &&
      n / c.context >= 0.5 &&
      n / c.context <= 2 &&
      Number.isFinite(c.workGB) &&
      bytes / c.workGB >= 0.25 &&
      bytes / c.workGB <= 4,
  )
  if (!matching.length) return null
  const exact = matching.filter((c) => c.digest === m.digest)
  let rates: number[]
  if (exact.length) {
    rates = exact.map((c) => c.effectiveGBs / bytes)
  } else {
    // Repeated runs of one proxy must not overwhelm independent weights.
    const groups = new Map<string, Calibration[]>()
    for (const sample of matching) {
      const group = groups.get(sample.digest) ?? []
      group.push(sample)
      groups.set(sample.digest, group)
    }
    const workloads: number[] = []
    rates = []
    for (const group of groups.values()) {
      const { center, mad } = dispersion(group.map((c) => c.effectiveGBs / bytes))
      if (mad > center * 0.25) return null
      rates.push(center)
      workloads.push(median(group.map((c) => c.workGB)))
    }
    // A single source model made the external pilot worse at depth 4096.
    // Preserve an available baseline unless two distinct weights bracket the target.
    if (theory && (groups.size < 2 || Math.min(...workloads) > bytes || Math.max(...workloads) < bytes))
      return null
  }
  const { center, mad } = dispersion(rates)
  if (
    !Number.isFinite(center) ||
    center <= 0 ||
    mad > center * 0.25 ||
    (!exact.length && theory && (center < theory[0] || center > theory[1]))
  )
    return null
  const halfWidth = Math.max(2 * mad, center * (exact.length >= 3 ? 0.3 : 0.45))
  return [Math.max(0.01 * center, center - halfWidth), center + halfWidth]
}

function dispersion(rates: number[]) {
  const center = median(rates)
  return { center, mad: median(rates.map((r) => Math.abs(r - center))) }
}

function median(values: number[]) {
  const sorted = values.sort((a, b) => a - b)
  return (sorted[Math.floor(sorted.length / 2)] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2
}

function positive(n: number | null | undefined) {
  return n != null && n > 0 && Number.isFinite(n) ? n : null
}

export function throughput(
  m: Model,
  h: Hardware,
  plan: Plan,
  n: number,
  records: Calibration[],
  occupiedTokens: number,
) {
  const gpu = plan.devices[0] ?? plan.selected[0]
  const cpuBW = positive(h.bandwidthGBs)
  const gpuBW = positive(gpu?.bandwidthGBs) ?? (plan.unified ? cpuBW : null)
  const cpuPeak = positive(h.tflops),
    gpuPeak = positive(gpu?.tflops)
  const f = plan.offload
  const theoretical = (upper: boolean, batch: number) => {
    // Prefill keeps the same fixed 256-token scenario when decode depth changes.
    const gb = work(m, batch === 1 ? occupiedTokens : Math.floor(n / 2))
    function seconds(fraction: number, bw: number | null, peak: number | null, gpu: boolean) {
      if (!fraction) return 0
      if (!bw || (!peak && batch > 1)) return Infinity
      const bandwidthEfficiency = gpu ? (upper ? 1 : 0.32) : upper ? 0.58 : 0.2
      const memory = gb / (bw * bandwidthEfficiency * batch)
      const compute = peak ? (2 * m.activeB) / (1000 * peak * (upper ? 0.55 : 0.12)) : 0
      return Math.max(memory, compute) * fraction
    }
    return 1 / (seconds(1 - f, cpuBW, cpuPeak, false) + seconds(f, gpuBW, gpuPeak, true))
  }
  const estimate = (batch: number): Range | null => {
    // Individual card assignment and interconnect bandwidth are unknown.
    if (plan.devices.length > 1 || plan.shared || !theoretical(false, batch)) return null
    return [theoretical(false, batch), theoretical(true, batch)]
  }
  const theory = estimate(1)
  const corrected = calibratedSpeed(m, h, plan, n, records, occupiedTokens, theory)
  const speed = corrected ?? theory
  const promptSpeed = n >= 256 ? estimate(256) : null
  const ttftMs: Range | null =
    promptSpeed && speed
      ? [(256 / promptSpeed[1] + 1 / speed[1]) * 1000, (256 / promptSpeed[0] + 1 / speed[0]) * 1000]
      : null
  return { speed, promptSpeed, ttftMs, corrected }
}

export function energy(
  speed: Range,
  watts: number,
  eurPerKwh: number,
  tokensPerMonth: number,
  tokensPerRequest = 256,
) {
  if (
    ![...speed, watts, eurPerKwh, tokensPerMonth, tokensPerRequest].every(
      (n) => Number.isFinite(n) && n >= 0,
    ) ||
    speed[0] <= 0 ||
    speed[1] < speed[0] ||
    watts === 0
  )
    throw RangeError('Invalid energy inputs')
  const joulesPerToken: Range = [watts / speed[1], watts / speed[0]]
  const scale = (factor: number): Range => [joulesPerToken[0] * factor, joulesPerToken[1] * factor]
  return {
    joulesPerToken,
    requestWh: scale(tokensPerRequest / 3600),
    millionKWh: scale(1e6 / 3.6e6),
    hourEUR: (watts * eurPerKwh) / 1000,
    millionEUR: scale((eurPerKwh * 1e6) / 3.6e6),
    monthlyEUR: scale((eurPerKwh * tokensPerMonth) / 3.6e6),
  }
}

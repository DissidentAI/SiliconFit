import type { Hardware } from '../contracts.ts'
import type { Model, Range, Calibration } from './types.ts'
import { planMemory, kvBytes, uncertainBackend } from './memory.ts'
type Plan = ReturnType<typeof planMemory>

// Read active weights plus cache at mid-context. Residency always needs all experts.
function work(m: Model, context: number) {
  return ((m.weightBytes * m.activeB) / m.paramsB + kvBytes(m, context) / 2) / 1e9
}
function profile(m: Model, h: Hardware, plan: Plan) {
  // Only compared locally. Omit volatile free memory, power, clocks and temperatures.
  return JSON.stringify([
    h.os,
    h.arch,
    h.cpu,
    h.cores,
    h.ramGB,
    h.backend,
    h.gpus.map((g) => [g.name, g.memory, g.vramGB, g.driver]),
    m.architecture,
    m.quant,
    plan.offload,
  ])
}

export function makeCalibration(
  m: Model,
  h: Hardware,
  context: number,
  tps: number,
): Calibration | null {
  if (
    !Number.isFinite(tps) ||
    tps <= 0 ||
    tps > 100000 ||
    !Number.isSafeInteger(context) ||
    context < 1 ||
    context > m.context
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
  const workGB = work(m, context)
  return { profile: profile(m, h, plan), context, digest: m.digest, workGB, effectiveGBs: tps * workGB }
}

function calibratedSpeed(
  m: Model,
  h: Hardware,
  plan: Plan,
  n: number,
  records: Calibration[],
): Range | null {
  if (!records.length) return null
  const key = profile(m, h, plan)
  const bytes = work(m, n)
  const rates = records
    .filter(
      (c) =>
        c.profile === key &&
        Number.isFinite(c.effectiveGBs) &&
        c.effectiveGBs > 0 &&
        n / c.context >= 0.5 &&
        n / c.context <= 2 &&
        bytes / c.workGB >= 0.25 &&
        bytes / c.workGB <= 4,
    )
    .map((c) => c.effectiveGBs / bytes)
    .sort((x, y) => x - y)
  if (!rates.length) return null
  const center = median(rates)
  const mad = median(rates.map((r) => Math.abs(r - center)).sort((x, y) => x - y))
  if (mad > center * 0.5) return null
  const halfWidth = Math.max(2 * mad, center * (rates.length < 3 ? 0.45 : 0.3))
  return [Math.max(0.01 * center, center - halfWidth), center + halfWidth]
}

function median(sorted: number[]) {
  return (sorted[Math.floor(sorted.length / 2)] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2
}

function positive(n: number | null | undefined) {
  return n != null && n > 0 && Number.isFinite(n) ? n : null
}

export function throughput(m: Model, h: Hardware, plan: Plan, n: number, records: Calibration[]) {
  const gpu = plan.devices[0] ?? plan.selected[0]
  const cpuBW = positive(h.bandwidthGBs)
  const gpuBW = positive(gpu?.bandwidthGBs) ?? (plan.unified ? cpuBW : null)
  const cpuPeak = positive(h.tflops),
    gpuPeak = positive(gpu?.tflops)
  const f = plan.offload
  const gb = work(m, n)
  const theoretical = (upper: boolean, batch: number) => {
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
  const corrected = calibratedSpeed(m, h, plan, n, records)
  const speed = corrected ?? estimate(1)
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

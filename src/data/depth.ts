// Retrospective tests on matching workloads. Never inserted into local calibration.
import corpus from './cuda.json' with { type: 'json' }
export const { rows: profiles, metadata: protocol } = corpus
export type Curve = (typeof profiles)[number]
export type Rate = Pick<Curve['points'][number], 'depth' | 'tps'>
export const measuredCount = profiles.reduce((sum, r) => sum + r.points.length, 0)

export function forecast(a: Rate, b: Rate, target: number, allowStress = false) {
  if (
    ![a.depth, b.depth, target].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    ![a.tps, b.tps].every((n) => Number.isFinite(n) && n > 0) ||
    a.depth >= b.depth ||
    target < a.depth ||
    (!allowStress && target > b.depth)
  )
    return null
  const w = (target - a.depth) / (b.depth - a.depth)
  const seconds = 1 / a.tps + Math.max(0, 1 / b.tps - 1 / a.tps) * w
  const latency = 1 / seconds
  const nearest = w <= 0.5 ? a.tps : b.tps
  const linear = a.tps + (b.tps - a.tps) * w
  if (!Number.isFinite(latency) || latency <= 0) return null
  return { latency, nearest, linear: linear > 0 ? linear : null }
}
export function holdout(curve: Curve, stress = false) {
  const [i, j, k] = stress ? [0, 4096, 16384] : [0, 16384, 4096]
  const at = (n: number) => curve.points.filter((p) => p.depth === n)
  if ([i, j, k].some((n) => at(n).length !== 1)) return null
  const f = forecast(at(i)[0], at(j)[0], k, stress)
  if (!f) return null
  const actual = at(k)[0].tps
  const error = (rate: number) => 100 * Math.abs(rate / actual - 1)
  return {
    target: k,
    actual,
    ...f,
    error: error(f.latency),
    nearestError: error(f.nearest),
    linearError: f.linear === null ? null : error(f.linear),
  }
}

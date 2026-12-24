import { makeCalibration, models, predict, type Calibration } from './engine/index.ts'
import type { Hardware, Options, Run } from './contracts.ts'

export type RecordPair = { hardware: Hardware; run: Run }
type Tuning = Pick<Options, 'threads' | 'batch' | 'gpuLayers'>
function median(xs: number[]) {
  const sorted = xs.slice().sort((a, b) => a - b)
  return (sorted[Math.floor((xs.length - 1) / 2)] + sorted[Math.floor(xs.length / 2)]) / 2
}

// A quality screen, not a statistical confidence test. Keep all runs visible.
export function assess({ hardware: h, run: r }: RecordPair, runtime: string, tuning: Tuning = {}) {
  const rates = r.samples.map((s) => s.tps)
  const middle = median(rates)
  const deviations = rates.map((v) => Math.abs(v - middle))
  const relativeMAD = rates.length < 3 ? null : median(deviations) / middle
  const noisy = relativeMAD !== null && (relativeMAD > 0.15 || Math.max(...deviations) > middle * 0.35)
  const model = models.find(
    (m) => m.id === r.id && m.digest === r.digest.replace(/^sha256:/, '') && m.quant === r.quant,
  )
  const o = r.options
  const depth = r.samples.map((s) => {
    if (
      s.promptTotalTokens == null ||
      !Number.isSafeInteger(s.promptTotalTokens) ||
      s.promptTotalTokens <= 0 ||
      s.promptTokens > s.promptTotalTokens ||
      s.promptTotalTokens + s.tokens > o.context
    )
      return null
    return s.promptTotalTokens + s.tokens / 2
  })
  const occupied = depth.every((v) => v !== null) && depth.length ? Math.round(median(depth)) : null
  const complete =
    rates.length === o.repeats &&
    middle === r.median &&
    median(deviations) === r.mad &&
    rates.every((n) => Number.isFinite(n) && n > 0) &&
    r.samples.every((s) => Number.isInteger(s.tokens) && s.tokens >= 32 && s.tokens <= (o.tokens ?? 0))
  function reason() {
    if (r.protocol !== 'sf-ollama-v1' || r.engine !== 'ollama' || !model) return 'revision'
    if (r.backend !== 'CPU' || h.backend !== 'CPU' || !h.cores || !h.cpu || h.cpu === 'unknown')
      return 'placement'
    if (!r.verifiedContext || occupied === null) return 'depth'
    if (!/^[0-9]+\.[0-9]+\.[0-9]+/.test(runtime) || r.version !== runtime) return 'runtime'
    if (o.threads !== tuning.threads || o.batch !== tuning.batch || o.gpuLayers !== tuning.gpuLayers)
      return 'settings'
    return 'matched'
  }
  const match = reason()
  const candidate =
    match === 'matched' && model && occupied !== null && complete && !noisy && rates.length >= 3
      ? makeCalibration(model, h, o.context, middle, occupied)
      : null
  const status =
    match !== 'matched'
      ? match
      : rates.length < 3 || !complete
        ? 'short'
        : noisy
          ? 'variable'
          : candidate
            ? 'eligible'
            : 'unsupported'
  return { model, candidate, match, status, occupied, relativeMAD, noisy } as const
}

// Replay history chronologically. A measurement cannot inform its own prediction.
export function reviewHistory(records: RecordPair[], runtime: string, tuning: Tuning = {}) {
  const assessed = records.map((row) => assess(row, runtime, tuning))
  const calibration: Calibration[] = []
  const audit = assessed.map(({ model, candidate, match, ...quality }, i) => {
    const { hardware, run } = records[i]
    const prior =
      match === 'matched' && model && quality.occupied !== null
        ? assessed.flatMap(({ candidate: c }, j) =>
            c && Date.parse(records[j].run.date) < Date.parse(run.date) ? [c] : [],
          )
        : []
    const prediction =
      prior.length && model && quality.occupied !== null
        ? predict(model, hardware, run.options.context, prior, quality.occupied)
        : null
    const range = prediction?.basis === 'calibrated' ? prediction.speed : null
    if (candidate) calibration.push(candidate)
    return {
      ...quality,
      replay: range
        ? {
            range,
            inside: run.median >= range[0] && run.median <= range[1],
            errorPct: 100 * ((range[0] + range[1]) / (2 * run.median) - 1),
          }
        : null,
    }
  })
  return { calibration, audit }
}

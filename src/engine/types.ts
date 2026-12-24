import type { catalogSchema } from './catalog-schema.ts'
export type Model = ReturnType<typeof catalogSchema.parse>[number]
export type Range = [number, number]
export type Fit = 'excellent' | 'good' | 'limited' | 'experimental' | 'incompatible'
export interface Calibration {
  profile: string
  context: number
  digest: string
  workGB: number
  effectiveGBs: number
}
export interface Prediction {
  model: Model
  fit: Fit
  speed: Range | null
  promptSpeed: Range | null
  ttftMs: Range | null
  energyJ: Range | null
  basis: 'theoretical' | 'calibrated' | 'unknown'
  ramGB: number | null
  vramGB: number | null
  kvGB: number | null
  overheadGB: number
  maxContext: number | null
  offload: number | null
  risk: 'low' | 'medium' | 'high' | 'unknown'
  reasons: string[]
  pareto: boolean
}

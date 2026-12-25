// Memory and storage are GiB. Bandwidth is decimal GB/s. No inference from missing readings.
export type Backend =
  'CPU' | 'CUDA' | 'ROCm' | 'Metal' | 'Vulkan' | 'SYCL' | 'OpenVINO' | 'DirectML' | 'unknown'
export interface GPU {
  name: string
  vramGB: number | null
  freeGB: number | null
  memory: 'dedicated' | 'unified' | 'shared' | 'unknown'
  bandwidthGBs: number | null
  tflops?: number | null
  driver?: string | null
  utilizationPct?: number | null
  temperatureC?: number | null
  watts?: number | null
  clockMHz?: number | null
}
export interface Hardware {
  os: string
  device?: string
  appLimitGB?: number | null
  arch: string
  cpu: string
  cores: number | null
  ramGB: number | null
  freeRamGB: number | null
  diskGB: number | null
  gpus: GPU[]
  backend: Backend
  bandwidthGBs: number | null
  watts: number | null
  tflops?: number | null
  threads?: number | null
  instructions?: string[]
  engines?: string[]
  backends?: Backend[]
  clockMHz?: number | null
  temperatureC?: number | null
}
export interface Installed {
  id: string
  sizeGB: number
  digest: string
  quant: string | null
  remote?: boolean
}
export interface Message {
  role: 'user' | 'assistant'
  content: string
}
export interface Progress {
  status?: string
  completed?: number
  total?: number
  text?: string
}
export interface Options {
  mode: 'quick' | 'standard' | 'deep' | 'custom'
  context: number
  threads?: number
  batch?: number
  gpuLayers?: number
  tokens?: number
  repeats?: number
}
export interface Sample {
  tps: number
  promptTps: number | null
  ttftMs: number | null
  loadMs: number | null
  tokens: number
  promptTokens: number
  promptTotalTokens?: number | null
  durationMs: number
  gpuWatts?: number | null
  peakVramGB?: number | null
  peakRamGB?: number | null
  cpuUtilizationPct?: number | null
  gpuUtilizationPct?: number | null
  peakGpuTemperatureC?: number | null
  temperatureC?: number | null
}
export interface Run {
  protocol: string
  verifiedContext?: boolean
  date: string
  id: string
  quant: string | null
  digest: string
  engine: string
  version: string
  backend: Backend
  options: Options
  samples: Sample[]
  median: number
  mad: number
}

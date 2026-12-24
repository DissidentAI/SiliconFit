import os from 'node:os'
import type { GPU, Sample } from '../contracts.ts'
import { memory, nvidia } from './scan.ts'

function cpuSnapshot() {
  let idle = 0,
    total = 0
  for (const cpu of os.cpus()) {
    idle += cpu.times.idle
    total += Object.values(cpu.times).reduce((a, b) => a + b, 0)
  }
  return { idle, total }
}

const average = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
const max = (values: number[]) => (values.length ? Math.max(...values) : null)

/** Device-global samples only. Never attribute these readings to the model process. */
export function observe(signal: AbortSignal, pollGpu: boolean) {
  const stop = new AbortController()
  const active = AbortSignal.any([signal, stop.signal])
  const initial = cpuSnapshot()
  const ram: number[] = [],
    vram: number[] = [],
    watts: number[] = [],
    utilization: number[] = [],
    temperature: number[] = []
  let pending = false,
    expected: number | undefined,
    incomplete = false

  function add(gpus: GPU[]) {
    if (active.aborted) return
    expected ??= gpus.length
    if (!gpus.length || gpus.length !== expected) {
      incomplete = true
      return
    }
    let used = 0,
      power = 0,
      util = 0
    for (const gpu of gpus) {
      if (gpu.vramGB === null || gpu.freeGB === null) used = NaN
      else used += gpu.vramGB - gpu.freeGB
      power += gpu.watts ?? NaN
      util += gpu.utilizationPct ?? NaN
      if (gpu.temperatureC != null) temperature.push(gpu.temperatureC)
    }
    if (Number.isFinite(used)) vram.push(used)
    if (Number.isFinite(power) && power > 0) watts.push(power)
    else incomplete = true
    if (Number.isFinite(util)) utilization.push(util / gpus.length)
  }

  function captureRam() {
    const { ramGB, freeRamGB } = memory()
    if (ramGB !== null && freeRamGB !== null) ram.push(ramGB - freeRamGB)
  }
  function tick() {
    captureRam()
    if (pollGpu && !pending) {
      pending = true
      void nvidia(active)
        .then(add, () => {
          incomplete = true
        })
        .finally(() => {
          pending = false
        })
    }
  }
  tick()
  const timer = setInterval(tick, 500)
  timer.unref()
  return (): Partial<Sample> => {
    clearInterval(timer)
    stop.abort()
    captureRam()
    const end = cpuSnapshot()
    const delta = end.total - initial.total
    const cpu = delta > 0 ? 100 * (1 - (end.idle - initial.idle) / delta) : null
    return {
      peakRamGB: max(ram),
      peakVramGB: max(vram),
      cpuUtilizationPct: cpu !== null && cpu >= 0 && cpu <= 100 ? cpu : null,
      gpuUtilizationPct: average(utilization),
      peakGpuTemperatureC: max(temperature),
      gpuWatts: watts.length >= 2 && !incomplete ? average(watts) : null,
    }
  }
}

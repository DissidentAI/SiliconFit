import type { Hardware } from './contracts.ts'
import { isMobile } from './engine/memory.ts'
export function emptyScenario(os: string): Hardware {
  return {
    os,
    arch: 'unknown',
    cpu: 'Unknown',
    cores: null,
    ramGB: null,
    freeRamGB: null,
    diskGB: null,
    backend: 'CPU',
    bandwidthGBs: null,
    watts: null,
    gpus: [],
  }
}
export function changeOS(h: Hardware, os: string): Hardware {
  const blank = emptyScenario(os)
  if (isMobile(h) || isMobile(blank)) return blank
  return { ...h, device: undefined, os, backends: undefined, engines: undefined }
}

import type { Part } from './data/systems.ts'
import type { GPU } from './contracts.ts'

/** Only substitute the selected part. Never inherit runtime measurements from another machine. */
export function configure(h: Hardware, p: Part): Hardware {
  if (p.kind === 'cpu' || p.kind === 'gpu') {
    const base = isMobile(h) ? emptyScenario('unknown') : h
    const draft: Hardware = {
      ...base,
      device: undefined,
      freeRamGB: null,
      backends: undefined,
      engines: undefined,
      watts: null,
      clockMHz: null,
      temperatureC: null,
      gpus: base.gpus.map(({ name, vramGB, memory, bandwidthGBs, tflops }) => ({
        name,
        vramGB,
        memory,
        bandwidthGBs,
        tflops,
        freeGB: null,
      })),
    }
    if (p.kind === 'cpu')
      return {
        ...draft,
        cpu: p.name,
        cores: p.cores ?? null,
        threads: p.threads ?? null,
        bandwidthGBs: null,
        tflops: null,
        arch: 'unknown',
        instructions: undefined,
      }
    const gpu: GPU = {
      name: p.name,
      memory: p.vram ? 'dedicated' : 'unknown',
      vramGB: p.vram ?? null,
      freeGB: null,
      bandwidthGBs: p.bandwidth ?? null,
      tflops: p.tflops ?? null,
    }
    // Replacing a card invalidates the previous backend selection.
    return { ...draft, gpus: [gpu], backend: 'unknown' }
  }
  const mobile = p.kind === 'phone' || p.segment === 'tablet'
  const os = p.os || (mobile ? 'Mobile' : 'unknown')
  const graphics: GPU[] = p.gpu
    ? [
        {
          name: p.gpu,
          memory: mobile
            ? 'shared'
            : p.vendor === 'Apple' && /^Apple M[1-9]\b/.test(p.cpu || p.name)
              ? 'unified'
              : 'unknown',
          freeGB: null,
          vramGB: null,
          bandwidthGBs: null,
        },
      ]
    : []
  return {
    ...emptyScenario(os),
    device: p.name,
    cpu: p.kind === 'soc' ? p.name : p.cpu || 'Unknown',
    cores: p.cores ?? null,
    threads: p.threads ?? null,
    ramGB: p.ram ?? null,
    bandwidthGBs: p.bandwidth ?? null,
    gpus: graphics,
  }
}

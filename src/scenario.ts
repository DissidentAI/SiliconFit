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

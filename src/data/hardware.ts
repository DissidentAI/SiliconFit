import type { Hardware } from '../contracts.ts'

// Match only known product tokens and reconstruct the public label. Never
// return a raw device description, even for a custom or unrecognised device.
export function cpuLabel(name: string) {
  const s = name
    .toUpperCase()
    .replace(/\((R|TM)\)/g, '')
    .replace(/\s+/g, ' ')
  let m = /\bAPPLE (M[1-9])( PRO| MAX| ULTRA)?\b/.exec(s)
  if (m) return 'Apple ' + m[1] + (m[2] ?? '')
  m = /\bRYZEN ([3579])(?: PRO)? (\d{4})(X3D|X|G|GE|XT|H|HS|HX|U|F)?\b/.exec(s)
  if (m) return 'AMD Ryzen ' + m[1] + ' ' + m[2] + (m[3] ?? '')
  m = /\bEPYC (\d{4}|\d{2}[A-Z]\d)(P|F|X)?\b/.exec(s)
  if (m) return 'AMD EPYC ' + m[1] + (m[2] ?? '')
  m = /\bCORE I([3579])[- ](\d{4,5})(K|F|KF|KS|HK|HX|H|P|U|G7|T)?\b/.exec(s)
  if (m) return 'Intel Core i' + m[1] + '-' + m[2] + (m[3] ?? '')
  m = /\bCORE ULTRA ([3579]) (\d{3})(H|HX|U|V|K|KF|F|T)?\b/.exec(s)
  if (m) return 'Intel Core Ultra ' + m[1] + ' ' + m[2] + (m[3] ?? '')
  m = /\bXEON (BRONZE|GOLD|SILVER|PLATINUM) (\d{4})(Y|R|P|H)?\b/.exec(s)
  if (m) return 'Intel Xeon ' + m[1] + ' ' + m[2] + (m[3] ?? '')
  return 'Unknown'
}

function gpuLabel(name: string) {
  const s = name
    .toUpperCase()
    .replace(/\((R|TM)\)/g, '')
    .replace(/\s+/g, ' ')
  let m = /\b(RTX|GTX) ?(A?\d{3,4})( TI SUPER| TI| SUPER| ADA)?( LAPTOP)?\b/.exec(s)
  if (m) return 'NVIDIA ' + m[1] + ' ' + m[2] + (m[3] ?? '') + (m[4] ?? '')
  m = /\bNVIDIA (A10|A40|A100|B100|B200|H100|H200|L4|L40S|T4|V100)\b/.exec(s)
  if (m) return 'NVIDIA ' + m[1]
  m = /\bRX ?(\d{3,4})( XT| XTX| GRE| M)?\b/.exec(s)
  if (m) return 'AMD Radeon RX ' + m[1] + (m[2] ?? '')
  m = /\bARC ([AB]\d{3})(M)?\b/.exec(s)
  if (m) return 'Intel Arc ' + m[1] + (m[2] ?? '')
  return s.includes('APPLE M') ? cpuLabel(s) : 'Unknown'
}

export const validCpu = (s: string) => s === cpuLabel(s)
export const validGpu = (s: string) => s === 'Mixed' || s === gpuLabel(s)
export const versionFormat = /^\d{1,3}\.\d{1,3}(?:\.\d{1,3})?$/

function common<T>(values: T[]) {
  return new Set(values).size === 1 ? values[0] : null
}

export function publicHardware(h: Hardware) {
  const { gpus } = h
  const memory = gpus.length ? (common(gpus.map((g) => g.memory)) ?? 'mixed') : 'none'
  const driver = common(gpus.map((g) => g.driver ?? null))
  const dedicated = memory === 'dedicated' && gpus.every((g) => g.vramGB !== null)
  return {
    os: h.os,
    arch: h.arch,
    cpu: cpuLabel(h.cpu),
    cores: h.cores,
    ramGB: h.ramGB === null ? null : Math.round(h.ramGB),
    gpu: gpus.length ? (common(gpus.map((g) => gpuLabel(g.name))) ?? 'Mixed') : null,
    gpuCount: gpus.length,
    memory,
    unified: memory === 'unified',
    vramGB: dedicated ? Math.round(gpus.reduce((sum, g) => sum + (g.vramGB ?? 0), 0)) : null,
    driver: driver && versionFormat.test(driver) ? driver : null,
  }
}

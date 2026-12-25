import type { Hardware } from './contracts.ts'

// Reduced client hints only. Never keep raw user agents, adapter IDs or device identifiers.
interface Hints {
  platform?: string
  mobile?: boolean
  getHighEntropyValues?: (
    names: string[],
  ) => Promise<{ architecture?: string; bitness?: string; model?: string }>
}
export interface WebSignals {
  userAgent?: string
  hardwareConcurrency?: number
  deviceMemory?: number
  userAgentData?: Hints
  gpu?: {
    requestAdapter: () => Promise<{
      info?: {
        description?: string
        vendor?: string
        architecture?: string
        isFallbackAdapter?: boolean
      }
    } | null>
  }
}
export function platform(value: string) {
  if (/iPad/i.test(value)) return 'iPadOS'
  if (/HarmonyOS/i.test(value)) return 'HarmonyOS'
  if (/iPhone|iPod|\biOS\b/i.test(value)) return 'iOS'
  if (/Android/i.test(value)) return 'Android'
  if (/CrOS|Chrome ?OS/i.test(value)) return 'ChromeOS'
  if (/Windows/i.test(value)) return 'Windows'
  if (/Macintosh|Mac OS|macOS/i.test(value)) return 'macOS'
  if (/Linux/i.test(value)) return 'Linux'
  return 'unknown'
}
const clean = (s?: string) =>
  typeof s === 'string'
    ? s
        .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 150)
    : ''
function renderer() {
  const gl = document
    .createElement('canvas')
    .getContext('webgl', { failIfMajorPerformanceCaveat: true })
  if (!gl) return ''
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return ext ? clean(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
async function bounded<T>(read: () => Promise<T> | T) {
  let timeout: number | ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      Promise.resolve().then(read),
      new Promise<undefined>((resolve) => {
        timeout = setTimeout(resolve, 2200)
      }),
    ])
  } catch {
    return undefined
  } finally {
    clearTimeout(timeout)
  }
}
export async function browserScan(n: WebSignals = navigator as WebSignals, readGL = renderer) {
  const ua = await bounded(() => n.userAgentData)
  const [hint, adapter, logical, bucket, agent, platformHint, mobile] = await Promise.all([
    bounded(() => ua?.getHighEntropyValues?.(['architecture', 'bitness', 'model'])),
    bounded(async () => (await n.gpu?.requestAdapter())?.info),
    bounded(() => n.hardwareConcurrency),
    bounded(() => n.deviceMemory),
    bounded(() => n.userAgent),
    bounded(() => ua?.platform),
    bounded(() => ua?.mobile),
  ])
  const hintedOS = platform(clean(platformHint))
  const fallback = platform(agent || '')
  const candidate = hintedOS === 'unknown' ? fallback : hintedOS
  // A mobile hint without a reliable OS cannot authorize a desktop throughput estimate.
  const os =
    mobile === true && !['Android', 'iOS', 'iPadOS', 'HarmonyOS'].includes(candidate)
      ? 'Mobile'
      : candidate
  const family = hint?.architecture
  const arch =
    hint?.bitness === '64'
      ? family === 'x86'
        ? 'x64'
        : family === 'arm'
          ? 'arm64'
          : 'unknown'
      : hint?.bitness === '32' && (family === 'x86' || family === 'arm')
        ? family
        : 'unknown'
  const threads =
    logical && Number.isSafeInteger(logical) && logical > 0 && logical <= 65536 ? logical : null
  const ramHint = bucket && Number.isFinite(bucket) && bucket >= 0.1 && bucket <= 1024 ? bucket : null
  const webgpu = clean(adapter?.description)
  const gl = webgpu ? '' : clean(await bounded(readGL))
  const label =
    webgpu || gl || [clean(adapter?.vendor), clean(adapter?.architecture)].filter(Boolean).join(' ')
  const software =
    Boolean(adapter?.isFallbackAdapter && !gl) ||
    /swiftshader|llvmpipe|lavapipe|software|basic render|softpipe/i.test(label)
  const hardware: Hardware = {
    os,
    arch,
    threads,
    cores: null,
    cpu: 'Unknown',
    ramGB: null,
    freeRamGB: null,
    diskGB: null,
    gpus:
      label && !software
        ? [{ name: label, vramGB: null, freeGB: null, memory: 'unknown', bandwidthGBs: null }]
        : [],
    backend: 'CPU',
    bandwidthGBs: null,
    watts: null,
  }
  return {
    hardware,
    ramHint,
    model: clean(hint?.model),
    api: gl ? 'WebGL' : label ? 'WebGPU' : '',
    software,
  }
}
export type BrowserScan = Awaited<ReturnType<typeof browserScan>>

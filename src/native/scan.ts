import os from 'node:os'
import { readFileSync } from 'node:fs'
import { readFile, readdir, statfs } from 'node:fs/promises'
import { dirname, isAbsolute } from 'node:path'
import type { GPU, Hardware, Backend } from '../contracts.ts'
import { executable, GiB, probe, quantity } from './platform.ts'

const textFile = (name: string) =>
  readFile(name, 'utf8').then(
    (s) => s.trim(),
    () => '',
  )
const directory = (name: string) => readdir(name).catch(() => [] as string[])
const maximum = (xs: number[]) => (xs.length ? Math.max(...xs) : null)

function blankGPU(name: string): GPU {
  return {
    name,
    memory: 'unknown',
    vramGB: null,
    freeGB: null,
    driver: null,
    temperatureC: null,
    clockMHz: null,
    watts: null,
    bandwidthGBs: null,
  }
}

export function parseNvidia(output: string): GPU[] {
  return output.split(/\r?\n/).flatMap((row) => {
    const fields = row.split(',').map((x) => x.trim())
    if (fields.length !== 8 || !fields[0] || !/nvidia|geforce|quadro|tesla|titan/i.test(fields[0]))
      return []
    const [name, total, free, driver, temp, power, clock, utilization] = fields
    const size = quantity(total)
    const available = quantity(free)
    // NVIDIA's integrated SoCs expose shared system memory.
    const unified = /\b(?:tegra|orin|gb10|thor)\b/i.test(name)
    const gpu = blankGPU(name)
    if (unified) gpu.memory = 'unified'
    else if (size) {
      gpu.memory = 'dedicated'
      gpu.vramGB = size / 1024
      gpu.freeGB = available !== null && available <= size ? available / 1024 : null
    }
    gpu.driver = /^[\d.]+$/.test(driver) ? driver : null
    gpu.temperatureC = quantity(temp)
    gpu.watts = quantity(power)
    gpu.clockMHz = quantity(clock)
    const busy = quantity(utilization)
    gpu.utilizationPct = busy !== null && busy <= 100 ? busy : null
    return [gpu]
  })
}

export const nvidia = async (signal?: AbortSignal) => {
  const basic = 'name,memory.total,memory.free,driver_version'
  const detail = ',temperature.gpu,power.draw,clocks.current.graphics,utilization.gpu'
  const get = (fields: string) =>
    probe('nvidia-smi', ['--query-gpu=' + fields, '--format=csv,noheader,nounits'], signal)
  const data = await get(basic + detail)
  if (data) return parseNvidia(data)
  return parseNvidia(
    (await get(basic))
      .split('\n')
      .map((s) => s + ',,,,')
      .join('\n'),
  )
}

// The planner budgets all cards for one vendor. A partial mask, MIG partition
// or prohibited compute mode cannot justify using that whole inventory.
export function cudaInventory(output: string, count: number, mask?: string) {
  const rows = output.trim().split(/\r?\n/)
  if (!count || rows.length !== count) return false
  const indices = new Set<string>()
  for (const row of rows) {
    const fields = row.split(',').map((value) => value.trim())
    const [index, capability, mode, mig] = fields
    if (
      (fields.length !== 2 && fields.length !== 4) ||
      !/^\d+$/.test(index) ||
      !/^[1-9]\d*\.\d+$/.test(capability) ||
      (mode !== undefined && !/^(?:Default|Exclusive_Process|Exclusive Process)$/i.test(mode)) ||
      (mig !== undefined && !/^(?:Disabled|\[?N\/A\]?|\[Not Supported\])$/i.test(mig))
    )
      return false
    indices.add(index)
  }
  if (indices.size !== count) return false
  if (mask === undefined) return true
  const visible = mask.split(',')
  return visible.length === count && visible.every((index) => indices.delete(index))
}

async function canPlanCuda(count: number) {
  const query = (fields: string) =>
    probe('nvidia-smi', ['--query-gpu=' + fields, '--format=csv,noheader,nounits'])
  const output =
    (await query('index,compute_cap,compute_mode,mig.mode.current')) ||
    (await query('index,compute_cap'))
  return cudaInventory(output, count, process.env.CUDA_VISIBLE_DEVICES)
}

export function parseLinuxCPU(text: string, status = '') {
  const mask = status.match(/^Cpus_allowed_list:[ \t]*([\d,-]+)$/m)?.[1]
  const ranges = mask?.split(',').map((pair) => pair.split('-').map(Number))
  const cores = new Set<string>()
  let topology = true
  let flags: string[] | undefined
  let threads = 0
  let clockMHz: number | null = null
  let model: string | undefined
  const blocks = text
    .trim()
    .split(/\n\s*\n/)
    .filter((block) => /^(?:processor|physical id|flags|Features)[ \t]*:/m.test(block))
  for (const block of blocks) {
    const cpu = block.match(/^processor[ \t]*:[ \t]*(\d+)/m)?.[1]
    if (ranges && !ranges.some(([lo, hi = lo]) => Number(cpu) >= lo && Number(cpu) <= hi)) continue
    if (cpu !== undefined) threads++
    model ??= block.match(/^model name[ \t]*:[ \t]*([^\n]+)/m)?.[1]?.trim()
    const mhz = quantity(block.match(/^cpu MHz[ \t]*:[ \t]*([\d.]+)/m)?.[1])
    if (mhz) clockMHz = Math.max(clockMHz ?? 0, Math.round(mhz))
    const socket = block.match(/^physical id\s*:\s*(\d+)/m)?.[1]
    const id = block.match(/^core id\s*:\s*(\d+)/m)?.[1]
    if (socket && id) cores.add(socket + '/' + id)
    else topology = false
    const line = block.match(/^(?:flags|Features)[ \t]*:[ \t]*([^\n]+)/m)?.[1]
    if (line) {
      const set = new Set(line.trim().split(/\s+/).filter(Boolean))
      flags = flags ? flags.filter((f) => set.has(f)) : [...set]
    } else if (cpu !== undefined) flags = []
  }
  return {
    cores: topology && cores.size ? cores.size : null,
    instructions: flags ?? [],
    threads: threads || null,
    clockMHz,
    model,
  }
}

async function sensor(device: string) {
  const nodes = await directory(device + '/hwmon')
  for (const node of nodes) {
    const base = device + '/hwmon/' + node + '/'
    const temp = quantity(await textFile(base + 'temp1_input'))
    const watts = quantity(await textFile(base + 'power1_average'))
    return {
      temperatureC: temp !== null ? temp / 1e3 : null,
      watts: watts !== null ? watts / 1e6 : null,
    }
  }
  return {}
}

// PCI addresses are used only for a local join. Strip them from the report.
export function pciDisplays(output: string) {
  const results = new Map<string, { name: string; vendor: string }>()
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(
      /^([0-9a-f:.]+) .*?\[03(?:00|02|80)\]: (.+?) \[(1002|8086|10de):[0-9a-f]{4}\]/i,
    )
    if (match) results.set(match[1], { name: match[2], vendor: '0x' + match[3].toLowerCase() })
  }
  return results
}

export function apiCandidates(vulkan: string, sycl: string): Backend[] {
  const found: Backend[] = []
  if (/deviceType\s*=\s*(?:PHYSICAL_DEVICE_TYPE_)?(?:DISCRETE|INTEGRATED)_GPU/i.test(vulkan))
    found.push('Vulkan')
  if (/\[(?:level_zero|opencl):gpu(?::\d+)?\]/i.test(sycl)) found.push('SYCL')
  return found
}

export function rocAgents(rocInfo: string) {
  return rocInfo.split(/^[ \t]*Agent[ \t]+\d+[ \t]*\r?$/im).flatMap((record) => {
    if (!/^[ \t]*Name:[ \t]+gfx[0-9][a-z0-9]*[ \t]*\r?$/im.test(record)) return []
    const name = record.match(/^[ \t]*Marketing Name:[ \t]*([^\r\n]+)/im)?.[1]?.trim()
    return [name || null]
  })
}

function integrated(name: string) {
  return (
    /Intel.*(?:\bU?HD Graphics\b|Iris|integrated)|Adreno/i.test(name) ||
    /\b(?:renoir|phoenix|rembrandt|raven|cezanne|raphael|strix (?:point|halo)|mendocino|granite ridge)\b/i.test(
      name,
    ) ||
    /radeon(?:\(tm\))? (?:graphics|(?:6[168]0|7[468]0|8[12469]0)m\b|(?:pro )?80[56]0s\b|(?:rx )?vega \d+ graphics)/i.test(
      name,
    )
  )
}

export function amdMemory(name: string): GPU['memory'] {
  if (integrated(name)) return 'shared'
  if (/\bMI300A\b/i.test(name)) return 'unified'
  if (/radeon (?:pro [vw]?\d|rx \d{3,4})|instinct mi\d+x?\b|navi \d+/i.test(name)) return 'dedicated'
  return 'unknown'
}

async function linuxCards(smi: GPU[], agents: (string | null)[]) {
  const devices = (await directory('/sys/class/drm')).filter((x) => /^card\d+$/.test(x))
  const list: GPU[] = [...smi]
  const displays = pciDisplays(await probe('lspci', ['-D', '-nn']))
  for (const card of devices) {
    const path = '/sys/class/drm/' + card + '/device'
    const vendor = await textFile(path + '/vendor')
    if (!vendor || (vendor === '0x10de' && smi.length)) continue
    const uevent = await textFile(path + '/uevent')
    const pci = uevent.match(/^PCI_SLOT_NAME=([0-9a-f:.]+)$/im)?.[1]
    const label = pci ? displays.get(pci)?.name : undefined
    if (pci) displays.delete(pci)
    const id = await textFile(path + '/device')
    const brand = (
      { '0x1002': 'AMD', '0x8086': 'Intel', '0x10de': 'NVIDIA' } as Record<string, string>
    )[vendor]
    if (!brand) continue
    const gpu = blankGPU(label || brand + ' ' + id)
    const driver = uevent.match(/^DRIVER=([\w_-]+)$/m)?.[1]
    if (driver) gpu.driver = (await textFile('/sys/module/' + driver + '/version')) || null
    Object.assign(gpu, await sensor(path))
    // AMD APUs have a VRAM aperture carved from RAM. Only use a dedicated
    // budget when its discrete product line can actually be identified.
    if (vendor === '0x1002') {
      if (!label && devices.length === 1 && agents.length === 1 && agents[0]) gpu.name = agents[0]
      const total = quantity(await textFile(path + '/mem_info_vram_total'))
      const used = quantity(await textFile(path + '/mem_info_vram_used'))
      gpu.memory = amdMemory(gpu.name)
      if (total && gpu.memory === 'dedicated') {
        gpu.vramGB = total / GiB
        gpu.freeGB = used !== null && used <= total ? (total - used) / GiB : null
      }
    }
    if (vendor === '0x8086' && integrated(gpu.name)) gpu.memory = 'shared'
    list.push(gpu)
  }
  for (const { vendor, name } of displays.values()) {
    if (vendor === '0x10de' && smi.length) continue
    list.push(blankGPU(name))
  }
  return list
}

function records(value: string): Record<string, unknown>[] {
  try {
    const raw: unknown = JSON.parse(value)
    return (Array.isArray(raw) ? raw : [raw]).filter((x) => x && typeof x === 'object')
  } catch {
    return []
  }
}

export function appleInventory(output: string, silicon: boolean) {
  const items = records(output)[0]?.SPDisplaysDataType
  if (!Array.isArray(items)) return { gpus: [] as GPU[], metal: false }
  const gpus: GPU[] = []
  let metal = true
  for (const item of items) {
    const name = item?.sppci_model || item?.spdisplays_chipset_model || item?._name
    if (typeof name !== 'string' || !name.trim()) continue
    const gpu = blankGPU(name)
    const dedicated = String(item.spdisplays_vram || item._spdisplays_vram || '').match(
      /^(\d+) (GB|MB)$/,
    )
    if (silicon && /^Apple [MA]\d+/i.test(name)) gpu.memory = 'unified'
    else if (item.spdisplays_vram_shared || /Intel.*(iris|hd|graphics)/i.test(name))
      gpu.memory = 'shared'
    else if (dedicated && Number(dedicated[1]) > 0) {
      gpu.memory = 'dedicated'
      gpu.vramGB = Number(dedicated[1]) / (dedicated[2] === 'MB' ? 1024 : 1)
    }
    const evidence = [
      item.spdisplays_metal,
      item.spdisplays_metalfamily,
      item.spdisplays_mtlgpufamilysupport,
    ].filter((v): v is string => typeof v === 'string')
    if (
      !evidence.some((v) =>
        /^(?:spdisplays_)?(?:supported|metal\s*\d+|mtlgpufamily(?:mac|apple)\d+)$/i.test(v),
      ) ||
      evidence.some((v) => /unsupported|not[ _]?supported/i.test(v))
    )
      metal = false
    gpus.push(gpu)
  }
  return { gpus, metal: gpus.length > 0 && metal }
}

export function parseApple(output: string, silicon: boolean) {
  return appleInventory(output, silicon).gpus
}

export function parseWindows(output: string, smi: GPU[]) {
  const list: GPU[] = [...smi]
  let cores = 0
  let arm64 = false
  for (const x of records(output)) {
    if ('NumberOfCores' in x) {
      if (x.Architecture === 12) arm64 = true
      if (
        typeof x.NumberOfCores === 'number' &&
        Number.isInteger(x.NumberOfCores) &&
        x.NumberOfCores > 0
      )
        cores += x.NumberOfCores
      else cores = NaN
    } else if (typeof x.Name === 'string' && x.Name && !(smi.length && /NVIDIA/i.test(x.Name))) {
      const gpu = blankGPU(x.Name)
      if (integrated(x.Name)) gpu.memory = 'shared'
      if (typeof x.DriverVersion === 'string' && x.DriverVersion) gpu.driver = x.DriverVersion
      // Win32_VideoController.AdapterRAM is uint32 and can wrap at 4 GiB.
      list.push(gpu)
    }
  }
  return { gpus: list, cores: cores || null, arm64 }
}

function counter(path: string) {
  try {
    return readFileSync(path, 'utf8').trim()
  } catch {
    return ''
  }
}

// libuv can report only the leaf group. A sibling sharing a limited parent
// can exhaust its budget even when the leaf itself has no explicit limit.
export function cgroupMemory(read: (path: string) => string) {
  const group = read('/proc/self/cgroup').match(/^0::\/(.*)$/m)?.[1]
  if (group === undefined) return []
  const parts = group.split('/').filter(Boolean)
  if (parts.length > 64 || parts.some((p) => p === '.' || p === '..')) return []
  const limits: { total: number; used: number | null }[] = []
  for (let i = parts.length; i >= 0; i--) {
    const root = ['/sys/fs/cgroup', ...parts.slice(0, i)].join('/')
    const total = quantity(read(root + '/memory.max'))
    if (total !== null && Number.isSafeInteger(total))
      limits.push({ total, used: quantity(read(root + '/memory.current')) })
  }
  return limits
}

export function memoryBudget(
  host: number,
  limit: number,
  available: number,
  groups: ReturnType<typeof cgroupMemory>,
) {
  let total = limit > 0 ? Math.min(limit, host) : host
  let free = available
  for (const group of groups) {
    total = Math.min(total, group.total)
    if (group.used !== null) free = Math.min(free, Math.max(0, group.total - group.used))
  }
  return {
    ramGB: total > 0 && Number.isFinite(total) ? total / GiB : null,
    freeRamGB: Number.isFinite(free) && free >= 0 ? Math.min(total, free) / GiB : null,
  }
}

export function memory() {
  return memoryBudget(
    os.totalmem(),
    process.constrainedMemory(),
    process.availableMemory(),
    process.platform === 'linux' ? cgroupMemory(counter) : [],
  )
}

export async function diskSpace() {
  // This is a client filesystem estimate. Daemons may have another model directory.
  let root = process.env.OLLAMA_MODELS || os.homedir()
  if (!isAbsolute(root) || /^[\\/]{2}/.test(root)) return null
  while (true) {
    try {
      const fs = await statfs(root)
      return fs.bavail >= 0 ? (fs.bavail * fs.bsize) / GiB : null
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT' || dirname(root) === root) return null
      root = dirname(root)
    }
  }
}

async function linuxCPUtemp() {
  const temps: number[] = []
  for (const item of await directory('/sys/class/hwmon')) {
    const root = '/sys/class/hwmon/' + item + '/'
    if (!['coretemp', 'k10temp', 'cpu_thermal'].includes(await textFile(root + 'name'))) continue
    const t = quantity(await textFile(root + 'temp1_input'))
    if (t !== null) temps.push(t / 1e3)
  }
  return maximum(temps)
}

export async function scan(): Promise<Hardware> {
  const cpus = os.cpus()
  const mac = process.platform === 'darwin'
  const win = process.platform === 'win32'
  const linux = process.platform === 'linux'
  const engineNames = [
    'ollama',
    'llama-bench',
    'llama-server',
    'llama-cli',
    'mlx_lm.generate',
    'lms',
    'jan',
  ]
  const [diskGB, engines, smi, roc, display, winRecords, cpuTemp, metalCPU, vulkan, sycl] =
    await Promise.all([
      diskSpace(),
      Promise.all(engineNames.map(async (name) => ((await executable(name)) ? name : null))),
      !mac ? nvidia() : [],
      linux ? probe('rocminfo', []) : '',
      mac ? probe('system_profiler', ['SPDisplaysDataType', '-json']) : '',
      win
        ? probe('powershell', [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; $a = @(Get-CimInstance Win32_Processor | Select-Object NumberOfCores,Architecture) + @(Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion); ConvertTo-Json -Compress -InputObject $a',
          ])
        : '',
      linux ? linuxCPUtemp() : null,
      mac ? probe('sysctl', ['-n', 'hw.optional.arm64']) : '',
      linux || win ? probe('vulkaninfo', ['--summary']) : '',
      linux || win ? probe('sycl-ls', []) : '',
    ])
  const silicon = mac && (process.arch === 'arm64' || metalCPU === '1')
  const backends: Backend[] = ['CPU']
  const instructions: string[] = []
  let cores: number | null = null
  let gpus: GPU[] = smi
  let arch: string = silicon ? 'arm64' : process.arch
  let threads = cpus.length || null
  let clockMHz = maximum(cpus.map((cpu) => cpu.speed).filter((speed) => speed > 0))
  let cpuName = cpus[0]?.model.trim() || 'unknown'
  if (linux) {
    const cpu = parseLinuxCPU(await textFile('/proc/cpuinfo'), await textFile('/proc/self/status'))
    cores = cpu.cores
    threads = cpu.threads ?? (threads && Math.min(threads, os.availableParallelism()))
    cpuName = cpu.model || cpuName
    clockMHz = cpu.clockMHz ?? clockMHz
    instructions.push(...cpu.instructions)
    const agents = rocAgents(roc)
    gpus = await linuxCards(smi, agents)
    const amd = gpus.filter((gpu) => /AMD|Radeon|Instinct|Navi/i.test(gpu.name))
    if (
      amd.length &&
      agents.length === amd.length &&
      process.env.ROCR_VISIBLE_DEVICES === undefined &&
      process.env.HIP_VISIBLE_DEVICES === undefined &&
      process.env.GPU_DEVICE_ORDINAL === undefined &&
      process.env.CUDA_VISIBLE_DEVICES === undefined
    )
      backends.push('ROCm')
  } else if (mac) {
    cores = quantity(await probe('sysctl', ['-n', 'hw.physicalcpu']))
    const flags = await probe('sysctl', ['-n', 'machdep.cpu.features'])
    if (flags) instructions.push(...flags.split(/\s+/))
    const apple = appleInventory(display, silicon)
    gpus = apple.gpus
    if (apple.metal) backends.push('Metal')
  } else if (win) {
    const w = parseWindows(winRecords, smi)
    gpus = w.gpus
    cores = w.cores
    if (w.arm64) arch = 'arm64'
  }
  if (smi.length && (await canPlanCuda(smi.length))) backends.push('CUDA')
  const backend = backends.at(-1) || 'CPU'
  // Runtime visibility alone is insufficient to pick a model executor.
  backends.push(...apiCandidates(vulkan, sycl))
  return {
    os: mac ? 'macOS' : win ? 'Windows' : linux ? 'Linux' : os.type(),
    arch,
    cpu: cpuName,
    cores,
    threads,
    instructions,
    clockMHz,
    temperatureC: cpuTemp,
    ...memory(),
    diskGB,
    gpus,
    backends,
    backend,
    engines: engines.filter((x): x is string => x !== null),
    bandwidthGBs: null,
    watts: null,
  }
}

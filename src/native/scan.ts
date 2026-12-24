import os from 'node:os'
import { readFile, readdir, statfs } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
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
    const unified = /tegra|orin|gb10|thor/i.test(name)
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
    gpu.utilizationPct = quantity(utilization)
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

export function parseLinuxCPU(text: string) {
  const cores = new Set<string>()
  const blocks = text.trim().split(/\n\s*\n/)
  for (const block of blocks) {
    const socket = block.match(/^physical id\s*:\s*(\d+)/m)?.[1]
    const id = block.match(/^core id\s*:\s*(\d+)/m)?.[1]
    if (socket && id) cores.add(socket + '/' + id)
  }
  const flags = text.match(/^(?:flags|Features)\s*:\s*([^\n]+)/m)?.[1]
  return { cores: cores.size || null, instructions: flags?.trim().split(/\s+/) || [] }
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

async function linuxCards(smi: GPU[], rocInfo: string) {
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
      if (!label && devices.length === 1) {
        const name = rocInfo.match(/Marketing Name:[ \t]*([^\r\n]+)/i)?.[1]
        if (name) gpu.name = name.trim()
      }
      const total = quantity(await textFile(path + '/mem_info_vram_total'))
      const used = quantity(await textFile(path + '/mem_info_vram_used'))
      const apu =
        /renoir|phoenix|rembrandt|raven|cezanne|raphael|strix|mendocino|granite ridge/i.test(
          gpu.name,
        )
      if (apu) gpu.memory = 'shared'
      else if (total && /radeon (?:pro |rx )|instinct|navi \d+/i.test(gpu.name)) {
        gpu.memory = 'dedicated'
        gpu.vramGB = total / GiB
        gpu.freeGB = used !== null && used <= total ? (total - used) / GiB : null
      }
    }
    if (vendor === '0x8086' && /UHD|Iris|integrated/i.test(gpu.name)) gpu.memory = 'shared'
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

export function parseApple(output: string, silicon: boolean) {
  const items = records(output)[0]?.SPDisplaysDataType
  if (!Array.isArray(items)) return []
  return items.flatMap((item) => {
    const name = item?.sppci_model || item?._name
    if (typeof name !== 'string') return []
    const gpu = blankGPU(name)
    const dedicated = String(item.spdisplays_vram || '').match(/^(\d+) (GB|MB)$/)
    if (silicon && /^Apple M/i.test(name)) gpu.memory = 'unified'
    else if (item.spdisplays_vram_shared || /Intel.*(iris|hd|graphics)/i.test(name))
      gpu.memory = 'shared'
    else if (dedicated) {
      gpu.memory = 'dedicated'
      gpu.vramGB = Number(dedicated[1]) / (dedicated[2] === 'MB' ? 1024 : 1)
    }
    return [gpu]
  })
}

export function parseWindows(output: string, smi: GPU[]) {
  const list: GPU[] = [...smi]
  let cores = 0
  for (const x of records(output)) {
    if (typeof x.NumberOfCores === 'number' && x.NumberOfCores > 0) cores += x.NumberOfCores
    else if (typeof x.Name === 'string' && x.Name && !(smi.length && /NVIDIA/i.test(x.Name))) {
      const gpu = blankGPU(x.Name)
      if (/Intel.*(UHD|Iris)|AMD Radeon\(TM\) Graphics/i.test(x.Name)) gpu.memory = 'shared'
      if (typeof x.DriverVersion === 'string') gpu.driver = x.DriverVersion
      // Win32_VideoController.AdapterRAM is uint32 and can wrap at 4 GiB.
      list.push(gpu)
    }
  }
  return { gpus: list, cores: cores || null }
}

export function memory() {
  const limit = process.constrainedMemory()
  const total = limit ? Math.min(limit, os.totalmem()) : os.totalmem()
  const free = process.availableMemory()
  return {
    ramGB: total ? total / GiB : null,
    freeRamGB: Number.isFinite(free) && free >= 0 ? Math.min(total, free) / GiB : null,
  }
}

export async function diskSpace() {
  // This is a client filesystem estimate. Daemons may have another model directory.
  let root = process.env.OLLAMA_MODELS || os.homedir()
  if (!isAbsolute(root) || root.startsWith('\\\\')) return null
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
            '$a = @(Get-CimInstance Win32_Processor | Select-Object NumberOfCores) + @(Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion); ConvertTo-Json -Compress -InputObject $a',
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
  if (linux) {
    const cpu = parseLinuxCPU(await textFile('/proc/cpuinfo'))
    cores = cpu.cores
    instructions.push(...cpu.instructions)
    gpus = await linuxCards(smi, roc)
    if (/Name:\s*gfx\d/i.test(roc)) backends.push('ROCm')
  } else if (mac) {
    cores = quantity(await probe('sysctl', ['-n', 'hw.physicalcpu']))
    const flags = await probe('sysctl', ['-n', 'machdep.cpu.features'])
    if (flags) instructions.push(...flags.split(/\s+/))
    gpus = parseApple(display, silicon)
    if (
      gpus.length &&
      /"spdisplays_metal(?:family)?"\s*:\s*"(?![^"]*(?:unsupported|not_supported))[^"]+"/i.test(
        display,
      )
    )
      backends.push('Metal')
  } else if (win) {
    const w = parseWindows(winRecords, smi)
    gpus = w.gpus
    cores = w.cores
  }
  if (
    smi.length &&
    /^\d+\.\d+/m.test(
      await probe('nvidia-smi', ['--query-gpu=compute_cap', '--format=csv,noheader']),
    )
  )
    backends.push('CUDA')
  const backend = backends.at(-1) || 'CPU'
  // Runtime visibility alone is insufficient to pick a model executor.
  backends.push(...apiCandidates(vulkan, sycl))
  return {
    os: mac ? 'macOS' : win ? 'Windows' : linux ? 'Linux' : os.type(),
    arch: silicon ? 'arm64' : process.arch,
    cpu: cpus[0]?.model.trim() || 'unknown',
    cores,
    threads: cpus.length || null,
    instructions,
    clockMHz: maximum(cpus.map((cpu) => cpu.speed).filter((speed) => speed > 0)),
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

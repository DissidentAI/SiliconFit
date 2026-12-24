import { test } from 'node:test'
import assert from 'node:assert/strict'
import { profile } from '../src/profile.ts'
import {
  amdMemory,
  apiCandidates,
  appleInventory,
  cgroupMemory,
  cudaInventory,
  memoryBudget,
  pciDisplays,
  parseApple,
  parseLinuxCPU,
  parseNvidia,
  parseWindows,
  rocAgents,
  scan,
} from '../src/native/scan.ts'
import { executable, GiB, toolEnvironment } from '../src/native/platform.ts'

test('live host scan is importable, unsigned fields remain unknown', async () => {
  const h = await scan()
  assert.deepEqual(profile.parse(h), h)
  assert.ok(h.backends?.includes('CPU'))
  assert.ok(h.freeRamGB === null || h.ramGB === null || h.freeRamGB <= h.ramGB)
  assert.equal(h.watts, null)
  assert.equal(h.bandwidthGBs, null)
  for (const key of ['hostname', 'id', 'ip', 'serial', 'username', 'home']) assert.ok(!(key in h))
})

test('NVIDIA multiple devices, unknown sensors and inconsistent counters', () => {
  const cards = parseNvidia(
    [
      'NVIDIA GeForce RTX 4070, 12288, 10240, 560.14, 47, 80.0, 850, 58',
      'NVIDIA GeForce RTX 4060, 8192, 9500, 560.14, [N/A], N/A, N/A, N/A',
      'NVIDIA GB10, 102400, 90000, 575, 42, [N/A], 1200, 37',
    ].join('\n'),
  )
  assert.equal(cards.length, 3)
  assert.equal(cards[0].memory, 'dedicated')
  assert.equal(cards[0].vramGB, 12)
  assert.equal(cards[0].freeGB, 10)
  assert.equal(cards[0].watts, 80)
  assert.equal(cards[0].utilizationPct, 58)
  assert.equal(cards[1].watts, null)
  assert.equal(cards[1].freeGB, null)
  assert.equal(cards[1].temperatureC, null)
  assert.equal(cards[2].memory, 'unified')
  assert.equal(cards[2].vramGB, null)
  assert.deepEqual(parseNvidia('NVIDIA-SMI failed to communicate with driver.'), [])
})

test('Apple unified and Intel shared memory never appear as dedicated VRAM', () => {
  const m = parseApple(
    JSON.stringify({
      SPDisplaysDataType: [{ sppci_model: 'Apple M3 Pro', spdisplays_vram: '18 GB' }],
    }),
    true,
  )
  assert.equal(m[0].memory, 'unified')
  assert.equal(m[0].vramGB, null)
  const g = parseApple(
    JSON.stringify({
      SPDisplaysDataType: [
        { sppci_model: 'Intel Iris', spdisplays_vram_shared: '1536 MB' },
        { sppci_model: 'AMD Radeon Pro 560', spdisplays_vram: '4096 MB' },
      ],
    }),
    false,
  )
  assert.equal(g[0].memory, 'shared')
  assert.equal(g[1].vramGB, 4)
  assert.deepEqual(parseApple('Permission denied', true), [])
})

test('Windows CIM does not surface 32-bit AdapterRAM as a valid capacity', () => {
  const { gpus, cores } = parseWindows(
    JSON.stringify([
      { NumberOfCores: 12 },
      { NumberOfCores: 12 },
      { Name: 'AMD Radeon RX 7800 XT', AdapterRAM: 4294967295, DriverVersion: '31.0.14' },
      { Name: 'Intel UHD Graphics', AdapterRAM: 1024 },
    ]),
    [],
  )
  assert.equal(gpus[0].driver, '31.0.14')
  assert.equal(gpus[0].vramGB, null)
  assert.equal(gpus[1].memory, 'shared')
  assert.equal(cores, 24)
})

test('SMT threads share physical core IDs, sockets remain distinct', () => {
  const cpu = parseLinuxCPU(
    'physical id : 0\ncore id : 0\nflags : sse3 avx2\n\nphysical id : 0\ncore id : 0\n\nphysical id : 1\ncore id : 0',
  )
  assert.equal(cpu.cores, 2)
  assert.deepEqual(cpu.instructions, ['sse3', 'avx2'])
  assert.deepEqual(parseLinuxCPU('Features : fp asimd'), {
    cores: null,
    instructions: ['fp', 'asimd'],
    clockMHz: null,
    threads: null,
    model: undefined,
  })
})

test('system probes only resolve fixed executable names', async () => {
  assert.equal(await executable('/tmp/suspicious'), null)
  assert.equal(await executable('x && env'), null)
})

test('driverless PCI graphics are visible without records from non-display devices', () => {
  const cards = pciDisplays(
    [
      '0000:01:00.0 VGA compatible controller [0300]: AMD/ATI Navi 31 [Radeon RX 7900 XTX] [1002:744c] (rev c8)',
      '0000:01:00.1 Audio device [0403]: AMD Navi [1002:ab30]',
      '0000:05:00.0 3D controller [0302]: NVIDIA Corporation GP104 [10de:1bb0] (rev a1)',
    ].join('\n'),
  )
  assert.equal(cards.size, 2)
  assert.deepEqual(cards.get('0000:01:00.0'), {
    name: 'AMD/ATI Navi 31 [Radeon RX 7900 XTX]',
    vendor: '0x1002',
  })
  assert.deepEqual(apiCandidates('deviceType = PHYSICAL_DEVICE_TYPE_CPU', '[opencl:cpu:0]'), [])
  assert.deepEqual(
    apiCandidates('deviceType = PHYSICAL_DEVICE_TYPE_DISCRETE_GPU', '[level_zero:gpu:0]'),
    ['Vulkan', 'SYCL'],
  )
})

test('runtime environment drops implicit llama.cpp arguments and credentials', (t) => {
  const old = process.env
  process.env = {
    ...old,
    HF_TOKEN: 'example',
    LLAMA_ARG_HF_REPO: 'example',
    CUDA_VISIBLE_DEVICES: '0',
    GPU_DEVICE_ORDINAL: '2',
    CUDA_DEVICE_ORDER: 'PCI_BUS_ID',
  }
  t.after(() => {
    process.env = old
  })
  const env = toolEnvironment()
  assert.equal(env.HF_TOKEN, undefined)
  assert.equal(env.LLAMA_ARG_HF_REPO, undefined)
  assert.equal(env.CUDA_VISIBLE_DEVICES, '0')
  assert.equal(env.GPU_DEVICE_ORDINAL, '2')
  assert.equal(env.CUDA_DEVICE_ORDER, 'PCI_BUS_ID')
})

test('Linux reports the CPU affinity mask and instruction intersection on heterogeneous CPUs', () => {
  const cpu = parseLinuxCPU(
    [
      'processor: 0\nphysical id: 0\ncore id: 0\nflags: sse\ncpu MHz: 5200\nmodel name: hidden',
      'processor: 1\nphysical id: 0\ncore id: 1\nflags: sse avx avx512\ncpu MHz: 3500.334\nmodel name: visible',
      'processor: 2\nphysical id: 0\ncore id: 1\nflags: sse avx avx512\ncpu MHz: 3250',
      'processor: 6\nphysical id: 1\ncore id: 1\nflags: sse avx\ncpu MHz: 3200',
    ].join('\n\n'),
    'Cpus_allowed_list:\t1-2,6\n',
  )
  assert.deepEqual(cpu, {
    cores: 2,
    threads: 3,
    instructions: ['sse', 'avx'],
    model: 'visible',
    clockMHz: 3500,
  })
  const partial = parseLinuxCPU(
    'processor: 0\nphysical id: 0\ncore id: 1\nflags: sse avx\n\nprocessor: 1',
  )
  assert.equal(partial.cores, null)
  assert.deepEqual(partial.instructions, [])
})

test('nested cgroup v2 parents cap total memory and remaining headroom independently', () => {
  const files = new Map([
    ['/proc/self/cgroup', '0::/tenants/workload/session'],
    ['/sys/fs/cgroup/tenants/workload/session/memory.max', 'max'],
    ['/sys/fs/cgroup/tenants/workload/memory.max', String(4 * GiB)],
    ['/sys/fs/cgroup/tenants/workload/memory.current', String(GiB)],
    ['/sys/fs/cgroup/tenants/memory.max', String(8 * GiB)],
    ['/sys/fs/cgroup/tenants/memory.current', String(7 * GiB)],
  ])
  const groups = () => cgroupMemory((path) => files.get(path) ?? '')
  assert.deepEqual(memoryBudget(64 * GiB, 0, 60 * GiB, groups()), { ramGB: 4, freeRamGB: 1 })
  assert.deepEqual(memoryBudget(64 * GiB, 2 * GiB, GiB / 2, groups()), { ramGB: 2, freeRamGB: 0.5 })
  files.set('/sys/fs/cgroup/tenants/memory.current', String(9 * GiB))
  assert.deepEqual(memoryBudget(64 * GiB, 0, 60 * GiB, groups()), { ramGB: 4, freeRamGB: 0 })
  files.set('/proc/self/cgroup', '0::/../../other')
  assert.deepEqual(groups(), [])
  files.set('/proc/self/cgroup', '0::/')
  files.set('/sys/fs/cgroup/memory.max', String(3 * GiB))
  files.set('/sys/fs/cgroup/memory.current', String(2 * GiB))
  assert.deepEqual(memoryBudget(64 * GiB, 0, 60 * GiB, groups()), { ramGB: 3, freeRamGB: 1 })
})

test('Apple family flags enable Metal for A-series and M-series with one memory budget', () => {
  const profile = (item: object) => appleInventory(JSON.stringify({ SPDisplaysDataType: [item] }), true)
  const m = profile({
    sppci_model: 'Apple M4 Max',
    spdisplays_mtlgpufamilysupport: 'spdisplays_metal3',
  })
  assert.equal(m.metal, true)
  assert.equal(m.gpus[0].memory, 'unified')
  const a = profile({
    sppci_model: 'Apple A18 Pro',
    spdisplays_metal: 'spdisplays_supported',
    _spdisplays_vram: '8 GB',
  })
  assert.equal(a.metal, true)
  assert.equal(a.gpus[0].memory, 'unified')
  assert.equal(a.gpus[0].vramGB, null)
  for (const value of ['unknown', 'spdisplays_not_supported', 'spdisplays_unsupported', 'no']) {
    assert.equal(profile({ sppci_model: 'Apple M2', spdisplays_metal: value }).metal, false)
  }
  assert.equal(
    profile({ sppci_model: 'Apple M2', monitor: { spdisplays_metal: 'spdisplays_supported' } }).metal,
    false,
  )
  const intel = appleInventory(
    JSON.stringify({
      SPDisplaysDataType: [
        {
          sppci_model: 'Intel UHD Graphics 630',
          _spdisplays_vram: '1536 MB',
          spdisplays_metalfamily: 'spdisplays_mtlgpufamilymac2',
        },
        {
          sppci_model: 'AMD Radeon Pro 5600M',
          _spdisplays_vram: '8 GB',
          spdisplays_metalfamily: 'spdisplays_mtlgpufamilymac2',
        },
      ],
    }),
    false,
  )
  assert.equal(intel.metal, true)
  assert.deepEqual(
    intel.gpus.map((g) => g.vramGB),
    [null, 8],
  )
})

test('Windows ARM64 and integrated GPU fixtures never use truncated AdapterRAM', () => {
  const report = parseWindows(
    JSON.stringify([
      { Architecture: 12, NumberOfCores: 8 },
      { Name: 'Qualcomm(R) Adreno(TM) X1-85 GPU', AdapterRAM: 4294967295 },
      { Name: 'Intel(R) HD Graphics 620', DriverVersion: '' },
      { Name: 'AMD Radeon(TM) 780M Graphics' },
      { Name: 'Intel(R) Arc(TM) A770 Graphics' },
    ]),
    [],
  )
  assert.equal(report.arm64, true)
  assert.equal(report.cores, 8)
  assert.deepEqual(
    report.gpus.map((g) => g.memory),
    ['shared', 'shared', 'shared', 'unknown'],
  )
  assert.ok(report.gpus.every((g) => g.vramGB === null && g.driver === null))
  assert.equal(parseWindows('[{"NumberOfCores":8},{"NumberOfCores":null}]', []).cores, null)
})

test('AMD ROCm agents exclude CPU names and integrated products never contribute dedicated VRAM', () => {
  const cpu = 'Agent 1\n  Name: AMD Ryzen 9\n  Marketing Name: AMD Ryzen 9 CPU'
  assert.deepEqual(rocAgents(cpu), [])
  assert.deepEqual(
    rocAgents(
      cpu +
        '\nAgent 2\n  Name: gfx1100\n  Marketing Name: AMD Radeon RX 7900 XTX\nAgent 3\n  Name: gfx90a',
    ),
    ['AMD Radeon RX 7900 XTX', null],
  )
  assert.equal(amdMemory('AMD Instinct MI300A'), 'unified')
  assert.equal(amdMemory('AMD Instinct MI300X'), 'dedicated')
  assert.equal(amdMemory('AMD Radeon RX Vega 11 Graphics'), 'shared')
  assert.equal(amdMemory('AMD Radeon PRO 8060S Graphics'), 'shared')
  assert.equal(amdMemory('AMD Radeon RX 7800 XT'), 'dedicated')
  assert.equal(amdMemory('AMD 0x1234'), 'unknown')
})

test('CUDA planning rejects partial masks, mixed capabilities, compute prohibition and MIG partitions', () => {
  const cards = '0, 8.9, Default, [N/A]\r\n1, 12.0, Default, Disabled'
  assert.equal(cudaInventory(cards, 2), true)
  assert.equal(cudaInventory(cards, 2, '1,0'), true)
  for (const mask of ['', '-1', '0', '1,1', '0,-1', '2,0', 'MIG-GPU-partition']) {
    assert.equal(cudaInventory(cards, 2, mask), false)
  }
  assert.equal(cudaInventory('0, 8.9', 1), true)
  assert.equal(cudaInventory('0, 8.9', 2), false)
  assert.equal(cudaInventory(cards.replace('12.0', '[N/A]'), 2), false)
  assert.equal(cudaInventory(cards.replace('Disabled', 'Enabled'), 2), false)
  assert.equal(cudaInventory(cards.replace('Default', 'Prohibited'), 2), false)
  const [gpu] = parseNvidia('NVIDIA GB100, 65536, 32768, 575, 35, 80, 1200, 101')
  assert.equal(gpu.memory, 'dedicated')
  assert.equal(gpu.utilizationPct, null)
})

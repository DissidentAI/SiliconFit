import { test } from 'node:test'
import assert from 'node:assert/strict'
import { profile } from '../src/profile.ts'
import {
  apiCandidates,
  pciDisplays,
  parseApple,
  parseLinuxCPU,
  parseNvidia,
  parseWindows,
  scan,
} from '../src/native/scan.ts'
import { executable, toolEnvironment } from '../src/native/platform.ts'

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
  }
  t.after(() => {
    process.env = old
  })
  const env = toolEnvironment()
  assert.equal(env.HF_TOKEN, undefined)
  assert.equal(env.LLAMA_ARG_HF_REPO, undefined)
  assert.equal(env.CUDA_VISIBLE_DEVICES, '0')
})

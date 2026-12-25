import { test } from 'node:test'
import assert from 'node:assert/strict'
import { browserScan, platform } from '../src/browser.ts'
import { profile, example } from '../src/profile.ts'
import { models, predict, makeCalibration } from '../src/engine/index.ts'
test('web hints preserve logical counts, leave true RAM, physical cores and VRAM unknown', async () => {
  const r = await browserScan(
    {
      hardwareConcurrency: 8,
      deviceMemory: 4,
      userAgentData: {
        platform: 'Android',
        getHighEntropyValues: async () => ({ model: 'Pixel 9', architecture: 'arm', bitness: '64' }),
      },
      gpu: { requestAdapter: async () => ({ info: { description: 'Mali-G710' } }) },
    },
    () => {
      throw Error()
    },
  )
  assert.equal(r.hardware.arch, 'arm64')
  assert.equal(r.model, 'Pixel 9')
  assert.equal(r.ramHint, 4)
  assert.equal(r.hardware.threads, 8)
  assert.equal(r.hardware.cores, null)
  assert.equal(r.hardware.ramGB, null)
  assert.equal(r.hardware.gpus[0].vramGB, null)
  assert.equal(r.hardware.backend, 'CPU')
  assert.equal(r.api, 'WebGPU')
  profile.parse(r.hardware)
})
test('blocked APIs, WebGL fallback, software adapters and minimal browsers', async () => {
  const n = {
    userAgent: 'iPhone OS 18 like Mac OS X',
    get hardwareConcurrency(): number {
      throw Error()
    },
    userAgentData: {
      getHighEntropyValues: async () => {
        throw Error()
      },
    },
    gpu: { requestAdapter: async () => null },
  }
  const r = await browserScan(n, () => 'ANGLE (Apple GPU)')
  assert.equal(r.hardware.os, 'iOS')
  assert.equal(r.hardware.threads, null)
  assert.equal(r.api, 'WebGL')
  assert.equal((await browserScan({}, () => 'ANGLE (SwiftShader)')).hardware.gpus.length, 0)
  const bare = await browserScan({}, () => {
    throw Error()
  })
  assert.equal(bare.hardware.os, 'unknown')
  assert.equal(bare.ramHint, null)
  assert.equal(platform('Linux Android 10'), 'Android')
  assert.equal(platform('Windows NT'), 'Windows')
  assert.equal(platform('iPad like Mac OS X'), 'iPadOS')
  assert.equal(platform('Linux Android HarmonyOS'), 'HarmonyOS')
  assert.equal(platform('Chrome OS'), 'ChromeOS')
  profile.parse(bare.hardware)
})
test('phone simulation is capacity-only even with speculative desktop bandwidth', () => {
  for (const os of ['iOS', 'Android', 'iPadOS', 'HarmonyOS', 'Mobile']) {
    const h = { ...example, os, backend: 'CPU' as const, gpus: [], ramGB: 8, appLimitGB: 3 }
    const small = models.find((m) => m.sizeGB < 0.5)!
    const p = predict(small, h, 512)
    assert.equal(p.speed, null)
    assert.equal(p.fit, 'experimental')
    assert.ok(p.reasons.includes('mobile'))
    assert.equal(predict(small, { ...h, appLimitGB: 0.1 }, 512).fit, 'incompatible')
    assert.equal(predict(small, { ...h, ramGB: 0.5, appLimitGB: 4 }, 512).fit, 'incompatible')
    assert.equal(makeCalibration(small, h, 512, 123), null)
    assert.throws(() => profile.parse({ ...h, appLimitGB: -1 }))
  }
})
test('a mobile import cannot enlarge the memory budget with a desktop GPU or calibration', () => {
  const device = { ...example, ramGB: 3, os: 'iOS', appLimitGB: 1 }
  const result = predict(
    models.find((m) => m.sizeGB > 4)!,
    device,
    512,
  )
  assert.equal(result.fit, 'incompatible')
  assert.equal(result.speed, null)
  assert.equal(result.vramGB, 0)
})

import { adapterQuery, findParts, partIndex } from '../src/data/search.ts'
import { parts } from '../src/data/systems.ts'
test('browser adapters only suggest product tokens for a local lookup', () => {
  for (const [raw, key] of [
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 (0x00002684) Direct3D11 vs_5_0)', 'RTX 4090'],
    ['AMD Radeon RX 7900 XTX Direct3D11', 'RX 7900 XTX'],
    ['Apple M4 Pro GPU', 'Apple M4 Pro'],
    ['Intel(R) Arc(TM) A770 Graphics', 'Arc A770'],
    ['Google SwiftShader', ''],
  ])
    assert.equal(adapterQuery(raw), key)
  const products = partIndex(parts)
  const first = findParts(products, 'RTX 4090', 'gpu')[0]
  assert.equal(first.name, 'NVIDIA GeForce RTX 4090')
  assert.equal(first.vram, 24)
})

test('masked OS and partial architecture hints never imply a desktop or 32-bit device', async () => {
  const device = await browserScan(
    {
      userAgent: 'Mozilla/5.0 (Linux)',
      userAgentData: {
        platform: 'Unknown',
        mobile: true,
        getHighEntropyValues: async () => ({ architecture: 'arm' }),
      },
    },
    () => '',
  )
  assert.equal(device.hardware.os, 'Mobile')
  assert.equal(device.hardware.arch, 'unknown')
  assert.equal(predict(models[0], { ...device.hardware, ramGB: 16, bandwidthGBs: 90 }, 512).speed, null)
  const tablet = await browserScan(
    { userAgent: 'iPad like Mac OS X', userAgentData: { platform: 'Unavailable' } },
    () => '',
  )
  assert.equal(tablet.hardware.os, 'iPadOS')
  const legacy = await browserScan(
    { userAgentData: { getHighEntropyValues: async () => ({ architecture: 'x86', bitness: '32' }) } },
    () => '',
  )
  assert.equal(legacy.hardware.arch, 'x86')
})

test('numbered hardware queries keep product phrases intact and preserve explicit chip and field searches', () => {
  const index = partIndex(parts)
  const iphone = findParts(index, 'iPhone 16', 'phone')
  assert.ok(iphone.some((p) => p.name === 'Apple iPhone 16 Pro'))
  assert.ok(iphone.every((p) => p.name.includes('iPhone 16')))
  assert.ok(findParts(index, 'iPhone A16', 'phone').some((p) => p.name === 'Apple iPhone 15'))
  assert.ok(findParts(index, 'Pixel 9', 'phone').every((p) => p.name.includes('Pixel 9')))
  assert.ok(
    findParts(index, 'Snapdragon 8 Gen 3', 'phone').every((p) => p.cpu?.includes('Snapdragon 8 Gen 3')),
  )
  assert.ok(findParts(index, 'RTX 4090', 'system').some((p) => p.gpu?.includes('RTX 4090')))
  assert.ok(findParts(index, 'Apple 2024', 'phone').length > 0)
})

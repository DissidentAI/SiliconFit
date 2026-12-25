import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parts, systemsVersion } from '../src/data/systems.ts'
import { tables } from '../src/data/techapi/index.ts'
import { configure } from '../src/scenario.ts'
import { example, profile } from '../src/profile.ts'
import { models, predict } from '../src/engine/index.ts'
import sources from '../src/data/techapi/sources.json'

function get(name: string) {
  const item = parts.find((part) => part.name === name)
  assert.ok(item, 'Missing reference part ' + name)
  return item
}

test('hardware snapshot is versioned, unique, source linked and large enough to detect truncation', () => {
  assert.match(systemsVersion, /^data-\d{4}\.\d{2}\.\d{2}$/)
  assert.ok(Object.keys(sources).length >= 90)
  for (const [path, sha] of Object.entries(sources)) {
    assert.match(path, /^[a-z0-9/-]+\.json$/)
    assert.match(sha, /^[a-f0-9]{64}$/)
  }
  assert.equal(new Set(parts.map((part) => part.source)).size, parts.length)
  assert.equal(tables.flat().length, parts.length)
  for (const [kind, minimum] of Object.entries({
    cpu: 6000,
    gpu: 2700,
    soc: 1400,
    phone: 7000,
    system: 2000,
  })) {
    assert.ok(parts.filter((part) => part.kind === kind).length >= minimum, kind)
  }
  assert.ok(new Set(parts.filter((p) => p.kind === 'phone').map((p) => p.vendor)).size >= 75)
  assert.ok(parts.filter((p) => p.kind === 'gpu' && p.bandwidth).length >= 1200)
})

test('validate every offline part and hold out unsafe labels and inconsistent memory', () => {
  const profiles = new Set<string>()
  for (const part of parts) {
    assert.match(
      part.source,
      /^https:\/\/gettechapi\.github\.io\/TechAPI\/v1\/(cpus|gpus|socs|laptops|smartphones|tablets)\/[a-z0-9-]+\/index\.json$/,
    )
    assert.ok(part.kind && part.vendor && part.name)
    assert.equal(typeof part.verified, 'boolean')
    for (const value of Object.values(part)) {
      if (typeof value === 'string') {
        assert.ok(value.length > 0 && value.length <= 240)
        assert.doesNotMatch(value, /[<>|\p{Cc}\p{Cf}]/u)
      }
      if (typeof value === 'number') assert.ok(value > 0 && Number.isFinite(value))
    }
    if (part.cores && part.threads) assert.ok(part.cores <= part.threads)
    if (part.vram) {
      assert.equal(part.kind, 'gpu')
      assert.match(part.memoryType ?? '', /^(GDDR|HBM)/)
    }
    if (part.kind === 'gpu' && part.bandwidth) assert.ok(part.vram)
    if (part.kind === 'phone' || part.segment === 'tablet') {
      assert.ok(part.ram && part.cpu)
      assert.match(part.os ?? '', /^(iOS|iPadOS|Android)$/)
      assert.equal(part.vram, undefined)
    }
    const key = [part.kind, part.name, part.cpu, part.gpu, part.ram, part.vram].join('|').toLowerCase()
    assert.ok(!profiles.has(key), key)
    profiles.add(key)
  }
})

test('CPU and GPU references distinguish threads, GPU variants and shared memory', () => {
  const intel = get('Intel Core i9-14900K')
  assert.equal(intel.cores, 24)
  assert.equal(intel.threads, 32)
  assert.equal(get('AMD Ryzen 7 9800X3D').socket, 'AM5')
  assert.equal(get('NVIDIA GeForce RTX 4090').vram, 24)
  assert.equal(get('NVIDIA GeForce RTX 4090 Mobile').vram, 16)
  assert.equal(get('NVIDIA GeForce RTX 5080').bandwidth, 960)
  assert.equal(get('NVIDIA GeForce RTX 5080 Laptop GPU').bandwidth, 896)
  assert.equal(get('AMD Radeon RX 9070 XT').bandwidth, 640)
  assert.equal(get('Intel Arc A770').vram, 16)
  assert.equal(get('NVIDIA A100 SXM4 80 GB').bandwidth, 2039)
  for (const name of [
    'AMD Instinct MI300A',
    'NVIDIA Jetson AGX Orin 64 GB',
    'NVIDIA B200 SXM 192 GB',
  ]) {
    assert.equal(get(name).vram, undefined)
    assert.equal(get(name).bandwidth, undefined)
  }
})

test('SoC joins preserve brands, mobile variants, CPU core counts and memory layout', () => {
  assert.equal(get('Apple iPhone 16 Pro').cpu, 'Apple A18 Pro')
  assert.equal(get('Apple iPhone 16 Pro').ram, 8)
  assert.equal(get('Apple iPhone 16 Pro').os, 'iOS')
  assert.equal(get('Google Pixel 9 Pro').gpu, 'Mali-G715 MP7')
  assert.equal(get('Google Pixel 9 Pro').cores, 8)
  assert.equal(get('Samsung Galaxy S24 Ultra').cpu, 'Qualcomm Snapdragon 8 Gen 3')
  const variants = parts.filter((p) => p.name === 'Samsung Galaxy S25 Ultra')
  assert.deepEqual(new Set(variants.map((p) => p.ram)), new Set([12, 16]))
  assert.equal(get('Apple M4 Pro').bandwidth, 273)
  assert.equal(get('Apple MacBook Air 13-inch (M2, 2022)').bandwidth, 100)
  assert.equal(get('Apple iPad Pro 11 (2024)').cpu, 'Apple M4')
})

test('every reference record builds a valid scenario and mobile profiles withhold throughput', () => {
  const measured = {
    ...example,
    freeRamGB: 16,
    watts: 250,
    engines: ['ollama'],
    gpus: [{ ...example.gpus[0], freeGB: 6, watts: 130 }],
  }
  for (const part of parts) {
    const hardware = profile.parse(configure(measured, part))
    const estimate = predict(models[0], hardware, 4096)
    assert.equal(hardware.freeRamGB, null)
    assert.equal(hardware.watts, null)
    assert.ok(!hardware.engines?.length)
    assert.ok(hardware.gpus.every((gpu) => gpu.freeGB === null && !gpu.watts))
    if (part.kind === 'gpu') assert.equal(hardware.backend, 'unknown')
    if (part.kind === 'phone' || part.segment === 'tablet') {
      assert.ok(estimate.reasons.includes('mobile'), part.name)
      assert.ok(estimate.fit === 'experimental' || estimate.fit === 'incompatible')
      assert.equal(estimate.speed, null)
      assert.equal(estimate.basis, 'unknown')
      assert.ok(hardware.gpus.every((g) => g.vramGB === null))
    }
  }
})

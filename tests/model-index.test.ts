import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { modelIndex, modelSnapshot } from '../src/data/models.ts'
import verified from '../src/engine/catalog.json' with { type: 'json' }
import {
  parseLibrary,
  readTagRows,
  reconcileSitemap,
  normalizeHub,
  normalizeTags,
  hubQueries,
} from '../scripts/model-source.ts'

test('offline model shards preserve the public source counts, queries and checksums', async () => {
  assert.equal(modelSnapshot.version, 1)
  assert.deepEqual(
    modelSnapshot.hub.queries,
    hubQueries.map((q) => q.url),
  )
  for (const [name, digest] of Object.entries(modelSnapshot.sha256)) {
    assert.match(name, /^(ollama|hub)-[alnr]\.json$/)
    const data = await readFile(new URL('../src/data/indexes/' + name, import.meta.url), 'utf8')
    assert.equal(createHash('sha256').update(data.replace(/\r\n/g, '\n')).digest('hex'), digest)
  }
  const local = modelIndex.filter((m) => m.registry === 'Ollama')
  const hub = modelIndex.filter((m) => m.registry === 'Hugging Face')
  assert.equal(new Set(modelIndex.map((m) => m.name)).size, modelIndex.length)
  assert.equal(local.length, modelSnapshot.ollama.includedFamilies)
  assert.equal(hub.length, modelSnapshot.hub.repositories)
  assert.ok(hub.length >= 1400 && local.length >= 200)
  const tags = local.flatMap((m) => m.variants)
  assert.equal(tags.length, modelSnapshot.ollama.includedTags)
  assert.equal(new Set(tags.map((t) => t.digestPrefix)).size, modelSnapshot.ollama.distinctPrefixes)
  assert.ok(tags.length >= 6000 && tags.length <= modelSnapshot.ollama.listedTags)
})

test('Ollama labels preserve upstream ranges and unknown contexts, without duplicate IDs or cloud entries', () => {
  const ids = new Map<string, string>()
  for (const row of modelIndex.filter((m) => m.registry === 'Ollama')) {
    assert.match(row.source, /^https:\/\/ollama\.com\/library\/[a-z0-9.-]+\/tags$/)
    assert.deepEqual(
      row.tags,
      row.variants.map((v) => v.tag),
    )
    assert.ok(row.tags.length)
    assert.doesNotMatch(row.name, /cloud|\.\./i)
    for (const v of row.variants) {
      assert.match(v.digestPrefix, /^[0-9a-f]{12}$/)
      assert.match(v.tag, /^[a-zA-Z0-9_.-]+$/)
      assert.doesNotMatch(v.tag, /cloud|\.\./i)
      assert.match(v.size, /^\d+(?:\.\d+)?[KMGTP]B(?: - \d+(?:\.\d+)?[KMGTP]B)?$/)
      if (v.context !== undefined) assert.match(v.context, /^\d+(?:\.\d+)?[KM]?$/)
      const id = row.name + ':' + v.tag
      assert.equal(ids.has(id), false)
      ids.set(id, v.digestPrefix)
    }
  }
  for (const m of verified) assert.equal(ids.get(m.id), m.digest.slice(0, 12), m.id)
  assert.ok(ids.size > verified.length)
})

test('Hub searches include multiple tasks and retain pinned sources, restricted access and missing metadata', () => {
  const rows = modelIndex.filter((m) => m.registry === 'Hugging Face')
  for (const t of [
    'gguf',
    'mlx',
    'automatic-speech-recognition',
    'text-to-image',
    'text-generation',
    'translation',
    'feature-extraction',
  ]) {
    assert.ok(
      rows.some((r) => r.capabilities.includes(t)),
      t,
    )
  }
  assert.ok(rows.some((m) => m.gated))
  assert.ok(rows.some((m) => !m.licenses?.length))
  assert.ok(rows.some((m) => !m.params))
  for (const m of rows) {
    assert.match(m.source, /^https:\/\/huggingface\.co\/[\w-]+\/[\w.-]+\/tree\/[a-f0-9]{40}$/)
    assert.ok(!m.variants.length && !m.tags.length)
    assert.doesNotMatch(m.name, /\.\./)
    if (m.params !== undefined) assert.ok(m.params > 0 && Number.isSafeInteger(m.params))
  }
})

test('Ollama refresh rejects count drift, unsafe IDs, missing sizes and unknown badges', () => {
  const card =
    '<a href="/library/demo" class="group"><span class="inline-flex x">vision</span><span class="inline-flex x">8b</span><span >2</span><span>&nbsp;Tags</span><span title="Jan 21, 2025 11:02 AM UTC"></span></a>'
  const tags =
    '<a href="/library/demo:edge" class="md:hidden x">demo:edge <span>abcdef012345</span> • 1.3GB - 2GB • - context window • Text, Image input •</a><a href="/library/demo:cloud" class="md:hidden">demo:cloud abcd12344321 • Low Usage • 3K context window • Text input</a>'
  const [f] = parseLibrary(card)
  const sitemap = '<url><loc>https://ollama.com/library/demo</loc></url>'
  reconcileSitemap([f], sitemap)
  assert.throws(() => reconcileSitemap([f], sitemap + sitemap.replace('demo', 'new-family')))
  assert.throws(() => reconcileSitemap([f], sitemap.replace('demo', 'other')))
  const rows = readTagRows(tags)
  assert.deepEqual(normalizeTags(f, rows).variants, [
    ['edge', '1.3GB - 2GB', '-', 'Text, Image', 'abcdef012345'],
  ])
  assert.throws(() => parseLibrary(card.replace('vision', 'future')))
  assert.throws(() => parseLibrary(card.replace('demo', '../unsafe')))
  assert.throws(() => normalizeTags(f, rows.slice(1)))
  assert.throws(() => normalizeTags(f, [rows[0], rows[0]]))
  assert.throws(() => normalizeTags(f, readTagRows(tags.replace('1.3GB - 2GB', ''))))
  assert.throws(() => normalizeTags(f, readTagRows(tags.replaceAll('demo:edge', 'demo:../escape'))))
})

test('Hub refresh keeps factual allowlisted fields and rejects redirects embedded in repository names', () => {
  const item = {
    id: 'demo/demo',
    gated: 'manual',
    sha: 'a'.repeat(40),
    lastModified: '2026-01-01T00:00:00.000Z',
    tags: ['gguf', 'license:openrail++', 'arbitrary prose'],
    safetensors: { total: -10 },
    prompt: 'private',
  }
  const row = normalizeHub(item)
  assert.deepEqual(row.licenses, ['openrail++'])
  assert.equal(row.gated, true)
  assert.equal(row.params, null)
  assert.doesNotMatch(JSON.stringify(row), /private|arbitrary/)
  for (const invalid of [
    { id: 'org/..' },
    { id: 'org/http://x' },
    { id: 'org/pkg?redirect' },
    { sha: 'main' },
    { gated: null },
    { tags: 'xx' },
    { pipeline_tag: '<script>' },
  ]) {
    assert.throws(() => normalizeHub({ ...item, ...invalid }))
  }
})

test('compact variants preserve geometry between quantizations and expose the mobile memory trade-off', async () => {
  const { models, predict } = await import('../src/engine/index.ts')
  const small = models.find((m) => m.id === 'smollm2:360m-instruct-q4_K_M')!
  const full = models.find((m) => m.id === 'smollm2:360m')!
  const coding = models.find((m) => m.id === 'qwen2.5-coder:0.5b')!
  const gemma = models.find((m) => m.id === 'gemma3:270m')!
  assert.equal(small.configRevision, full.configRevision)
  assert.notEqual(small.weightsDigest, full.weightsDigest)
  assert.ok(small.weightBytes < full.weightBytes)
  assert.equal(coding.kvHeads, 2)
  assert.equal(gemma.layers, 18)
  // Synthetic app cap. No phone was timed.
  const hardware = {
    os: 'Android',
    arch: 'arm64',
    cpu: 'Fixture',
    cores: 8,
    ramGB: 6,
    freeRamGB: null,
    diskGB: null,
    backend: 'CPU' as const,
    bandwidthGBs: null,
    watts: null,
    gpus: [],
    appLimitGB: 0.9,
  }
  const compressed = predict(small, hardware, 2048)
  const original = predict(full, hardware, 2048)
  assert.equal(compressed.kvGB, original.kvGB)
  assert.equal(compressed.fit, 'experimental')
  assert.equal(compressed.speed, null)
  assert.equal(original.fit, 'incompatible')
})

test('approved variants are unique, resolve to local GGUF pins and agree on advertised precision', () => {
  assert.equal(new Set(verified.map((m) => m.digest)).size, verified.length)
  const label = (id: string) =>
    id
      .match(/-(q[2-8]_[a-z0-9_]+|bf16|fp16)$/i)?.[1]
      .toUpperCase()
      .replace('FP16', 'F16')
  for (const model of verified) {
    if (label(model.id)) assert.equal(model.quant, label(model.id), model.id)
    assert.ok(!model.id.includes('cloud'))
  }
  assert.ok(!verified.some((m) => m.id === 'qwen3-coder:30b'))
  assert.ok(verified.some((m) => m.id === 'qwen3-coder:30b-a3b-q8_0'))
})

test('sparse models budget all experts and keep architecture-specific context geometry', async () => {
  const { models, predict, kvBytes } = await import('../src/engine/index.ts')
  const hardware = {
    os: 'Linux',
    arch: 'x64',
    cpu: 'Fixture',
    cores: 16,
    ramGB: 64,
    freeRamGB: null,
    diskGB: null,
    backend: 'CPU' as const,
    gpus: [],
    bandwidthGBs: 80,
    watts: null,
  }
  const coder = models.find((m) => m.id === 'qwen3-coder:480b-a35b-q4_K_M')!
  assert.equal(coder.activeB, 35)
  assert.ok(coder.paramsB > 480 && coder.weightBytes > 250 * 2 ** 30)
  assert.equal(predict(coder, hardware, 2048).fit, 'incompatible')
  const original = models.find((m) => m.id === 'qwen3:235b-a22b-q4_K_M')!
  const instruct = models.find((m) => m.id === 'qwen3:235b-a22b-instruct-2507-q4_K_M')!
  assert.equal(original.context, 40960)
  assert.equal(instruct.context, 262144)
  assert.equal(instruct.activeB, 22)
  assert.equal(instruct.layers, 94)
  const big = models.find((m) => m.id === 'llama3.1:405b-instruct-q4_K_M')!
  assert.equal(kvBytes(big, 4096), 4 * 126 * 8 * 128 * 4096)
  assert.equal(big.paramsB, big.activeB)
})

test('SmolLM and SmolLM2 remain distinct at matching scale and quantization', () => {
  const early = verified.find((m) => m.id === 'smollm:135m-instruct-v0.2-q4_K_M')!
  const later = verified.find((m) => m.id === 'smollm2:135m-instruct-q4_K_M')!
  assert.equal(early.context, 2048)
  assert.equal(later.context, 8192)
  assert.notEqual(early.weightsDigest, later.weightsDigest)
  assert.notEqual(early.source, later.source)
})

test('verified context budgets respect both publisher and conversion caps', () => {
  const windows = new Map(
    modelIndex.flatMap((m) => m.variants.map((v) => [m.name + ':' + v.tag, v.context] as const)),
  )
  for (const m of verified) {
    const label = windows.get(m.id)
    if (label && /^\d+K$/.test(label)) assert.ok(m.context <= Number(label.slice(0, -1)) * 1024, m.id)
  }
  assert.equal(verified.find((m) => m.id === 'phi4-mini:3.8b-q8_0')?.context, 4096)
  assert.equal(verified.find((m) => m.id === 'phi4-mini:3.8b')?.context, 131072)
})

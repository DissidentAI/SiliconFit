// This script does not download model weights or execute any upstream code.
import { createHash } from 'node:crypto'
import { readFile, rename, writeFile, rm } from 'node:fs/promises'
import { seeds, type Seed } from './catalog-seeds.ts'
import { catalogSchema } from '../src/engine/catalog-schema.ts'

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
async function request(url: string, limit = 1_000_000) {
  for (let i = 0; ; i++) {
    try {
      const signal = AbortSignal.timeout(15000)
      let response = await fetch(url, { signal, redirect: 'manual' })
      if (response.status === 307 && url.startsWith('https://registry.ollama.ai/')) {
        const cdn = new URL(response.headers.get('location') ?? '')
        if (cdn.protocol !== 'https:' || !cdn.hostname.endsWith('.r2.cloudflarestorage.com'))
          throw Error('Unexpected CDN')
        response = await fetch(cdn, { signal, redirect: 'error' })
      }
      if (!response.ok || !response.body) throw Error('HTTP ' + response.status)
      const chunks: Uint8Array[] = []
      let length = 0
      for await (const chunk of response.body) {
        length += chunk.length
        if (length > limit) throw Error('Metadata size limit')
        chunks.push(chunk)
      }
      const bytes = Buffer.concat(chunks)
      return { value: JSON.parse(bytes.toString()), digest: sha256(bytes), length }
    } catch (error) {
      if (i === 2) throw Error(url + ' ' + String(error))
      await new Promise((r) => setTimeout(r, 500 * (i + 1)))
    }
  }
}
interface Layer {
  mediaType: string
  size: number
  digest: string
}
async function manifest(id: string) {
  const [model, tag] = id.split(':')
  const registry = 'https://registry.ollama.ai/v2/library/' + model
  const { value: m, digest } = await request(registry + '/manifests/' + tag, 65536)
  const config: Layer = m.config
  if (m.schemaVersion !== 2 || !/^sha256:[0-9a-f]{64}$/.test(config.digest) || config.size > 65536)
    throw Error('Invalid manifest ' + id)
  const blob = await request(registry + '/blobs/' + config.digest, 65536)
  if (
    blob.length !== config.size ||
    'sha256:' + blob.digest !== config.digest ||
    blob.value.model_format !== 'gguf'
  )
    throw Error('Invalid config ' + id)
  // Some registry names advertise a different precision than the hash-verified configuration.
  const namedFormat = tag
    .match(/-(q[2-8]_[a-z0-9_]+|bf16|fp16)$/i)?.[1]
    .toUpperCase()
    .replace('FP16', 'F16')
  if (namedFormat && namedFormat !== blob.value.file_type) throw Error('Review tag precision ' + id)
  const layers: Layer[] = m.layers
  const weights = layers.filter((l) => l.mediaType === 'application/vnd.ollama.image.model')
  const projector = layers.filter((l) => l.mediaType === 'application/vnd.ollama.image.projector')
  if (
    weights.length !== 1 ||
    layers.some(
      (l) => !Number.isSafeInteger(l.size) || l.size < 0 || !/^sha256:[0-9a-f]{64}$/.test(l.digest),
    )
  )
    throw Error('Invalid layers ' + id)
  const sizeGB = layers.reduce((sum, l) => sum + l.size, config.size) / 1e9
  const weightBytes = [...weights, ...projector].reduce((sum, l) => sum + l.size, 0)
  return {
    id,
    digest,
    sizeGB,
    weightBytes,
    weightsDigest: weights[0].digest.slice(7),
    quant: blob.value.file_type,
    vision: projector.length > 0,
  }
}
async function refresh(seed: Seed) {
  const { repo, family, name, roles, tags, configRepo = repo } = seed
  const source = 'https://huggingface.co/' + repo
  const configSource = 'https://huggingface.co/' + configRepo
  const { value: meta } = await request('https://huggingface.co/api/models/' + repo)
  if (meta.id !== repo || !/^([0-9a-f]{40})$/.test(meta.sha)) throw Error('Unexpected model ' + meta.id)
  const geometry =
    repo === configRepo
      ? meta
      : (await request('https://huggingface.co/api/models/' + configRepo)).value
  if (geometry.id !== configRepo || !/^[0-9a-f]{40}$/.test(geometry.sha))
    throw Error('Unexpected geometry source ' + geometry.id)
  const { value: raw } = await request(configSource + '/raw/' + geometry.sha + '/config.json', 65536)
  const cfg = raw.text_config ?? raw
  const paramsB = Number((meta.safetensors.total / 1e9).toPrecision(4))
  const common = {
    family,
    name,
    source,
    configSource,
    publisher: meta.author,
    revision: meta.sha,
    configRevision: geometry.sha,
    updated: meta.lastModified,
    created: meta.createdAt,
    license: meta.cardData.license,
    languages: [meta.cardData.language ?? []].flat(),
    tools: seed.tools ?? null,
    paramsB,
    activeB: seed.activeB ?? paramsB,
    architecture: cfg.model_type,
    context: cfg.max_position_embeddings,
    layers: cfg.num_hidden_layers,
    kvHeads: cfg.num_key_value_heads,
    headDim: cfg.head_dim ?? cfg.hidden_size / cfg.num_attention_heads,
    windowed: Boolean(
      cfg.sliding_window &&
      cfg.sliding_window < cfg.max_position_embeddings &&
      cfg.use_sliding_window !== false,
    ),
    goals: roles.split(' '),
    quality: seed.quality ?? [],
  }
  const list = []
  for (const tag of tags) {
    const cap = seed.contextCaps?.[tag]
    const context = cap === undefined ? common.context : Math.min(common.context, cap)
    list.push({ ...common, context, ...(await manifest(tag)) })
  }
  return list
}
const path = new URL('../src/engine/catalog.json', import.meta.url)
const previous = await readFile(path, 'utf8').catch((e: NodeJS.ErrnoException) => {
  if (e.code !== 'ENOENT') throw e
  return null
})
const rows = []
for (let i = 0; i < seeds.length; i += 4) {
  const group = await Promise.all(seeds.slice(i, i + 4).map(refresh))
  rows.push(...group.flat())
}
const next = catalogSchema.parse(rows)
if (new Set(next.map((m) => m.digest)).size !== next.length)
  throw Error('Duplicate manifest. Keep one reviewed tag for each variant.')
if (previous) {
  const byId = new Map(next.map((m) => [m.id, m]))
  for (const old of catalogSchema.parse(JSON.parse(previous))) {
    const m = byId.get(old.id)
    if (
      !m ||
      m.license !== old.license ||
      m.quant !== old.quant ||
      m.architecture !== old.architecture ||
      m.layers !== old.layers ||
      m.kvHeads !== old.kvHeads ||
      m.headDim !== old.headDim ||
      m.vision !== old.vision ||
      m.context !== old.context ||
      Math.abs(m.paramsB / old.paramsB - 1) > 0.05 ||
      Math.abs(m.sizeGB / old.sizeGB - 1) > 0.1
    )
      throw Error('Review catalog change before replacing ' + old.id)
  }
}
const temp = new URL(path.href + '.' + process.pid + '.tmp')
try {
  // Keep each tag on its own line for compact snapshots and reviewable diffs.
  const json = '[\n' + next.map((m) => JSON.stringify(m)).join(',\n') + '\n]\n'
  await writeFile(temp, json, { flag: 'wx' })
  await rename(temp, path)
} finally {
  await rm(temp, { force: true })
}
console.log('Validated ' + next.length + ' Ollama variants across ' + seeds.length + ' model cards.')

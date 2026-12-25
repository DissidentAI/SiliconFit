import ollamaA from './indexes/ollama-a.json' with { type: 'json' }
import ollamaL from './indexes/ollama-l.json' with { type: 'json' }
import ollamaR from './indexes/ollama-r.json' with { type: 'json' }
import hubA from './indexes/hub-a.json' with { type: 'json' }
import hubN from './indexes/hub-n.json' with { type: 'json' }
import sources from './indexes/sources.json' with { type: 'json' }

/** Display metadata only. Digest prefixes group aliases and cannot verify a download. */
export interface Variant {
  tag: string
  size: string
  context?: string
  input?: string
  digestPrefix: string
}
export interface ModelEntry {
  registry: 'Ollama' | 'Hugging Face'
  name: string
  source: string
  description: string
  tags: string[]
  variants: Variant[]
  capabilities: string[]
  updated?: string
  params?: number
  licenses?: string[]
  gated?: boolean
  revision?: string
  [key: string]: unknown
}

export const modelSnapshot = sources
function parameterLabel(count: number) {
  if (count >= 1e9) return Number((count / 1e9).toPrecision(3)) + 'B'
  if (count >= 1e6) return Number((count / 1e6).toPrecision(3)) + 'M'
  return String(count)
}
const ollama = [...ollamaA, ...ollamaL, ...ollamaR].map<ModelEntry>((row) => {
  const variants = row.variants.map(([tag, size, label, input, digestPrefix]) => ({
    tag,
    size,
    input,
    digestPrefix,
    context: label === '-' ? undefined : label,
  }))
  return {
    registry: 'Ollama',
    name: row.name,
    updated: row.updated,
    source: 'https://ollama.com/library/' + row.name + '/tags',
    description: row.sizes.map((s) => s.toUpperCase()).join(' · '),
    capabilities: row.caps,
    tags: variants.map((v) => v.tag),
    variants,
  }
})
const hub = [...hubA, ...hubN].map<ModelEntry>((row) => ({
  registry: 'Hugging Face',
  name: row.name,
  updated: row.updated,
  source: 'https://huggingface.co/' + row.name + '/tree/' + row.sha,
  description: [...(row.params ? [parameterLabel(row.params)] : []), ...row.licenses].join(' · '),
  tags: [],
  variants: [],
  capabilities: row.caps,
  licenses: row.licenses,
  gated: row.gated,
  revision: row.sha,
  params: row.params ?? undefined,
}))
export const modelIndex: ModelEntry[] = [...ollama, ...hub]

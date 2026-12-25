import { createHash } from 'node:crypto'
import { readFile, writeFile, rename, rm } from 'node:fs/promises'
import {
  check,
  hubQueries,
  type normalizeHub,
  type normalizeTags,
  type parseLibrary,
} from './model-source.ts'
import verified from '../src/engine/catalog.json' with { type: 'json' }

const root = new URL('../src/data/indexes/', import.meta.url)
function byName(a: { name: string }, b: { name: string }) {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
}
function rows(values: unknown[]) {
  return '[\n' + values.map((row) => JSON.stringify(row)).join(',\n') + '\n]\n'
}
async function previous(name: string) {
  return readFile(new URL(name, root), 'utf8').catch((e: NodeJS.ErrnoException) => {
    if (e.code !== 'ENOENT') throw e
    return null
  })
}
export async function publishIndex(
  families: ReturnType<typeof parseLibrary>,
  entries: ReturnType<typeof normalizeTags>[],
  repos: ReturnType<typeof normalizeHub>[],
) {
  const local = entries.filter((m) => m.variants.length).sort(byName)
  const hub = [...new Map(repos.map((m) => [m.name, m])).values()].sort(byName)
  const tags = families.reduce((n, f) => n + f.count, 0)
  const included = local.reduce((n, f) => n + f.variants.length, 0)
  const unique = new Set(local.flatMap((f) => f.variants.map((v) => v[4]))).size
  check(
    families.length === entries.length && local.length >= 200 && included >= 6000 && hub.length >= 1400,
    'Review model index coverage',
  )
  const index = new Map(
    local.flatMap((m) => m.variants.map((v) => [m.name + ':' + v[0], v[4]] as const)),
  )
  for (const ref of verified)
    check(index.get(ref.id) === ref.digest.slice(0, 12), 'Review updated Ollama pin ' + ref.id)
  const files: Record<string, string> = {
    'ollama-a.json': rows(local.filter((m) => m.name < 'l')),
    'ollama-l.json': rows(local.filter((m) => m.name >= 'l' && m.name < 'r')),
    'ollama-r.json': rows(local.filter((m) => m.name >= 'r')),
    'hub-a.json': rows(hub.filter((m) => m.name.toLowerCase() < 'n')),
    'hub-n.json': rows(hub.filter((m) => m.name.toLowerCase() >= 'n')),
  }
  const meta = {
    version: 1,
    snapshot: new Date().toISOString().slice(0, 10),
    ollama: {
      listedFamilies: families.length,
      listedTags: tags,
      includedFamilies: local.length,
      includedTags: included,
      distinctPrefixes: unique,
    },
    hub: { repositories: hub.length, queries: hubQueries.map((q) => q.url) },
    sha256: Object.fromEntries(
      Object.entries(files).map(([path, data]) => [
        path,
        createHash('sha256').update(data).digest('hex'),
      ]),
    ),
  }
  const old = await previous('sources.json')
  if (old) {
    const prior = JSON.parse(old)
    check(
      meta.ollama.includedTags >= prior.ollama.includedTags * 0.98 &&
        meta.ollama.includedFamilies >= prior.ollama.includedFamilies * 0.98 &&
        meta.hub.repositories >= prior.hub.repositories * 0.95,
      'Review source coverage regression',
    )
  }
  files['sources.json'] = JSON.stringify(meta, null, 2) + '\n'
  const staging = (name: string) => new URL(name + '.' + process.pid + '.tmp', root)
  const backups = new Map<string, string | null>()
  const written: string[] = []
  try {
    for (const [name, data] of Object.entries(files)) {
      backups.set(name, await previous(name))
      await writeFile(staging(name), data, { flag: 'wx' })
    }
    for (const name of Object.keys(files)) {
      await rename(staging(name), new URL(name, root))
      written.push(name)
    }
  } catch (e) {
    for (const name of written) {
      const old = backups.get(name)
      if (old === null) await rm(new URL(name, root))
      else if (old !== undefined) await writeFile(new URL(name, root), old)
    }
    throw e
  } finally {
    for (const name of Object.keys(files)) await rm(staging(name), { force: true })
  }
  console.log(meta.ollama, hub.length + ' Hugging Face repositories')
}

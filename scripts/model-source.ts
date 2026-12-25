// Public metadata only. No weight URLs, card prose, credentials or upstream scripts.
export const ollama = 'https://ollama.com/library'
export const hf = 'https://huggingface.co'
const tasks = [
  ['filter', 'gguf', 500],
  ['pipeline_tag', 'text-generation', 400],
  ['pipeline_tag', 'image-text-to-text', 200],
  ['pipeline_tag', 'feature-extraction', 125],
  ['pipeline_tag', 'sentence-similarity', 100],
  ['pipeline_tag', 'automatic-speech-recognition', 100],
  ['pipeline_tag', 'text-to-speech', 100],
  ['pipeline_tag', 'text-to-image', 100],
  ['pipeline_tag', 'image-classification', 100],
  ['pipeline_tag', 'text-classification', 100],
  ['pipeline_tag', 'translation', 100],
  ['pipeline_tag', 'image-to-text', 100],
  ['filter', 'mlx', 125],
] as const
export const hubQueries = tasks.map(([filter, value, limit]) => {
  const query = new URLSearchParams({ [filter]: value, sort: 'downloads', limit: String(limit) })
  for (const field of ['lastModified', 'safetensors', 'pipeline_tag', 'tags', 'gated', 'sha'])
    query.append('expand', field)
  return { url: hf + '/api/models?' + query, limit }
})

export function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw Error(message)
}
const safeName = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const label = /^(tools|thinking|vision|audio|embedding|decision)$/
const sizeLabel = /^e?\d+(?:[.x]\d+)?[bm]$/
export function parseLibrary(html: string) {
  const links = [...html.matchAll(/<a href="\/library\/([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
  const seen = new Set()
  return links.map(([, name, info]) => {
    check(safeName.test(name) && name.length <= 80 && !seen.has(name), 'Bad family ID')
    seen.add(name)
    const badges = [...info.matchAll(/<span\s+class="inline-flex[^"]+">([^<]+)<\/span>/g)].map(
      (m) => m[1],
    )
    const date = info.match(/title="([^"]+ UTC)"/)?.[1]
    const count = Number(info.match(/<span >(\d+)<\/span>\s*<span[^>]*>&nbsp;Tags?<\/span>/)?.[1])
    check(
      date &&
        Number.isFinite(Date.parse(date)) &&
        Number.isInteger(count) &&
        count > 0 &&
        count <= 1500,
      'Bad family metadata ' + name,
    )
    check(
      badges.every((x) => label.test(x) || sizeLabel.test(x) || x === 'cloud'),
      'Review badges ' + name,
    )
    return {
      name,
      count,
      updated: new Date(date).toISOString().slice(0, 10),
      caps: badges.filter((x) => label.test(x)),
      sizes: badges.filter((x) => sizeLabel.test(x)),
    }
  })
}
type Family = ReturnType<typeof parseLibrary>[number]
export function reconcileSitemap(families: Family[], xml: string) {
  const urls = [...xml.matchAll(/<loc>https:\/\/ollama\.com\/library\/([^<]+)<\/loc>/g)].map(
    (m) => m[1],
  )
  const expected = new Set(urls)
  check(
    expected.size === families.length && families.every((f) => expected.has(f.name)),
    'Ollama library differs from sitemap',
  )
}
export function readTagRows(html: string): string[][] {
  return [...html.matchAll(/<a href="\/library\/([^"]+)" class="md:hidden[^"]*">([\s\S]*?)<\/a>/g)].map(
    ([, id, body]) => [
      id,
      body
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    ],
  )
}

export function normalizeTags(family: Family, rows: string[][]) {
  const { name, count, updated, caps, sizes } = family
  check(
    rows.length === count && new Set(rows.map((r) => r[0])).size === count,
    'Tag count changed ' + name,
  )
  const variants: string[][] = []
  for (const [id, info] of rows) {
    const tag = id.slice(name.length + 1)
    check(
      id.startsWith(name + ':') &&
        info.startsWith(id + ' ') &&
        /^[\w.-]{1,128}$/.test(tag) &&
        !tag.includes('..'),
      'Invalid tag ' + name,
    )
    const [header, size, window, input] = info.split('•').map((s) => s.trim())
    if (/cloud/i.test(tag) || /Usage$/.test(size)) continue
    check(/^\d+(?:\.\d+)?[KMGTP]B(?: - \d+(?:\.\d+)?[KMGTP]B)?$/.test(size), 'Review file size ' + id)
    const digest = header.match(/ ([0-9a-f]{12})$/)?.[1]
    check(digest, 'Review digest ' + id)
    check(
      window === '- context window' || /^[1-9]\d*(?:\.\d+)?[KM]? context window$/.test(window),
      'Review context ' + id,
    )
    check(/^(Text|Image|Audio)(, (Text|Image|Audio))* input$/.test(input), 'Review modalities ' + id)
    variants.push([tag, size, window.split(' ')[0], input.slice(0, -6), digest])
  }
  return { name, updated, caps, sizes, variants }
}
const hubId = /^[A-Za-z0-9_-]{1,96}\/[A-Za-z0-9_.-]{1,96}$/
const formats = new Set([
  'gguf',
  'mlx',
  'safetensors',
  'onnx',
  'awq',
  'gptq',
  'openvino',
  'coreml',
  'tflite',
  'fp8',
  'fp4',
])
export function normalizeHub(input: unknown) {
  check(input && typeof input === 'object', 'Missing model')
  const row = input as Record<string, unknown>
  const { id, sha, tags, lastModified, gated, pipeline_tag: task } = row
  check(
    typeof id === 'string' && hubId.test(id) && !id.includes('..') && !id.endsWith('.'),
    'Invalid model ID',
  )
  check(typeof sha === 'string' && /^[0-9a-f]{40}$/.test(sha), 'Unversioned model ' + id)
  check(
    typeof lastModified === 'string' &&
      /^\d{4}-\d\d-\d\dT/.test(lastModified) &&
      Number.isFinite(Date.parse(lastModified)),
    'Invalid date ' + id,
  )
  check(gated === false || gated === 'manual' || gated === 'auto', 'Unknown access ' + id)
  check(Array.isArray(tags) && tags.every((t) => typeof t === 'string'), 'Invalid tags ' + id)
  check(!task || (typeof task === 'string' && /^[a-z0-9-]{1,64}$/.test(task)), 'Unknown task ' + id)
  const caps = tags.filter((t) => formats.has(t))
  if (typeof task === 'string') caps.unshift(task)
  const licenses = tags.filter((t) => /^license:[a-z0-9.+-]{1,80}$/.test(t)).map((t) => t.slice(8))
  const params = (row.safetensors as { total?: number } | undefined)?.total
  return {
    name: id,
    updated: lastModified.slice(0, 10),
    sha,
    caps,
    licenses,
    gated: Boolean(gated),
    params: params && Number.isSafeInteger(params) && params > 0 ? params : null,
  }
}

// Offline index refresh. Fetch only bounded allowlisted public metadata without cookies.
import { setTimeout as sleep } from 'node:timers/promises'
import {
  check,
  hubQueries,
  normalizeHub,
  normalizeTags,
  ollama,
  parseLibrary,
  readTagRows,
  reconcileSitemap,
} from './model-source.ts'
import { publishIndex } from './model-publish.ts'

async function request(url: string) {
  for (let attempt = 0; ; attempt++) {
    await sleep(500)
    const r = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: { 'User-Agent': 'SiliconFit model-index (+https://github.com/DissidentAI/SiliconFit)' },
    })
    if (r.status >= 500 && attempt < 2) {
      await r.body?.cancel()
      await sleep(2000 * (attempt + 1))
      continue
    }
    // A rate limit or markup change should preserve the previous snapshot.
    check(r.ok && r.body, url + ' HTTP ' + r.status)
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const chunk of r.body) {
      size += chunk.length
      check(size <= 2_000_000, 'Oversized model metadata')
      chunks.push(chunk)
    }
    return Buffer.concat(chunks).toString('utf8')
  }
}
const families = parseLibrary(await request(ollama))
check(families.length >= 200 && families.length <= 500, 'Review library coverage')
reconcileSitemap(families, await request('https://ollama.com/sitemap.xml'))
const entries = []
for (const f of families) {
  const html = await request(ollama + '/' + f.name + '/tags')
  entries.push(normalizeTags(f, readTagRows(html)))
  if (entries.length % 50 === 0) console.log(entries.length + ' / ' + families.length + ' families')
}
const repos = []
for (const { url, limit } of hubQueries) {
  const data: unknown = JSON.parse(await request(url))
  check(Array.isArray(data) && data.length === limit, 'Incomplete response ' + url)
  repos.push(...data.map(normalizeHub))
}
await publishIndex(families, entries, repos)

import type { Part } from './systems.ts'
import type { ModelEntry } from './models.ts'
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\p{Letter}]+/gu, ' ')
    .trim()
export function partIndex(parts: Part[]) {
  return parts.map((p) => ({
    p,
    name: normalize(p.name),
    components: [p.cpu, p.gpu].filter(Boolean).map((s) => normalize(String(s))),
    query: normalize(
      [
        p.name,
        p.vendor,
        p.cpu,
        p.gpu,
        p.year,
        p.architecture,
        p.socket,
        p.segment,
        p.os,
        p.memoryType,
      ].join(' '),
    ),
  }))
}
export function findParts(
  index: ReturnType<typeof partIndex>,
  query: string,
  kind: string,
  vendor = '',
) {
  const q = normalize(query)
  const terms = q.split(/\s+/)
  const matches = index.filter(
    ({ p, query: s }) =>
      (!kind || kind === p.kind) &&
      (!vendor || p.vendor === vendor) &&
      terms.every((w) => s.includes(w)),
  )
  // If a numbered product name or component matches, keep that phrase together.
  // Otherwise allow broad searches by vendor, architecture, socket and year.
  const direct =
    terms.length > 1 && /[0-9]/.test(q)
      ? matches.filter((r) => r.name.includes(q) || r.components.some((s) => s.includes(q)))
      : []
  return (direct.length ? direct : matches)
    .sort(
      (a, b) =>
        Number(b.name.endsWith(q)) - Number(a.name.endsWith(q)) ||
        Number(b.name.includes(q)) - Number(a.name.includes(q)) ||
        (b.p.year || 0) - (a.p.year || 0) ||
        a.name.localeCompare(b.name),
    )
    .map((r) => r.p)
}
export function findModels(index: ModelEntry[], query: string, registry = '', capability = '') {
  const terms = query.toLowerCase().trim().split(/\s+/)
  return index.filter((m) => {
    if ((registry && m.registry !== registry) || (capability && !m.capabilities.includes(capability)))
      return false
    const base = [m.name, m.registry, m.description, ...m.capabilities].join(' ').toLowerCase()
    return terms.every(
      (w) =>
        base.includes(w) ||
        m.variants.some((v) =>
          (m.name + ':' + v.tag + ' ' + v.size + ' ' + v.digestPrefix).toLowerCase().includes(w),
        ),
    )
  })
}

// A renderer string is a search suggestion only. Do not infer VRAM or enable an API.
export function adapterQuery(value: string) {
  const name = value.replace(/\((?:R|TM)\)/gi, '').replace(/\s+/g, ' ')
  return (
    /\b(?:(?:RTX|GTX) ?A?\d{3,4}(?: Ti Super| Super| Ti)?(?: Laptop)?|RX ?\d{3,4}(?: XTX| XT| GRE| M)?|Arc [AB]\d{3}M?|Apple M\d(?: Pro| Max| Ultra)?)\b/i.exec(
      name,
    )?.[0] ?? ''
  )
}

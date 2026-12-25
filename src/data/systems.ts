// Data from TechAPI, filtered and normalized. See techapi/LICENSE.md and docs/systems.md.
import { tables } from './techapi/index.ts'
export { systemsVersion } from './techapi/index.ts'

export interface Part {
  kind: 'cpu' | 'gpu' | 'phone' | 'soc' | 'system'
  name: string
  vendor: string
  source: string
  year?: number
  verified?: boolean
  segment?: string
  architecture?: string
  memoryType?: string
  socket?: string
  cores?: number
  threads?: number
  ram?: number
  vram?: number
  bandwidth?: number
  tflops?: number
  gpu?: string
  cpu?: string
  os?: string
  [key: string]: unknown
}

const categories = {
  cpus: 'cpu',
  gpus: 'gpu',
  socs: 'soc',
  smartphones: 'phone',
  tablets: 'system',
  laptops: 'system',
} as const

function load() {
  const socs = new Map<string, Part>()
  const appleChips = new Map<string, Part>()
  const entries: Part[] = []
  for (const table of tables) {
    for (const line of table) {
      const [category, slug, vendor, name, year, checked, a, b, c, d, e, f] = line.split('|')
      const kind = categories[category as keyof typeof categories]
      const item: Part = {
        kind,
        name,
        vendor,
        source: 'https://gettechapi.github.io/TechAPI/v1/' + category + '/' + slug + '/index.json',
        year: Number(year) || undefined,
        verified: checked === '1',
      }
      switch (kind) {
        case 'cpu':
          item.cores = Number(a) || undefined
          item.threads = Number(b) || undefined
          item.architecture = c || undefined
          item.socket = d || undefined
          item.segment = e || undefined
          item.gpu = f || undefined
          break
        case 'gpu':
          item.vram = Number(a) || undefined
          item.bandwidth = Number(b) || undefined
          item.tflops = Number(c) || undefined
          item.memoryType = d || undefined
          item.architecture = e || undefined
          item.segment = f || undefined
          break
        case 'soc':
          item.cores = Number(a) || undefined
          item.gpu = b || undefined
          item.architecture = c || undefined
          item.bandwidth = Number(d) || undefined
          if (vendor === 'Apple') appleChips.set(item.name, item)
          socs.set(slug, item)
          break
        case 'phone':
        case 'system': {
          item.ram = Number(a) || undefined
          item.os = b || undefined
          if (category === 'laptops') {
            item.segment = 'laptop'
            item.cpu = c || undefined
            item.gpu = d || undefined
            item.cores = Number(e) || undefined
            item.threads = Number(f) || undefined
            const chip = appleChips.get(c)
            if (chip && !/^Apple M[345] Max$/.test(c)) item.bandwidth = chip.bandwidth
          } else {
            // Mobile rows refer to a SoC by exact upstream slug.
            const chip = socs.get(c)
            if (!chip) throw Error('Missing SoC ' + c)
            item.segment = category === 'tablets' ? 'tablet' : 'phone'
            item.cpu = chip.name
            item.cores = chip.cores
            item.gpu = chip.gpu
            item.architecture = chip.architecture
          }
          break
        }
      }
      entries.push(item)
    }
  }
  return entries
}

export const parts: Part[] = load()

import { useState, useMemo, useDeferredValue } from 'react'
import {
  Search,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Smartphone,
  Cpu,
  Gpu,
  Monitor,
  MemoryStick,
} from 'lucide-react'
import { parts, systemsVersion } from '../data/systems.ts'
import type { Part } from '../data/systems.ts'
import { partIndex, findParts } from '../data/search.ts'
import { useFit } from './state.ts'
import { Link } from './shared.tsx'
const position = partIndex(parts)
const icons = { phone: Smartphone, cpu: Cpu, gpu: Gpu, soc: MemoryStick, system: Monitor }
export default function Directory({
  kind,
  initial,
  onSelect,
}: {
  kind: string
  initial: string
  onSelect: (p: Part) => void
}) {
  const { t, hardware } = useFit()
  const [category, categorySet] = useState(kind)
  const [query, setQuery] = useState(
    kind === 'phone' && hardware.device && /^(Android|iOS)$/.test(hardware.os)
      ? hardware.device
      : initial,
  )
  const [vendor, setVendor] = useState('')
  const [page, setPage] = useState(0)
  const q = useDeferredValue(query)
  const vendors = useMemo(
    () =>
      [...new Set(parts.filter((p) => !category || p.kind === category).map((p) => p.vendor))].sort(),
    [category],
  )
  const found = useMemo(() => findParts(position, q, category, vendor), [q, category, vendor])
  const cats: Record<string, string> = {
    phone: t('Smartphones', 'Smartphones'),
    cpu: 'CPU',
    gpu: 'GPU',
    soc: 'SoC',
    system: t('Laptops & tablets', 'Portables et tablettes'),
  }
  return (
    <section className="directory">
      <div className="filters">
        <div className="search">
          <Search />
          <input
            type="search"
            value={query}
            placeholder={t('Device, chip or socket', 'Appareil, puce ou socket')}
            aria-label={t('Find hardware', 'Rechercher du matériel')}
            onChange={(e) => {
              setPage(0)
              setQuery(e.target.value)
            }}
          />
        </div>
        <select
          aria-label={t('Product type', 'Type de produit')}
          value={category}
          onChange={(e) => {
            categorySet(e.target.value)
            setVendor('')
            setPage(0)
            setQuery('')
          }}
        >
          <option value="">{t('All hardware', 'Tout le matériel')}</option>
          {Object.entries(cats).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label={t('Manufacturer', 'Fabricant')}
          value={vendor}
          onChange={(e) => {
            setPage(0)
            setVendor(e.target.value)
          }}
        >
          <option value="">{t('All manufacturers', 'Tous les fabricants')}</option>
          {vendors.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <div className="between">
        <strong role="status">
          {found.length.toLocaleString()} / {parts.length.toLocaleString()} {t('records', 'fiches')}
        </strong>
        <small>{systemsVersion}</small>
      </div>
      <p>
        {t(
          'Choose a part to replace it or a device for a fresh profile. Confirm memory and select the backend before applying.',
          'Choisissez un composant à remplacer ou un appareil pour un nouveau profil. Vérifiez la mémoire et le moteur avant de valider.',
        )}
      </p>
      <div className="directoryList">
        {found.slice(page * 8, page * 8 + 8).map((p) => {
          const Icon = icons[p.kind]
          const specs = [
            p.cpu,
            p.gpu,
            p.cores ? p.cores + t(' cores', ' cœurs') : null,
            p.threads ? p.threads + ' threads' : null,
            p.ram ? p.ram + ' GiB RAM' : null,
            p.vram ? p.vram + ' GiB VRAM' : null,
            p.memoryType,
            p.bandwidth ? p.bandwidth + ' GB/s' : null,
            p.socket,
            p.os,
            !p.verified ? t('Unchecked', 'Non vérifié') : null,
          ]
            .filter(Boolean)
            .join(' · ')
          return (
            <div key={p.source} className="partLine">
              <button onClick={() => onSelect(p)}>
                <Icon />
                <span>
                  <strong>{p.name}</strong>
                  <small>{specs || cats[p.kind]}</small>
                </span>
                <ArrowRight />
              </button>
              <Link href={p.source}>{p.year || 'Source'}</Link>
            </div>
          )
        })}
      </div>
      {!found.length && (
        <p>
          {t(
            'No match. Try a shorter name or enter your own configuration below.',
            'Aucun résultat. Abrégez le nom ou saisissez votre configuration ci-dessous.',
          )}
        </p>
      )}
      <div className="between">
        <div className="credit">
          <Link href="https://github.com/GetTechAPI/TechAPI">Data from TechAPI</Link> ·{' '}
          <Link href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Link> ·{' '}
          {t('filtered and normalized', 'filtrées et normalisées')}
        </div>
        <div className="inline">
          <button
            className="icon"
            aria-label={t('Previous', 'Précédent')}
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          {page + 1} / {Math.max(1, Math.ceil(found.length / 8))}
          <button
            className="icon"
            aria-label={t('Next', 'Suivant')}
            disabled={(page + 1) * 8 >= found.length}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
    </section>
  )
}

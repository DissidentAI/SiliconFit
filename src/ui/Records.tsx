import { GpuGroups, gpuCount } from './GpuGroups.tsx'
import { DepthResults, PhoneResults } from './Measured.tsx'
import { measuredCount } from '../data/depth.ts'
import mobile from '../data/mobile-results.json' with { type: 'json' }
import { useEffect, useState, type ReactNode } from 'react'
import { ChevronDown, Download, Search, SlidersHorizontal } from 'lucide-react'
import {
  archive,
  external,
  highDispersion,
  qaSize,
  recordExport,
  selectRecords,
  sources,
  studySize,
  type Archive,
  type Facet,
  type Filters,
  type Measurement,
} from '../data/records.ts'
import { download, github, useFit } from './state.ts'
import { Link, Metrics } from './shared.tsx'
import './records.css'

export function Records({ approved, children }: { approved: number; children: ReactNode }) {
  const { t } = useFit()
  const tabs = [
    ['siliconfit', t('SiliconFit tests', 'Essais SiliconFit'), qaSize],
    ['cuda', t('CUDA depth', 'Cache CUDA'), measuredCount],
    ['mobile', t('Phone tests', 'Essais mobiles'), mobile.rows.length],
    ['external', t('External study', 'Étude externe'), studySize],
    ['groups', t('GPU groups', 'Groupes GPU'), gpuCount],
    ['community', t('Community', 'Communauté'), approved],
  ] as const
  const selected = () =>
    tabs.find(([id]) => location.hash === '#leaderboard/' + id)?.[0] ??
    (approved ? 'community' : 'siliconfit')
  const [group, setGroup] = useState(selected)
  useEffect(() => {
    const route = () => setGroup(selected())
    window.addEventListener('hashchange', route)
    return () => window.removeEventListener('hashchange', route)
  }, [approved])
  return (
    <>
      <div
        className="recordTabs"
        role="group"
        aria-label={t('Measurement source', 'Origine des mesures')}
      >
        {tabs.map(([id, name, count]) => (
          <button
            type="button"
            key={id}
            aria-pressed={id === group}
            onClick={() => {
              setGroup(id)
              location.hash = 'leaderboard/' + id
            }}
          >
            {name} <span>{count}</span>
          </button>
        ))}
      </div>
      {group === 'cuda' ? (
        <DepthResults />
      ) : group === 'mobile' ? (
        <PhoneResults />
      ) : group === 'groups' ? (
        <GpuGroups />
      ) : group === 'community' ? (
        children
      ) : (
        <StudyRecords key={group} group={group} />
      )}
    </>
  )
}

function StudyRecords({ group }: { group: Archive }) {
  const { t, lang } = useFit()
  const [rows] = useState(() => archive(group))
  const [query, search] = useState('')
  const [filters, set] = useState<Filters>({})
  const [limit, show] = useState(15)
  const [advanced, toggle] = useState(false)
  const filtered = selectRecords(rows, query, filters)
  const study = group === 'external'
  const captions = {
    backend: t('Backend', 'Moteur de calcul'),
    model: t('Model', 'Modèle'),
    os: t('System', 'Système'),
    quant: t('Quantization', 'Quantification'),
    cpu: 'CPU',
    gpu: 'GPU',
    ram: 'RAM',
    vram: 'VRAM',
    protocol: t('Protocol', 'Protocole'),
    context: t('Context', 'Contexte'),
    depth: t('Initial depth', 'Profondeur initiale'),
    arch: 'Architecture',
    tag: t('Release', 'Version publiée'),
    threads: t('Inference threads', 'Threads d’inférence'),
    logicalCPUs: t('Logical CPUs', 'Processeurs logiques'),
    generated: t('Generated tokens', 'Tokens générés'),
  }
  const primary: Facet[] = ['model', 'backend']
  const more: Facet[] = [
    'cpu',
    'gpu',
    'os',
    'quant',
    'protocol',
    'ram',
    'vram',
    'context',
    'depth',
    'arch',
    'tag',
    'threads',
    'logicalCPUs',
    'generated',
  ]
  const selected = more.filter((k) => filters[k]).length
  function facet(k: Facet) {
    const values = [...new Set(rows.map((r) => r[k]).filter((v) => v != null))].sort((a, b) =>
      String(a).localeCompare(String(b), lang, { numeric: true }),
    )
    if (!values.length) return null
    return (
      <label key={k}>
        {captions[k]}
        <select
          value={filters[k] || ''}
          onChange={(e) => {
            set({ ...filters, [k]: e.target.value })
            show(15)
          }}
        >
          <option value="">{t('All', 'Tout')}</option>
          {values.map((v) => (
            <option key={v} value={v}>
              {v}
              {k === 'ram' || k === 'vram' ? ' ' + rows[0].unit : ''}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <section className="recordDirectory">
      <p>
        {study
          ? t(
              'Published CPU and GPU measurements. The llama-bench rows show a mean and, when available, a standard deviation.',
              'Mesures CPU et GPU publiées. Les lignes llama-bench indiquent la moyenne et, si disponible, l’écart-type.',
            )
          : t(
              'CPU and Metal tests on virtual machines and hosted runners. Each row shows a median and its median absolute deviation (MAD).',
              'Tests CPU et Metal sur machines virtuelles et serveurs hébergés. Chaque ligne indique la médiane et l’écart absolu médian (MAD).',
            )}{' '}
        {t(
          'Open a row for the configuration. Different workloads are kept unranked.',
          'Ouvrez une ligne pour consulter la configuration. Les tests distincts restent hors classement.',
        )}
      </p>
      {study && (
        <p className="recordCredit">
          <Link href={external.source}>Khadim Hussain (2026)</Link> ·{' '}
          <Link href={external.license}>CC BY 4.0</Link>
          {' · '}
          {t(
            'Selected fields and normalized hardware labels.',
            'Champs sélectionnés et libellés du matériel normalisés.',
          )}
        </p>
      )}
      <div className="recordFilters">
        <label>
          {t('Search measurements', 'Rechercher une mesure')}
          <span>
            <Search />
            <input
              type="search"
              placeholder={study ? 'RTX 4050, Llama…' : 'SmolLM2, Linux…'}
              value={query}
              onChange={(e) => {
                search(e.target.value)
                show(15)
              }}
            />
          </span>
        </label>
        {primary.map(facet)}
        <button
          aria-expanded={advanced}
          aria-controls="recordAdvanced"
          onClick={() => toggle(!advanced)}
        >
          <SlidersHorizontal /> {t('Filters', 'Filtres')}
          {selected > 0 && ' (' + selected + ')'}
        </button>
      </div>
      <div id="recordAdvanced" hidden={!advanced}>
        {more.map(facet)}
      </div>
      <div className="between recordTools">
        <span role="status">
          {filtered.length} / {rows.length} {t('series', 'séries')}
        </span>
        {(query || Object.values(filters).some(Boolean)) && (
          <button
            className="text"
            onClick={() => {
              set({})
              search('')
              show(15)
            }}
          >
            {t('Reset', 'Réinitialiser')}
          </button>
        )}
        <button
          className="text"
          disabled={!filtered.length}
          onClick={() =>
            download('siliconfit-' + group + '-measurements.json', recordExport(group, filtered))
          }
        >
          <Download /> JSON
        </button>
      </div>
      {!filtered.length && (
        <p>{t('No series match these filters.', 'Aucune série ne correspond aux filtres.')}</p>
      )}
      {filtered.slice(0, limit).map((r) => (
        <Reading key={rows.indexOf(r)} r={r} />
      ))}
      {filtered.length > limit && (
        <button className="moreRecords" onClick={() => show(limit + 15)}>
          {t('Show more', 'Voir plus')}
          <ChevronDown />
        </button>
      )}
      <p>
        {t(
          'A dash marks missing or inapplicable data. Several series can come from one machine.',
          'Un tiret signale une donnée absente ou sans objet. Le décompte porte sur les séries. Une machine peut apparaître plusieurs fois.',
        )}{' '}
        <Link href={github + '/blob/main/docs/records.md'}>
          {t('Methods and privacy', 'Méthodes et confidentialité')}
        </Link>
      </p>
    </section>
  )
}

function Reading({ r }: { r: Measurement }) {
  const { t, lang } = useFit()
  const study = r.series === 'consumer'
  const noisy = highDispersion(r)
  const statistic = study
    ? r.engine === 'ollama'
      ? t('Reported', 'Débit publié')
      : t('Mean', 'Moyenne')
    : t('Median', 'Médiane')
  const deviation = study ? t('SD', 'Écart-type') : 'MAD'
  const number = (value: number | null) =>
    value === null
      ? '—'
      : value.toLocaleString(lang, { maximumSignificantDigits: Number.isInteger(value) ? 8 : 4 })
  const system = [r.os, r.arch].filter(Boolean).join(' ')
  const workload =
    r.backend === 'CPU'
      ? r.threads === null
        ? t('Default threads', 'Threads par défaut')
        : r.threads + ' thread' + (r.threads > 1 ? 's' : '')
      : (r.split ??
        (r.cpuExperts
          ? r.cpuExperts + t(' MoE layers on CPU', ' couches MoE sur CPU')
          : '-ngl ' + r.gpuLayers))
  const hardware = r.backend === 'CPU' ? r.cpu : r.gpu
  const source = r.series === 'consumer' ? external.source : sources[r.series] + (r.tag ?? '')
  const names = {
    metal: t('Metal timings', 'Chronométrages Metal'),
    cpu: t('CPU study', 'Étude CPU'),
    depth: t('Cache study', 'Étude du cache'),
    alpha: t('Alpha launcher', 'Lanceur alpha'),
    native: t('Initial matrix', 'Matrice initiale'),
    single: t('One-anchor study', 'Étude à une mesure de référence'),
    paired: t('Two-anchor study', 'Étude à deux mesures de référence'),
    package: r.tag,
    consumer: t('External study', 'Étude externe'),
  }
  const heading = r.depth === null ? t('Context', 'Contexte') : t('Depth', 'Profondeur')
  const memory = (n: number | null) => (n ? n + ' ' + r.unit : '—')
  const format = (n: number | undefined | null) => n ?? '—'
  return (
    <details className="record">
      <summary>
        <span>
          <strong>{r.model}</strong>
          <small>
            {r.quant || '—'} · {heading} {number(r.depth ?? r.context)}
          </small>
        </span>
        <span>
          <b>{hardware || system}</b>
          <small>{hardware ? system + ' · ' + r.backend : r.backend + ' · ' + names[r.series]}</small>
        </span>
        <span className="recordPlan">
          <b>{r.engine}</b>
          <small>{workload}</small>
        </span>
        <span>
          <b>{number(r.tps)} tok/s</b>
          {noisy && (
            <small className="recordWarning">{t('High variability', 'Forte dispersion')}</small>
          )}
          <small>
            {deviation} {number(r.spread)} · n = {r.repeats}
          </small>
        </span>
        <ChevronDown />
      </summary>
      <div className="recordDetail">
        <Metrics
          items={[
            [t('System', 'Système'), system],
            ['CPU', r.cpu ?? '—'],
            ['GPU', r.gpu ?? '—'],
            ['RAM', memory(r.ram)],
            ['VRAM', memory(r.vram)],
            [t('Backend', 'Moteur de calcul'), r.backend],
            [t('Logical CPUs', 'Processeurs logiques'), format(r.logicalCPUs)],
            [t('Inference threads', 'Threads d’inférence'), format(r.threads)],
            [t('GPU layers', 'Couches GPU'), format(r.gpuLayers)],
            ...(r.cpuExperts == null
              ? []
              : [[t('MoE layers on CPU', 'Couches MoE sur CPU'), r.cpuExperts] as [string, number]]),
            ...(r.split ? [[t('Placement', 'Répartition'), r.split] as [string, string]] : []),
          ]}
        />
        <Metrics
          items={[
            [t('Protocol', 'Protocole'), r.protocol],
            [t('Runtime', 'Moteur'), r.engine + ' ' + r.version.split('-')[0]],
            [t('Context', 'Contexte'), number(r.context)],
            [t('Initial depth', 'Profondeur initiale'), number(r.depth)],
            [t('KV cache', 'Cache KV'), r.cache ?? '—'],
            ['Flash attention', r.flash ?? '—'],
            [t('Batch', 'Lot'), format(r.batch)],
            [t('Input / output tokens', 'Tokens entrée / sortie'), r.prompt + ' / ' + r.generated],
            [
              t('Prompt speed', 'Débit initial'),
              r.promptTps === null ? '—' : number(r.promptTps) + ' tok/s',
            ],
            [t('Generation', 'Génération') + ' · ' + statistic, number(r.tps) + ' tok/s'],
          ]}
        />
      </div>
      {noisy && r.spread !== null && (
        <p className="recordWarning">
          {t('MAD is ', 'La MAD représente ')}
          {(r.spread / r.tps).toLocaleString(lang, { style: 'percent', maximumFractionDigits: 1 })}
          {t(
            ' of the median. Repeat before comparing speeds.',
            ' de la médiane. Répétez le test avant de comparer les débits.',
          )}
        </p>
      )}
      {r.revision && <small>SHA-256 · {r.revision}</small>}
      {r.series === 'metal' && (
        <p className="paired">
          {t(
            'Hosted macOS 15.8.3. MTL0 selected, 6/6 layers offloaded, nonzero Metal compute and KV buffers. The physical GPU is unknown. This tiny test cannot predict large-model performance.',
            'macOS 15.8.3 hébergé. MTL0 sélectionné, 6 couches sur 6 transférées, tampons de calcul et de cache KV Metal actifs. GPU physique inconnu. Ce test miniature ne prédit pas les performances des grands modèles.',
          )}
        </p>
      )}
      {r.series === 'cpu' && (
        <small>{t('Input excludes cached tokens.', 'L’entrée exclut les tokens en cache.')}</small>
      )}
      {r.gpu === 'Intel Arc 140T' && (
        <small>
          {t('Graphics memory is shared with RAM.', 'La mémoire graphique est partagée avec la RAM.')}
        </small>
      )}
      <div className="between">
        <span>{r.date}</span>
        <Link href={source}>{names[r.series]}</Link>
      </div>
    </details>
  )
}

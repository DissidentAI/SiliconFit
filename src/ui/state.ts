import { useEffect, useMemo, useState, createContext, useContext, useRef } from 'react'
import type { Hardware, Progress, Installed, Run, Options } from '../contracts.ts'
import { reviewHistory } from '../evidence.ts'
import { type Prediction, recommend } from '../engine/index.ts'
import { example } from '../profile.ts'

export const github = 'https://github.com/DissidentAI/SiliconFit'
const token = document.querySelector<HTMLMetaElement>('meta[name=sf-session]')?.content
export const desktop = !!token
export async function call<T>(
  action: string,
  data: object = {},
  signal?: AbortSignal,
  onProgress?: (p: Progress) => void,
): Promise<T> {
  if (!token) throw Error('Desktop required')
  const response = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-SiliconFit': token },
    body: JSON.stringify({ action, ...data }),
    signal,
  })
  if (!response.ok || !response.body)
    throw Error(
      response.status === 409 ? 'Another task is running' : 'Request failed (' + response.status + ')',
    )
  let buffer = ''
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop()!
    for (const line of lines) {
      const item = JSON.parse(line)
      if (item.error) throw Error(item.error)
      if (item.progress) onProgress?.(item.progress)
      if ('result' in item) return item.result
    }
  }
  throw Error('Local connection interrupted')
}
export function download(name: string, value: unknown) {
  const a = document.createElement('a')
  a.download = name
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }),
  )
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export const num = (v?: number | null, d = 2) => (v == null ? '—' : String(+v.toPrecision(d)))
export const range = (v?: [number, number] | null, suffix = '') =>
  !v ? '—' : v.map((x) => num(x, x >= 100 ? 3 : 2)).join(' – ') + suffix
export const labels: Record<string, [string, string]> = {
  overview: ['Overview', 'Vue d’ensemble'],
  discover: ['Discover', 'Explorer'],
  compare: ['Compare', 'Comparer'],
  lab: ['Hardware Lab', 'Simulateur'],
  benchmark: ['Benchmark', 'Benchmark'],
  models: ['My Models', 'Mes modèles'],
  leaderboard: ['Leaderboard', 'Classement'],
  download: ['Download desktop', 'Télécharger'],
  docs: ['Documentation', 'Documentation'],
  settings: ['Settings', 'Réglages'],
  library: ['Model database', 'Base des modèles'],
  phones: ['Smartphones', 'Smartphones'],
  general: ['General assistant', 'Assistant généraliste'],
  coding: ['Programming', 'Programmation'],
  reasoning: ['Reasoning & math', 'Raisonnement et maths'],
  science: ['Scientific research', 'Recherche scientifique'],
  agents: ['AI agents', 'Agents IA'],
  documents: ['Document analysis', 'Analyse documentaire'],
  rag: ['RAG', 'RAG'],
  writing: ['Content creation', 'Création de contenu'],
  translation: ['Translation', 'Traduction'],
  multimodal: ['Multimodal', 'Multimodalité'],
  speed: ['Maximum speed', 'Vitesse maximale'],
  quality: ['Maximum quality', 'Qualité maximale'],
  energy: ['Low power', 'Faible consommation'],
  balanced: ['Best balance', 'Meilleur compromis'],
  excellent: ['Excellent', 'Excellent'],
  good: ['Good', 'Bon'],
  limited: ['Limited', 'Limité'],
  experimental: ['Experimental', 'Expérimental'],
  incompatible: ['Incompatible', 'Incompatible'],
  theoretical: ['Theoretical', 'Théorique'],
  calibrated: ['Calibrated', 'Calibrée'],
  unknown: ['Unknown', 'Inconnu'],
  low: ['Low', 'Faible'],
  medium: ['Medium', 'Moyen'],
  high: ['High', 'Élevé'],
  task: ['Designed for this use case.', 'Adapté à cet usage.'],
  context: ['Requested context exceeds model limit.', 'Le contexte dépasse la limite du modèle.'],
  memory: [
    'Memory budget exceeded. Reduce context or try a smaller quantization.',
    'Mémoire insuffisante. Réduisez le contexte ou la taille des poids.',
  ],
  'unknown-memory': ['Memory information incomplete.', 'Informations mémoire incomplètes.'],
  storage: [
    'Insufficient disk for a new download.',
    'Espace insuffisant pour un nouveau téléchargement.',
  ],
  mobile: [
    'Mobile memory scenario only. Runtime, thermal limits and speed are unverified.',
    'Simulation mémoire mobile. Moteur, limites thermiques et débit non vérifiés.',
  ],
  backend: ['Backend support unverified.', 'Accélération non vérifiée.'],
  'multi-gpu': ['Multi-GPU split unverified.', 'Répartition multi-GPU incertaine.'],
  shared: ['Shared graphics memory, capacity uncertain.', 'Capacité graphique partagée incertaine.'],
  partial: [
    'Partial GPU offload. CPU bandwidth matters.',
    'Déchargement GPU partiel. Le débit CPU compte.',
  ],
  headroom: [
    'Little memory left. Close other applications.',
    'Peu de marge. Fermez les autres applications.',
  ],
  bandwidth: [
    'Enter memory bandwidth or calibrate to estimate speed.',
    'Renseignez la bande passante ou calibrez pour estimer la vitesse.',
  ],
  sparse: [
    'Only active experts contribute to the throughput estimate.',
    'Seuls les experts actifs participent à l’estimation du débit.',
  ],
  window: ['Conservative full-context KV budget.', 'Budget KV prudent sur tout le contexte.'],
  'compute-unknown': ['Compute ceiling unavailable.', 'Plafond de calcul inconnu.'],
  'no-power': ['Supply system watts for energy estimates.', 'Indiquez la puissance du système.'],
  capability: ['No verified vision capability.', 'Aucune capacité visuelle vérifiée.'],
}
type Pair = { run: Run; hardware: Hardware }
function preference(key: string, fallback: string) {
  try {
    return localStorage.getItem('sf.' + key) || fallback
  } catch {
    return fallback
  }
}
const route = () => {
  const s = location.hash.slice(1)
  if (s.startsWith('leaderboard/')) return 'leaderboard'
  return [
    'overview',
    'discover',
    'lab',
    'compare',
    'models',
    'benchmark',
    'leaderboard',
    'download',
    'docs',
    'settings',
    'library',
    'phones',
  ].includes(s)
    ? s
    : 'overview'
}
export function useApp() {
  const [page, setPage] = useState(route)
  const [lang, setLang] = useState(() =>
    preference('lang', navigator.language.startsWith('fr') ? 'fr' : 'en'),
  )
  const [theme, setTheme] = useState(() => preference('theme', 'light'))
  const t = (en: string, fr: string) => (lang === 'fr' ? fr : en)
  const l = (key: string) => (labels[key] ? t(...labels[key]) : key)
  const [hardware, update] = useState<Hardware>(example)
  const [source, setSource] = useState<'detected' | 'simulated' | 'imported' | 'browser'>('simulated')
  const [previous, setPrevious] = useState<Hardware | null>(null)
  const [goal, setGoal] = useState('general')
  const [options, setOptions] = useState<Options>({ mode: 'quick', context: 4096 })
  const [selection, select] = useState<string[]>([])
  const [detail, inspect] = useState<string | null>(null)
  const [installed, setInstalled] = useState<Installed[] | null>(null)
  const [active, setActive] = useState('')
  const [records, setRecords] = useState<Pair[]>([])
  const [runtime, setRuntime] = useState('unknown')
  const [occupied, setOccupied] = useState<number | null>(null)
  const { calibration, audit } = useMemo(
    () => reviewHistory(records, runtime, options),
    [records, runtime, options],
  )
  const [error, fail] = useState('')
  const [price, setPrice] = useState<number | null>(null)
  const [tariff, setTariff] = useState(0.25)
  const [volume, setVolume] = useState(100000)
  const [loading, setLoading] = useState(desktop)
  const [progress, setProgress] = useState<Progress | null>(null)
  const controller = useRef<AbortController | null>(null)
  function apply(h: Hardware, kind: typeof source) {
    if (kind === 'simulated') setPrevious(hardware)
    else setPrevious(null)
    update(h)
    setSource(kind)
  }
  const rows = useMemo(
    () =>
      recommend(
        hardware,
        goal,
        options.context,
        source === 'detected' ? calibration : [],
        occupied ?? undefined,
      ),
    [hardware, goal, options.context, source, calibration, occupied],
  )
  const toggle = (id: string) =>
    select((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]))
  function go(key: string) {
    inspect(null)
    location.hash = key
  }
  function report(e: unknown) {
    fail(e instanceof Error ? e.message : String(e))
  }
  async function refresh() {
    await Promise.all([
      call<Installed[]>('inventory')
        .then(setInstalled)
        .catch(() => setInstalled(null)),
      call<{ records: Pair[]; runtime: string }>('history')
        .then((x) => {
          setRecords(x.records)
          setRuntime(x.runtime)
        })
        .catch(report),
    ])
  }
  async function detect() {
    setLoading(true)
    try {
      apply(await call<Hardware>('scan'), 'detected')
    } catch (e) {
      report(e)
    } finally {
      setLoading(false)
    }
  }
  async function job<T>(action: string, data: object, stream?: (e: Progress) => void) {
    if (controller.current) return
    const c = new AbortController()
    controller.current = c
    setProgress({})
    fail('')
    try {
      const result = await call<T>(action, data, c.signal, (p) => {
        if (!p.text) setProgress(p)
        stream?.(p)
      })
      if (action !== 'chat') await refresh()
      return result
    } catch (e) {
      if (!c.signal.aborted) report(e)
    } finally {
      setProgress(null)
      controller.current = null
    }
  }
  useEffect(() => {
    const onHash = () => {
      setPage(route())
      inspect(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    if (desktop) {
      void detect()
      void refresh()
    }
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('sf.lang', lang)
      localStorage.setItem('sf.theme', theme)
    } catch {}
  }, [lang, theme])
  useEffect(() => {
    document.title =
      'SiliconFit — ' +
      (page === 'overview'
        ? t('Find local AI models for your hardware', 'Trouvez des modèles pour votre ordinateur')
        : l(page))
  }, [page, lang])
  return {
    page,
    t,
    l,
    lang,
    setLang,
    theme,
    setTheme,
    hardware,
    source,
    apply,
    previous,
    goal,
    setGoal,
    options,
    setOptions,
    selection,
    select,
    toggle,
    detail,
    inspect,
    installed,
    active,
    setActive,
    records,
    calibration,
    occupied,
    setOccupied,
    audit,
    error,
    fail,
    report,
    price,
    setPrice,
    tariff,
    setTariff,
    volume,
    setVolume,
    loading,
    progress,
    job,
    cancel: () => controller.current?.abort(),
    detect,
    refresh,
    go,
    rows,
  }
}
export const State = createContext<ReturnType<typeof useApp> | null>(null)
export const useFit = () => useContext(State)!
export function unique(rows: Prediction[], key: 'family' | 'name') {
  const seen = new Set<string>()
  return rows.filter(({ model: m }) => {
    if (seen.has(m[key])) return false
    seen.add(m[key])
    return true
  })
}

import { useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import {
  House,
  Search,
  Scale,
  Cpu,
  Smartphone,
  Database,
  ChartNoAxesColumnIncreasing,
  Layers,
  Trophy,
  Download,
  BookOpen,
  Settings2,
  Menu,
  X,
  type LucideIcon,
} from 'lucide-react'
import '@fontsource-variable/inter'
import './style.css'
import { State, useApp, useFit } from './state.ts'
import { Catalog, Details, OverviewActions } from './Models.tsx'
import { Lab, Compare } from './Lab.tsx'
import { Runtime } from './Runtime.tsx'
import { Docs, Downloads, Settings, Leaderboard } from './Pages.tsx'

const ModelIndex = lazy(() => import('./ModelIndex.tsx'))
const links: Record<string, LucideIcon> = {
  overview: House,
  discover: Search,
  library: Database,
  compare: Scale,
  lab: Cpu,
  phones: Smartphone,
  benchmark: ChartNoAxesColumnIncreasing,
  models: Layers,
  leaderboard: Trophy,
  download: Download,
  docs: BookOpen,
  settings: Settings2,
}
function Rail() {
  const { page, l, t, selection } = useFit()
  const [open, set] = useState(false)
  return (
    <>
      <div className="mobile">
        <button className="icon" aria-label="Menu" onClick={() => set(true)}>
          <Menu />
        </button>
        <Brand />
      </div>
      {open && <button aria-label={t('Close', 'Fermer')} className="veil" onClick={() => set(false)} />}
      <nav className={open ? 'opened' : ''} onClick={() => set(false)}>
        <Brand />
        {Object.entries(links).map(([key, Icon]) => (
          <a
            className={page === key ? 'active' : ''}
            aria-current={page === key ? 'page' : undefined}
            href={'#' + key}
            key={key}
          >
            <Icon />
            {l(key)}
            {key === 'compare' && selection.length > 0 && <small>{selection.length}</small>}
          </a>
        ))}
      </nav>
    </>
  )
}
function Brand() {
  return (
    <a className="brand" href="#overview">
      <img src="./mark.svg" alt="" />
      SiliconFit
    </a>
  )
}
function App() {
  const state = useApp()
  const { page, l, t, rows, detail, error, fail, progress, cancel, loading } = state
  const current = rows.find((p) => p.model.id === detail)
  const views: Record<string, React.ReactNode> = {
    overview: <Catalog overview />,
    discover: <Catalog />,
    compare: <Compare />,
    lab: <Lab />,
    phones: <Lab phones />,
    library: (
      <Suspense fallback={<p role="status">{t('Loading…', 'Chargement…')}</p>}>
        <ModelIndex />
      </Suspense>
    ),
    benchmark: <Runtime bench />,
    models: <Runtime bench={false} />,
    leaderboard: <Leaderboard />,
    settings: <Settings />,
    docs: <Docs />,
    download: <Downloads />,
  }
  return (
    <State.Provider value={state}>
      <Rail />
      <main>
        <header>
          <h1>{l(page)}</h1>
          {page === 'overview' && <OverviewActions />}
        </header>
        {error && (
          <div role="alert" className="notice between">
            {error}
            <button className="icon" onClick={() => fail('')}>
              <X />
            </button>
          </div>
        )}
        {progress && (
          <div role="status" className="notice between">
            {progress.status || t('Running…', 'En cours…')}
            <progress max={progress.total} value={progress.completed} />
            <button onClick={cancel}>{t('Cancel', 'Annuler')}</button>
          </div>
        )}
        {loading ? (
          <p role="status">{t('Detecting hardware…', 'Détection du matériel…')}</p>
        ) : (
          <div key={page} className="view">
            {views[page]}
          </div>
        )}
      </main>
      {current && <Details key={current.model.id} p={current} />}
    </State.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

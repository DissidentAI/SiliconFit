import { isMobile, systemBudget } from '../engine/memory.ts'
import { DetectBrowser } from './BrowserScan.tsx'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronRight,
  Cpu,
  Gpu,
  MemoryStick,
  Search,
  X,
  SlidersHorizontal,
  Upload,
  RefreshCw,
  Database,
} from 'lucide-react'
import { energy, type Prediction } from '../engine/index.ts'
import { profile } from '../profile.ts'
import { useFit, range, num, desktop, unique } from './state.ts'
import { Goal, Status, Mark, Metrics, Link } from './shared.tsx'

export function OverviewActions() {
  const { go, t, apply, fail, detect } = useFit()
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="actions">
      {!desktop && <DetectBrowser />}
      {desktop && (
        <button onClick={detect}>
          <RefreshCw />
          {t('Rescan', 'Détecter')}
        </button>
      )}
      <input
        hidden
        type="file"
        accept="application/json,.json"
        ref={ref}
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          try {
            if (file.size > 131072) throw Error()
            apply(profile.parse(JSON.parse(await file.text())), 'imported')
            fail('')
          } catch {
            fail(
              t(
                'Invalid hardware report. Import a SiliconFit scan in JSON format.',
                'Rapport invalide. Importez une détection SiliconFit au format JSON.',
              ),
            )
          }
        }}
      />
      <button onClick={() => ref.current?.click()}>
        <Upload />
        {t('Import report', 'Importer')}
      </button>
      <button className="primary" onClick={() => go('lab')}>
        <SlidersHorizontal />
        {t('Edit hardware', 'Modifier')}
      </button>
    </div>
  )
}
function Profile() {
  const { hardware: h, t, l, source } = useFit()
  const g = h.gpus[0]
  return (
    <section className="profile">
      <div className="art">
        <img src="./chip.webp" alt="" />
      </div>
      <div className="profileData">
        <div className="profileTitle">
          <h3>{h.device || t('Hardware profile', 'Configuration')}</h3>
          <span className="status">
            {source === 'browser'
              ? t('Browser', 'Navigateur')
              : source === 'detected'
                ? t('Detected', 'Détectée')
                : source === 'simulated'
                  ? t('Simulated', 'Simulée')
                  : t('Imported', 'Importée')}
          </span>
        </div>
        <div className="specs">
          <div>
            <Gpu />
            <small>GPU</small>
            <strong title={g?.name}>
              {h.gpus.length > 1 ? h.gpus.length + ' × ' : ''}
              {g?.name ?? (source === 'browser' ? l('unknown') : t('CPU only', 'CPU seul'))}
            </strong>
            <span>
              {g
                ? g.memory === 'dedicated'
                  ? num(g.vramGB, 3) + ' GiB VRAM'
                  : g.memory === 'unified'
                    ? t('Unified', 'Unifiée')
                    : g.memory === 'shared'
                      ? t('Shared', 'Partagée')
                      : l('unknown')
                : h.backend}
            </span>
          </div>
          <div>
            <Cpu />
            <small>CPU</small>
            <strong title={h.cpu}>{h.cpu === 'Unknown' ? l('unknown') : h.cpu}</strong>
            <span>
              {h.cores != null
                ? h.cores + t(' cores', ' cœurs')
                : h.threads
                  ? h.threads + t(' threads', ' fils')
                  : l('unknown')}
            </span>
          </div>
          <div>
            <MemoryStick />
            <small>{t('Memory', 'Mémoire')}</small>
            <strong>{h.ramGB ? num(h.ramGB, 3) + ' GiB' : l('unknown')}</strong>
            <span>
              {g?.memory === 'unified' ? t('Unified', 'Unifiée') : t('System RAM', 'RAM système')}
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
export function Catalog({ overview = false }: { overview?: boolean }) {
  const {
    t,
    l,
    rows,
    hardware: h,
    selection,
    toggle,
    select,
    inspect,
    go,
    options,
    installed,
    goal,
  } = useFit()
  const [query, search] = useState(''),
    [fit, setFit] = useState(''),
    [quant, setQuant] = useState(''),
    [front, setFront] = useState(false)
  const matches = overview
    ? unique(
        rows.filter(
          (p) =>
            p.fit !== 'incompatible' &&
            !p.reasons.includes('capability') &&
            (!p.reasons.includes('storage') || installed?.some((x) => x.id === p.model.id)),
        ),
        goal === 'multimodal' ? 'name' : 'family',
      ).slice(0, 5)
    : rows.filter(
        (p) =>
          (!fit || p.fit === fit) &&
          (!quant || p.model.quant === quant) &&
          (!front || p.pareto) &&
          [p.model.name, p.model.id, p.model.publisher, p.model.license]
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase().trim()),
      )
  const gpu = !isMobile(h) && h.backend !== 'CPU' && h.gpus.some((g) => g.memory === 'dedicated')
  const total = gpu
    ? h.gpus.some((g) => g.memory === 'dedicated' && g.vramGB === null)
      ? null
      : h.gpus.reduce((n, g) => n + (g.memory === 'dedicated' ? g.vramGB || 0 : 0), 0)
    : isMobile(h) || h.appLimitGB != null
      ? systemBudget(h)
      : h.ramGB
  const all = !!matches.length && matches.every((p) => selection.includes(p.model.id))
  return (
    <>
      {overview && <Profile />}
      {!overview && (
        <button className="text" onClick={() => go('library')}>
          <Database />
          {l('library')} · Ollama & Hugging Face
          <ArrowRight />
        </button>
      )}
      {overview && (isMobile(h) || h.ramGB === null) && (
        <p>
          {systemBudget(h) === null ? (
            t(
              'Enter a RAM budget in Hardware Lab to check fit.',
              'Indiquez la RAM dans le simulateur pour vérifier la compatibilité.',
            )
          ) : (
            <>
              {isMobile(h) && l('mobile')}{' '}
              <strong>
                {t('App budget', 'Budget appli')} · {num(systemBudget(h), 3)} GiB
              </strong>
            </>
          )}
        </p>
      )}
      <div className="sectionTitle">
        <h2>
          {overview
            ? t('Recommended models', 'Modèles recommandés')
            : matches.length + t(' variants', ' variantes')}
        </h2>
        <Goal />
      </div>
      {!overview && (
        <div className="filters">
          <div className="search">
            <Search />
            <input
              type="search"
              placeholder={t('Search models or publishers', 'Modèle ou éditeur')}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <select aria-label="Fit" value={fit} onChange={(e) => setFit(e.target.value)}>
            <option value="">{t('All fits', 'Compatibilité')}</option>
            {['excellent', 'good', 'limited', 'experimental', 'incompatible'].map((f) => (
              <option value={f} key={f}>
                {l(f)}
              </option>
            ))}
          </select>
          <select aria-label="Quantization" value={quant} onChange={(e) => setQuant(e.target.value)}>
            <option value="">{t('All quants', 'Quantification')}</option>
            {[...new Set(rows.map((r) => r.model.quant))].sort().map((q) => (
              <option key={q}>{q}</option>
            ))}
          </select>
          <label className="inline">
            <input type="checkbox" checked={front} onChange={(e) => setFront(e.target.checked)} />
            Pareto
          </label>
        </div>
      )}
      <div className="list">
        <div className="row columns">
          <input
            type="checkbox"
            aria-label={t('Select visible models', 'Sélectionner les modèles visibles')}
            checked={all}
            disabled={!matches.length}
            onChange={() =>
              select(
                all
                  ? selection.filter((id) => !matches.some((p) => p.model.id === id))
                  : [...new Set([...selection, ...matches.map((p) => p.model.id)])],
              )
            }
          />
          <span>{t('Model', 'Modèle')}</span>
          <span>{t('Fit', 'Compatibilité')}</span>
          <span>{t('Est. speed', 'Débit estimé')}</span>
          <span>
            {gpu ? 'VRAM' : 'RAM'} {t('usage', 'utilisée')}
          </span>
        </div>
        {matches.map((p) => {
          const m = p.model
          const used = gpu ? p.vramGB : p.ramGB
          return (
            <div
              key={m.id}
              className={'row result ' + (selection.includes(m.id) ? 'picked' : '')}
              onClick={() => inspect(m.id)}
              data-model={m.id}
            >
              <input
                type="checkbox"
                aria-label={t('Compare ', 'Comparer ') + m.id}
                checked={selection.includes(m.id)}
                onClick={(e) => e.stopPropagation()}
                onChange={() => toggle(m.id)}
              />
              <button className="identity" aria-label={m.name + ' ' + m.quant}>
                <Mark family={m.family} />
                <span>
                  <strong>{m.name}</strong>
                  <small>
                    {m.quant} <b>·</b> {num(m.paramsB, 2)}B {t('params', 'param.')}
                  </small>
                </span>
              </button>
              <Status fit={p.fit} />
              <div className="rate">
                {p.speed ? range(p.speed, ' tok/s') : l('unknown')}
                {p.basis === 'calibrated' && <small>{l(p.basis)}</small>}
              </div>
              <div className="usage">
                {used !== null && !!total && (
                  <div className="meter">
                    <i
                      style={{
                        width: Math.min(100, (Math.ceil((used / total) * 12) * 100) / 12) + '%',
                      }}
                    />
                  </div>
                )}
                <span>
                  {num(used)} / {num(total, 3)} GiB
                </span>
              </div>
              <ChevronRight className="chev" />
            </div>
          )
        })}
      </div>
      {!matches.length && overview ? (
        <p>
          {t(
            'No installable match. Check memory, disk and context in Hardware Lab.',
            'Aucun modèle installable. Vérifiez la mémoire, le disque et le contexte.',
          )}
        </p>
      ) : (
        !matches.length && (
          <p>{t('No models match these filters.', 'Aucun modèle ne correspond à ces filtres.')}</p>
        )
      )}
      <div className="listFoot">
        {overview && (
          <button className="text" onClick={() => go('discover')}>
            {t('Explore all models', 'Explorer les modèles')} <ArrowRight />
          </button>
        )}
        <button className="muted text" onClick={() => go('docs')}>
          {t('Estimates', 'Estimations')} · {h.backend} · {options.context} {t('tokens', 'tokens')}
        </button>
      </div>
      {selection.length > 0 && (
        <div className="selection">
          <button className="text" onClick={() => select([])}>
            <X />
            {t('Clear', 'Effacer')}
          </button>
          <button className="primary" onClick={() => go('compare')}>
            {l('compare')} ({selection.length}) <ArrowRight />
          </button>
        </div>
      )}
    </>
  )
}

export function Details({ p }: { p: Prediction }) {
  const {
    t,
    l,
    inspect,
    selection,
    toggle,
    rows,
    price,
    tariff,
    volume,
    hardware: h,
    options,
    go,
    installed,
    job,
    progress,
    setActive,
  } = useFit()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const { model: m } = p
  const variants = rows.filter((r) => r.model.name === m.name)
  const here = installed?.some((x) => x.id === m.id)
  const cost = p.speed && h.watts ? energy(p.speed, h.watts, tariff, volume) : null
  const [confirm, ask] = useState(false)
  return (
    <dialog
      ref={dialog}
      onCancel={() => inspect(null)}
      onClick={(e) => {
        if (e.target === dialog.current) inspect(null)
      }}
    >
      <article>
        <div className="between">
          <h2>
            <Mark family={m.family} />
            {m.name}
          </h2>
          <button aria-label={t('Close', 'Fermer')} className="icon" onClick={() => inspect(null)}>
            <X />
          </button>
        </div>
        <div className="between">
          <Status fit={p.fit} />
          <code>{m.id}</code>
        </div>
        <p>
          {p.reasons.map(l).join(' ')}{' '}
          {p.pareto
            ? t('On the Pareto frontier for this goal.', 'Sur le front de Pareto pour cet usage.')
            : ''}
        </p>
        <div className="actions">
          {variants.map((v) => (
            <button
              key={v.model.id}
              className={v.model.id === m.id ? 'active' : ''}
              onClick={() => inspect(v.model.id)}
            >
              {v.model.quant}
            </button>
          ))}
        </div>
        <p>
          {t(
            'Lower bit widths reduce weight size and can reduce accuracy. Speed depends on the runtime.',
            'Moins de bits réduisent la taille et parfois la précision. La vitesse dépend du moteur.',
          )}
        </p>
        <Metrics
          items={[
            [t('Generation', 'Génération') + ' · ' + l(p.basis), range(p.speed, ' tok/s')],
            [t('Prompt throughput', 'Débit du prompt'), range(p.promptSpeed, ' tok/s')],
            [
              t('Warm first token · 256 tokens', 'Premier token à chaud · 256 tokens'),
              range(p.ttftMs, ' ms'),
            ],
            ['RAM / VRAM', num(p.ramGB) + ' / ' + num(p.vramGB) + ' GiB'],
            [
              t('Mean occupancy · generation', 'Occupation moyenne · génération'),
              p.occupiedTokens + ' tokens',
            ],
            ['KV (F16) · ' + options.context, num(p.kvGB) + ' GiB'],
            [t('Runtime overhead', 'Surcoût moteur'), num(p.overheadGB) + ' GiB'],
            ['GPU offload', p.offload == null ? '—' : Math.round(p.offload * 100) + '%'],
            [t('Memory pressure risk', 'Risque de saturation'), l(p.risk)],
            [
              t('Context budget / model limit', 'Contexte possible / limite'),
              (p.maxContext ?? '—') + ' / ' + m.context,
            ],
            [t('Download', 'Téléchargement'), num(m.sizeGB, 3) + ' GB'],
            [t('Publisher', 'Éditeur'), m.publisher],
            [
              t('Architecture', 'Architecture'),
              m.architecture + ' · ' + (m.paramsB > m.activeB ? 'MoE' : 'Dense'),
            ],
            [
              t('Active / total parameters', 'Paramètres actifs / totaux'),
              num(m.activeB) + 'B / ' + num(m.paramsB) + 'B',
            ],
            [t('Languages', 'Langues'), m.languages.join(', ') || l('unknown')],
            [
              'Vision / Tools',
              [m.vision, m.tools]
                .map((x) => (x === null ? '?' : x ? t('Yes', 'Oui') : t('No', 'Non')))
                .join(' / '),
            ],
            [t('Updated', 'Mise à jour'), m.updated.slice(0, 10)],
            [
              t('License · check terms', 'Licence · voir conditions'),
              <Link href={m.source}>{m.license}</Link>,
            ],
            ['Ollama', <Link href={'https://ollama.com/library/' + m.id}>{m.quant}</Link>],
          ]}
        />
        {m.quality.map((q) => (
          <p key={q.protocol + q.metric}>
            {q.protocol} · {q.metric} {q.value} ·{' '}
            {t('publisher, base model', 'éditeur, modèle de base')}
          </p>
        ))}
        <h3>{t('System energy', 'Énergie du système')}</h3>
        {cost ? (
          <Metrics
            items={[
              [t('Per token', 'Par token'), range(cost.joulesPerToken, ' J')],
              ['256 tokens', range(cost.requestWh, ' Wh')],
              ['1M tokens', range(cost.millionKWh, ' kWh')],
              [t('Hourly', 'Par heure'), num(cost.hourEUR) + ' €'],
              ['€ / 1M tokens', range(cost.millionEUR)],
              [t('Per month', 'Par mois'), range(cost.monthlyEUR, ' €')],
              ['tok/s / €', price && p.speed ? range([p.speed[0] / price, p.speed[1] / price]) : '—'],
            ]}
          />
        ) : (
          <p>
            {t(
              'Add system watts and memory bandwidth in Hardware Lab.',
              'Indiquez la puissance du système et la bande passante dans le simulateur.',
            )}
          </p>
        )}
        <div className="actions">
          <button onClick={() => go('lab')}>{l('lab')}</button>
          <button onClick={() => toggle(m.id)}>
            {selection.includes(m.id) ? t('Remove from comparison', 'Retirer') : l('compare')}
          </button>
          {isMobile(h) ? (
            <p>
              {t(
                'Mobile simulation only. Installs and benchmarks run on desktop computers.',
                'Simulation mobile uniquement. Installation et benchmark sur ordinateur.',
              )}
            </p>
          ) : !desktop ? (
            <button className="primary" onClick={() => go('download')}>
              {l('download')}
            </button>
          ) : here ? (
            <button
              className="primary"
              onClick={() => {
                setActive(m.id)
                go('models')
              }}
            >
              {t('Open locally', 'Ouvrir en local')}
            </button>
          ) : (
            <button disabled={!!progress} className="primary" onClick={() => ask(true)}>
              {t('Install', 'Installer')}
            </button>
          )}
        </div>
        {confirm && (
          <section className="notice">
            <p>
              {t(
                'Download from Ollama to this computer? Check the license first.',
                'Télécharger depuis Ollama sur cet ordinateur ? Vérifiez la licence.',
              ) +
                ' ' +
                m.license +
                ' · ' +
                num(m.sizeGB, 3) +
                ' GB'}
            </p>
            <div className="actions">
              <button onClick={() => ask(false)}>{t('Cancel', 'Annuler')}</button>
              <button
                className="primary"
                onClick={() => {
                  inspect(null)
                  void job('pull', { id: m.id, confirmed: true }).then((result) => {
                    if (result) {
                      setActive(m.id)
                      go('models')
                    }
                  })
                }}
              >
                {t('Confirm download', 'Confirmer')}
              </button>
            </div>
          </section>
        )}
      </article>
    </dialog>
  )
}

import { adapterQuery } from '../data/search.ts'
import { changeOS, configure } from '../scenario.ts'
import { isMobile, systemBudget } from '../engine/memory.ts'
import { useState, lazy, Suspense } from 'react'
import { ArrowRight, Download, Database, Smartphone, X } from 'lucide-react'
import { type Hardware, type GPU } from '../contracts.ts'
import { predict, type Prediction } from '../engine/index.ts'
import { backend, profile, presets, example } from '../profile.ts'
import { Numeric, Status, Mark } from './shared.tsx'
import { num, range, download, useFit, unique } from './state.ts'

const Directory = lazy(() => import('./Directory.tsx'))
export function Lab({ phones = false }: { phones?: boolean }) {
  const [picker, pick] = useState<string | null>(phones ? 'phone' : null)
  const {
    hardware,
    options,
    setOptions,
    occupied,
    setOccupied,
    calibration,
    apply,
    go,
    rows,
    selection,
    t,
    l,
    price,
    setPrice,
    source,
    fail,
  } = useFit()
  const [draft, setDraft] = useState(hardware)
  const budget = systemBudget(draft)
  const adapter =
    source === 'browser' && draft === hardware && !isMobile(draft)
      ? adapterQuery(draft.gpus[0]?.name ?? '')
      : ''
  const [ctx, setCtx] = useState<number | null>(options.context)
  const [depth, setDepth] = useState(occupied)
  const [cost, setCost] = useState(price)
  const [id, setId] = useState(selection[0] || rows[0].model.id)
  const current = rows.find((p) => p.model.id === id)!
  const patch = (diff: Partial<Hardware>) => setDraft({ ...draft, backends: undefined, ...diff })
  const edit = (i: number, diff: Partial<GPU>) =>
    patch({ gpus: draft.gpus.map((g, k) => (i === k ? { ...g, ...diff } : g)) })
  const parsed = profile.safeParse(draft)
  const next =
    parsed.success &&
    ctx &&
    Number.isInteger(ctx) &&
    ctx >= 512 &&
    ctx <= 131072 &&
    (depth === null || (Number.isInteger(depth) && depth >= 0 && depth <= ctx))
      ? predict(
          current.model,
          parsed.data,
          ctx,
          draft === hardware && source === 'detected' ? calibration : [],
          depth ?? undefined,
        )
      : null
  return (
    <>
      <div className="actions directoryBar">
        <button aria-pressed={picker === ''} onClick={() => pick(picker === '' ? null : '')}>
          <Database />
          {t('Hardware database', 'Base matérielle')}
        </button>
        <button
          aria-pressed={picker === 'phone'}
          onClick={() => pick(picker === 'phone' ? null : 'phone')}
        >
          <Smartphone />
          Smartphones
        </button>
        {adapter && (
          <button
            aria-pressed={picker === 'gpu' || picker === 'soc'}
            onClick={() => pick(/^Apple/i.test(adapter) ? 'soc' : 'gpu')}
          >
            {t('Look up', 'Rechercher')} {adapter}
          </button>
        )}
        {picker !== null && (
          <button className="icon" onClick={() => pick(null)} aria-label={t('Close', 'Fermer')}>
            <X />
          </button>
        )}
      </div>
      {picker !== null && (
        <Suspense fallback={<p role="status">{t('Loading…', 'Chargement…')}</p>}>
          <Directory
            key={picker}
            kind={picker}
            initial={picker === 'soc' || picker === 'gpu' ? adapter : ''}
            onSelect={(p) => {
              const selected = configure(draft, p)
              setDraft(selected)
              setCost(null)
              pick(null)
              if (isMobile(selected)) {
                const m = rows.find((r) => r.model.id === 'smollm2:135m')
                if (m) setId(m.model.id)
              }
              window.scrollTo(0, 0)
            }}
          />
        </Suspense>
      )}
      {!isMobile(draft) && !phones && (
        <>
          <p>
            {t(
              'Change one or more assumptions and compare before applying. Presets are illustrative. Leave unknown values blank.',
              'Modifiez les hypothèses avant de les appliquer. Les profils sont illustratifs. Laissez vides les valeurs inconnues.',
            )}
          </p>
          <div className="actions presets">
            {Object.entries(presets).map(([key, h]) => (
              <button
                key={key}
                onClick={() => {
                  setDraft(h)
                  setCost(null)
                  pick(null)
                }}
              >
                {key === 'CPU only' ? t(key, 'CPU seul') : key}
              </button>
            ))}
          </div>
        </>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!parsed.success || !next || !ctx) {
            fail(t('Check the hardware values.', 'Vérifiez les valeurs.'))
            return
          }
          setOptions({ ...options, context: ctx })
          setOccupied(depth)
          setPrice(cost)
          if (draft !== hardware) apply(parsed.data, 'simulated')
          go('overview')
        }}
      >
        <div className="lab">
          <div>
            <h3>{draft.device || t('System', 'Système')}</h3>
            {isMobile(draft) && (
              <>
                <p>{l('mobile')}</p>
                <p>
                  {t(
                    'Set the app limit if known. Otherwise the estimate uses total RAM minus a system reserve.',
                    'Précisez la limite de l’application si vous la connaissez. Sinon le calcul utilise la RAM totale après réserve système.',
                  )}
                </p>
              </>
            )}
            {draft.backend === 'unknown' && (
              <p>
                {t(
                  'Select a backend to test an acceleration scenario.',
                  'Choisissez un moteur pour simuler l’accélération.',
                )}
              </p>
            )}
            <div className="fields">
              <label>
                CPU
                <input
                  required
                  maxLength={160}
                  value={draft.cpu}
                  onChange={(e) => patch({ cpu: e.target.value })}
                />
              </label>
              <Numeric
                label={t('Cores', 'Cœurs')}
                value={draft.cores}
                min={1}
                max={65536}
                step={1}
                onChange={(cores) => patch({ cores })}
              />
              <label>
                OS
                <select value={draft.os} onChange={(e) => setDraft(changeOS(draft, e.target.value))}>
                  {[
                    ...new Set([
                      'Windows',
                      'Linux',
                      'macOS',
                      'ChromeOS',
                      'Android',
                      'iOS',
                      'iPadOS',
                      'HarmonyOS',
                      draft.os,
                    ]),
                  ].map((os) => (
                    <option key={os}>{os}</option>
                  ))}
                </select>
              </label>
              <label>
                Backend
                <select
                  value={draft.backend}
                  onChange={(e) => patch({ backend: backend.parse(e.target.value) })}
                >
                  {backend.options
                    .filter(
                      (b) => !isMobile(draft) || ['CPU', 'unknown'].includes(b) || draft.backend === b,
                    )
                    .map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                </select>
              </label>
              <Numeric
                label="RAM · GiB"
                min={0.1}
                value={draft.ramGB}
                onChange={(ramGB) => patch({ ramGB, freeRamGB: null })}
              />
              <Numeric
                label={t('App RAM limit · GiB', 'Limite RAM de l’appli · Gio')}
                min={0.1}
                value={draft.appLimitGB}
                onChange={(appLimitGB) => patch({ appLimitGB })}
              />
              {isMobile(draft) ? (
                <label>
                  GPU
                  <input value={draft.gpus[0]?.name ?? l('unknown')} readOnly />
                </label>
              ) : (
                <>
                  <Numeric
                    label={t('RAM bandwidth · GB/s', 'Débit RAM · Go/s')}
                    value={draft.bandwidthGBs}
                    min={0.1}
                    onChange={(bandwidthGBs) => patch({ bandwidthGBs })}
                  />
                  <Numeric
                    label="CPU · TFLOPS"
                    min={0.001}
                    value={draft.tflops}
                    onChange={(tflops) => patch({ tflops })}
                  />
                </>
              )}
              <Numeric
                label={t('Free disk · GiB', 'Disque libre · Gio')}
                value={draft.diskGB}
                onChange={(diskGB) => patch({ diskGB })}
              />
              {!isMobile(draft) && (
                <>
                  <Numeric
                    label={t('System load · W', 'Système en charge · W')}
                    value={draft.watts}
                    min={1}
                    onChange={(watts) => patch({ watts })}
                  />
                  <Numeric
                    label={t('Hardware price · €', 'Prix du matériel · €')}
                    value={cost}
                    min={1}
                    onChange={setCost}
                  />
                </>
              )}
            </div>
            {!isMobile(draft) && (
              <>
                <div className="between">
                  <h3>{t('Graphics', 'Graphiques')}</h3>
                  {!isMobile(draft) && (
                    <label className="inline">
                      {t('GPU count', 'Nombre de GPU')}
                      <select
                        value={draft.gpus.length}
                        onChange={(e) => {
                          const n = +e.target.value
                          patch({
                            gpus: Array.from(
                              { length: n },
                              (_, i) =>
                                draft.gpus[i] ||
                                draft.gpus[0] || {
                                  ...example.gpus[0],
                                  name: 'GPU',
                                  vramGB: null,
                                  tflops: null,
                                  bandwidthGBs: null,
                                },
                            ),
                            backend: n === 0 ? 'CPU' : draft.backend,
                          })
                        }}
                      >
                        {Array.from({ length: Math.max(9, draft.gpus.length + 1) }, (_, i) => (
                          <option key={i}>{i}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                {draft.gpus.map((g, i) => (
                  <div className="fields group" key={i}>
                    <label>
                      GPU {i + 1}
                      <input
                        required
                        value={g.name}
                        maxLength={160}
                        onChange={(e) => edit(i, { name: e.target.value })}
                      />
                    </label>
                    <label>
                      {t('Memory type', 'Type de mémoire')}
                      <select
                        value={g.memory}
                        onChange={(e) =>
                          edit(i, {
                            memory: e.target.value as GPU['memory'],
                            vramGB: null,
                            freeGB: null,
                          })
                        }
                      >
                        {!isMobile(draft) && (
                          <option value="dedicated">{t('Dedicated', 'Dédiée')}</option>
                        )}
                        <option value="unified">{t('Unified', 'Unifiée')}</option>
                        <option value="shared">{t('Shared', 'Partagée')}</option>
                        <option value="unknown">{l('unknown')}</option>
                      </select>
                    </label>
                    {g.memory === 'dedicated' && (
                      <Numeric
                        label="VRAM · GiB"
                        value={g.vramGB}
                        min={0.1}
                        onChange={(vramGB) => edit(i, { vramGB, freeGB: null })}
                      />
                    )}
                    <Numeric
                      label={t('Bandwidth · GB/s', 'Débit · Go/s')}
                      min={0.1}
                      value={g.bandwidthGBs}
                      onChange={(bandwidthGBs) => edit(i, { bandwidthGBs })}
                    />
                    <Numeric
                      label="GPU · TFLOPS"
                      min={0.001}
                      value={g.tflops}
                      onChange={(tflops) => edit(i, { tflops })}
                    />
                  </div>
                ))}
              </>
            )}
          </div>
          <aside className="preview">
            <h3>{t('Model check', 'Compatibilité')}</h3>
            <label>
              {t('Model', 'Modèle')}
              <select value={id} onChange={(e) => setId(e.target.value)}>
                {rows.map((p) => (
                  <option key={p.model.id} value={p.model.id}>
                    {p.model.name} · {p.model.quant}
                  </option>
                ))}
              </select>
            </label>
            <Numeric
              label={t('Context · tokens', 'Contexte · tokens')}
              required
              value={ctx}
              min={512}
              max={131072}
              step={1}
              onChange={setCtx}
            />
            <Numeric
              label={t('Mean KV occupancy · tokens', 'Occupation KV moyenne · tokens')}
              value={depth}
              min={0}
              max={ctx ?? 131072}
              step={1}
              onChange={setDepth}
            />
            <p>
              {t(
                'Leave blank for half the context. The full context still counts toward memory.',
                'Par défaut, la moitié du contexte. Le calcul mémoire réserve toujours la totalité.',
              )}
            </p>
            {next ? (
              <>
                {isMobile(draft) && budget != null && next.ramGB != null && (
                  <div className="ramPlan">
                    <strong>
                      {t('Model RAM', 'RAM du modèle')} · {num(next.ramGB, 3)} / {num(budget, 3)} GiB
                    </strong>
                    <meter
                      aria-label={t('RAM budget', 'Budget RAM')}
                      value={Math.min(next.ramGB, budget)}
                      max={Math.max(0.01, budget)}
                      high={Math.max(0.01, budget * 0.9)}
                      optimum={0}
                    />
                    <small>
                      {budget >= next.ramGB ? t('Remaining', 'Marge') : t('Shortfall', 'Déficit')} ·{' '}
                      {num(Math.abs(budget - next.ramGB), 3)} GiB
                    </small>
                  </div>
                )}
                <dl>
                  <div>
                    <dt>{t('Current profile', 'Profil actuel')}</dt>
                    <dd>
                      <Status fit={current.fit} />
                      <br />
                      {range(current.speed, ' tok/s')}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('Simulation', 'Simulation')}</dt>
                    <dd>
                      <Status fit={next.fit} />
                      <br />
                      {range(next.speed, ' tok/s')}
                    </dd>
                  </div>
                  {!isMobile(draft) && (
                    <div>
                      <dt>RAM / VRAM</dt>
                      <dd>
                        {num(next.ramGB)} / {num(next.vramGB)} GiB
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>{t('Context budget', 'Contexte possible')}</dt>
                    <dd>{next.maxContext ?? '—'}</dd>
                  </div>
                </dl>
                <p>
                  {next.reasons.map(l).join(' ') ||
                    t(
                      'Try a different quantization before changing hardware.',
                      'Comparez les quantifications avant de changer de matériel.',
                    )}
                </p>
              </>
            ) : (
              <p>{t('Check values and context.', 'Vérifiez les valeurs et le contexte.')}</p>
            )}
            <button disabled={!next} className="primary">
              {t('Apply configuration', 'Appliquer')}
              <ArrowRight />
            </button>
          </aside>
        </div>
      </form>
      <details>
        <summary>
          {t('Original hardware report', 'Rapport matériel initial')} · {source}
        </summary>
        <button onClick={() => download('siliconfit.json', hardware)}>
          <Download />
          {t('Export report', 'Exporter')}
        </button>
        <pre>{JSON.stringify(hardware, null, 2)}</pre>
      </details>
    </>
  )
}
export function Compare() {
  const { selection, select, rows, previous, hardware: h, options, price, t, inspect } = useFit()
  const choices = selection.length
    ? rows.filter((r) => selection.includes(r.model.id))
    : unique(rows, 'family').slice(0, 2)
  const [showBefore, change] = useState(false)
  const columns = choices.flatMap((p) =>
    showBefore && previous
      ? [
          { p: predict(p.model, previous, options.context, [], p.occupiedTokens), old: true },
          { p, old: false },
        ]
      : [{ p, old: false }],
  )
  const per = (p: Prediction, v?: number | null) =>
    p.speed && v ? range([p.speed[0] / v, p.speed[1] / v]) : '—'
  return (
    <>
      <div className="filters">
        <select
          aria-label={t('Add model', 'Ajouter')}
          value=""
          onChange={(e) => select([...choices.map((p) => p.model.id), e.target.value])}
        >
          <option disabled value="">
            {t('Add model or quantization', 'Ajouter un modèle ou une quantification')}
          </option>
          {rows
            .filter((r) => !choices.includes(r))
            .map(({ model: m }) => (
              <option key={m.id} value={m.id}>
                {m.name} · {m.quant}
              </option>
            ))}
        </select>
        {!!selection.length && (
          <button onClick={() => select([])}>{t('Reset', 'Réinitialiser')}</button>
        )}
        {previous && (
          <label className="inline">
            <input type="checkbox" checked={showBefore} onChange={(e) => change(e.target.checked)} />
            {t('Include previous hardware', 'Inclure le matériel précédent')}
          </label>
        )}
      </div>
      <p>
        {t(
          'Ranges are estimates. Compare quality only under the same protocol. Select a model for its source and limitations.',
          'Les intervalles sont estimés. Comparez la qualité à protocole identique. Ouvrez une fiche pour ses sources et limites.',
        )}
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>{options.context} tokens</th>
              {columns.map(({ p, old }, i) => (
                <th key={i}>
                  {showBefore && <small>{old ? t('Previous', 'Avant') : t('Current', 'Actuel')}</small>}
                  <button className="text" onClick={() => inspect(p.model.id)}>
                    <Mark family={p.model.family} />
                    {p.model.name}
                  </button>
                  {choices.length > 1 && !old && (
                    <button
                      className="icon"
                      aria-label={t('Remove ', 'Retirer ') + p.model.id}
                      onClick={() => select(choices.filter((x) => p !== x).map((x) => x.model.id))}
                    >
                      ×
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['Quant.', (p) => p.model.quant],
                [t('Fit', 'Compatibilité'), (p) => <Status fit={p.fit} />],
                ['tok/s', (p) => range(p.speed)],
                ['Prompt · tok/s', (p) => range(p.promptSpeed)],
                ['TTFT · ms', (p) => range(p.ttftMs)],
                ['RAM · GiB', (p) => num(p.ramGB)],
                ['VRAM · GiB', (p) => num(p.vramGB)],
                ['KV · GiB', (p) => num(p.kvGB)],
                [t('Context budget', 'Contexte possible'), (p) => p.maxContext ?? '—'],
                [t('Download · GB', 'Taille · Go'), (p) => num(p.model.sizeGB, 3)],
                ['J / token', (p) => range(p.energyJ)],
                ['tok/s / W', (p, old) => per(p, old ? previous?.watts : h.watts)],
                ['tok/s / €', (p, old) => per(p, old ? null : price)],
                [t('License', 'Licence'), (p) => p.model.license],
                [
                  t('Publisher tests', 'Tests éditeur'),
                  (p) =>
                    p.model.quality
                      .map((q) => q.protocol + ' ' + q.metric + ' ' + q.value)
                      .join(', ') || '—',
                ],
              ] as [string, (p: Prediction, old: boolean) => React.ReactNode][]
            ).map(([label, fn]) => (
              <tr key={label}>
                <th>{label}</th>
                {columns.map(({ p, old }, i) => (
                  <td key={i}>{fn(p, old)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {t(
          'For a free optimization, compare a shorter context or a lighter variant first. Low bit widths can reduce accuracy.',
          'Essayez d’abord un contexte réduit ou une variante plus légère. Une compression forte risque de réduire la précision.',
        )}
      </p>
    </>
  )
}

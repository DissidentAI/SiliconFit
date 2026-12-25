import { pairedCPU, transferAudit } from '../data/paired.ts'
import { useState } from 'react'
import { ChevronDown, Download } from 'lucide-react'
import { useFit, download, github } from './state.ts'
import { Metrics, Link } from './shared.tsx'
import { forecast, holdout, profiles, protocol, type Curve } from '../data/depth.ts'
import mobile from '../data/mobile-results.json' with { type: 'json' }

function Pick({
  name,
  values,
  value,
  set,
}: {
  name: string
  values: string[]
  value: string
  set: (v: string) => void
}) {
  const { t, lang } = useFit()
  return (
    <label>
      {name}
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">{t('All', 'Tout')}</option>
        {[...new Set(values)]
          .sort((a, b) => a.localeCompare(b, lang, { numeric: true }))
          .map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
      </select>
    </label>
  )
}
const match = (query: string, fields: unknown[]) => {
  const s = fields.join(' ').toLowerCase()
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((term) => s.includes(term))
}
function useRate() {
  const { lang } = useFit()
  return (x: number | null) =>
    x == null ? '—' : x.toLocaleString(lang, { maximumSignificantDigits: 4 })
}

export function PhoneResults() {
  const { t } = useFit()
  const [query, q] = useState(''),
    [os, o] = useState(''),
    [backend, b] = useState(''),
    [test, set] = useState('')
  const [limit, more] = useState(15)
  const rate = useRate()
  const rows = mobile.rows.filter(
    (r) =>
      (!os || r.os === os) &&
      (!backend || backend === r.backend) &&
      (!test || test === r.protocol) &&
      match(query, [r.device, r.cpu, r.model, r.quant, r.engine, r.version]),
  )
  const devices = new Set(rows.map((r) => r.device)).size
  const labels: Record<string, string> = {
    overall: t('Overall', 'Ensemble'),
    'last 5 min': t('Last 5 min', '5 dernières min'),
    mean: t('Mean', 'Moyenne'),
    reported: t('Reported', 'Débit publié'),
  }
  return (
    <section className="recordDirectory">
      <h3>{t('On-device measurements', 'Mesures sur smartphone')}</h3>
      <p>
        {t(
          'Reported generation rates on Android and iOS. The requested backend may fall back to CPU. Compare only matching protocols, models and settings.',
          'Débits de génération publiés sur Android et iOS. Un moteur GPU demandé peut basculer sur le CPU. Comparez uniquement les mêmes protocoles, modèles et réglages.',
        )}
      </p>
      <div className="recordFilters" onChange={() => more(15)}>
        <label>
          {t('Phone or model', 'Téléphone ou modèle')}
          <input
            type="search"
            placeholder="Galaxy, Qwen…"
            value={query}
            onChange={(e) => q(e.target.value)}
          />
        </label>
        <Pick
          name={t('Protocol', 'Protocole')}
          values={mobile.rows.map((r) => r.protocol)}
          value={test}
          set={set}
        />
        <Pick
          name={t('Requested backend', 'Moteur demandé')}
          values={mobile.rows.flatMap((r) => (r.backend ? [r.backend] : []))}
          value={backend}
          set={b}
        />
        <Pick name="OS" values={['Android', 'iOS']} value={os} set={o} />
      </div>
      <div className="recordTools between">
        <span role="status">
          {rows.length} / {mobile.rows.length} · {devices}{' '}
          {devices === 1 ? t('device', 'appareil') : t('devices', 'appareils')}
        </span>
        <button
          className="text"
          onClick={() => {
            q('')
            o('')
            b('')
            set('')
            more(15)
          }}
        >
          {t('Reset', 'Réinitialiser')}
        </button>
        <button
          className="text"
          disabled={!rows.length}
          onClick={() => download('siliconfit-mobile.json', { ...mobile, rows })}
        >
          <Download />
          JSON
        </button>
      </div>
      {rows.slice(0, limit).map((r) => {
        const paired = pairedCPU(r)
        const source = mobile.sources.find((s) => s.id === r.source)!
        return (
          <details key={mobile.rows.indexOf(r)} className="record">
            <summary>
              <span>
                <strong>{r.device}</strong>
                <small>
                  {r.os} · {r.backend ?? r.engine}
                </small>
              </span>
              <span>
                <b>{r.model}</b>
                <small>{r.quant ?? '—'}</small>
              </span>
              <span className="recordPlan">
                {r.engine}
                <small>{r.protocol}</small>
              </span>
              <span>
                <b>{rate(r.tps)} tok/s</b>
                <small>{labels[r.statistic]}</small>
              </span>
              <ChevronDown />
            </summary>
            {paired && (
              <div className="paired">
                <strong>
                  {t('Same session on CPU', 'Même session sur CPU')} · {rate(paired.tps)} tok/s
                </strong>
                <p>
                  {r.backend} / CPU · {rate(Number(paired.ratio.toFixed(2)))} ×
                </p>
                <small>
                  {t(
                    'Same phone, quantization and thread count. Backend requests only.',
                    'Même téléphone, quantification et nombre de threads. Moteurs demandés uniquement.',
                  )}
                </small>
              </div>
            )}
            <div className="recordDetail">
              <Metrics
                items={[
                  ['CPU / SoC', r.cpu ?? '—'],
                  ['GPU', r.gpu ?? '—'],
                  ['RAM', r.ram ? rate(r.ram) + ' ' + r.unit : '—'],
                  [t('Requested backend', 'Moteur demandé'), r.backend ?? '—'],
                  [t('GPU layers', 'Couches GPU'), r.gpuLayers ?? '—'],
                  ['Threads', r.threads ?? '—'],
                  [t('Runtime', 'Moteur'), [r.engine, r.version].join(' ')],
                ]}
              />
              <Metrics
                items={[
                  [t('Protocol', 'Protocole'), r.protocol],
                  [t('Trial', 'Essai'), r.trial ?? '—'],
                  [t('Repetitions', 'Répétitions'), r.repeats ?? '—'],
                  [
                    t('Input / output', 'Entrée / sortie'),
                    (r.prompt ?? '—') + ' / ' + (r.generated ?? '—'),
                  ],
                  [t('Initial depth', 'Profondeur initiale'), r.depth ?? '—'],
                  [t('Prompt tok/s', 'Entrée tok/s'), rate(r.promptTps)],
                  [t('Decode SD', 'Écart-type'), rate(r.spread)],
                  ['Date', r.date ?? '—'],
                ]}
              />
            </div>
            <p className="recordCredit">
              <Link href={source.source}>{source.credit}</Link> ·{' '}
              <Link href={source.license}>CC BY 4.0</Link>
            </p>
          </details>
        )
      })}
      {rows.length > limit && (
        <button className="moreRecords" onClick={() => more(limit + 15)}>
          {t('Show more', 'Voir plus')}
          <ChevronDown />
        </button>
      )}
      <p>
        {t(
          'Missing values remain unknown. Selected and normalized from four sources.',
          'Les valeurs absentes restent inconnues. Sélection et normalisation de quatre sources.',
        )}{' '}
        <Link href={github + '/blob/main/docs/mobile-results.md'}>
          {t('Methods and credits', 'Méthodes et crédits')}
        </Link>
      </p>
    </section>
  )
}

function DepthCheck({ curve }: { curve: Curve }) {
  const { t } = useFit()
  const [depth, change] = useState(4096)
  const fmt = useRate()
  const points = curve.points
  const maximum = Math.max(...points.map((p) => p.tps))
  const original = holdout(curve)
  const transfer = transferAudit(curve)
  const result = original
    ? forecast(
        points.find((p) => p.depth === 0)!,
        points.find((p) => p.depth === 16384)!,
        depth,
      )
    : null
  const actual = points.find((p) => p.depth === depth)
  return (
    <div className="depthCheck">
      <div className="depthList">
        <div>
          <b>{t('Depth', 'Profondeur')}</b>
          <b>{t('Prompt', 'Entrée')}</b>
          <b>{t('Decode', 'Génération')}</b>
          <b>{t('SD', 'Écart-type')}</b>
        </div>
        {points.map((p) => (
          <div key={p.depth}>
            <span>{p.depth}</span>
            <span>{fmt(p.promptTps)}</span>
            <span>
              <i style={{ width: (p.tps / maximum) * 100 + '%' }} />
              {fmt(p.tps)}
            </span>
            <span>{fmt(p.sd)}</span>
          </div>
        ))}
      </div>
      {result && original && (
        <div className="depthFit">
          <label>
            {t('Estimate at cache depth', 'Estimation à la profondeur')} · {depth}
            <input
              type="range"
              min="0"
              max="16384"
              step="256"
              value={depth}
              onChange={(e) => change(+e.target.value)}
            />
          </label>
          <div className="between" aria-live="polite">
            <b>
              {fmt(result.latency)} tok/s · {t('Estimated', 'Estimation')}
            </b>
            <span>
              {t('Measured', 'Mesure')} · {actual ? fmt(actual.tps) + ' tok/s' : '—'}
            </span>
          </div>
          <small>
            {t(
              'Uses only depths 0 and 16,384. Absolute error on the withheld 4,096 test',
              'Utilise uniquement les profondeurs 0 et 16 384. Erreur absolue sur le test réservé à 4 096',
            )}{' '}
            · {fmt(Number(original.error.toFixed(2)))} %
          </small>
        </div>
      )}
      {transfer.length > 0 && (
        <section className="paired">
          <strong>
            {t(
              'Predicting a large model from two smaller ones',
              'Prédiction à partir de deux petits modèles',
            )}
          </strong>
          <p>
            {t(
              'This test used only Qwen3.5 4B and 9B on this GPU, plus the target model on other cards. It is separate from the depth slider.',
              'Ce test utilise uniquement Qwen3.5 4B et 9B sur ce GPU, et le modèle cible sur d’autres cartes. Il est indépendant du curseur de profondeur.',
            )}
          </p>
          {transfer.map((row) => (
            <div className="auditRow" key={row.depth}>
              <small>
                {t('Depth', 'Profondeur')} {row.depth} · {row.peers} {t('other GPUs', 'autres GPU')}
              </small>
              <div className="between">
                <span>
                  {t('Estimated', 'Estimation')} · {fmt(row.estimate)} tok/s
                </span>
                <strong>
                  {t('Measured', 'Mesure')} · {fmt(row.actual)} tok/s
                </strong>
              </div>
            </div>
          ))}
          <Link href={github + '/blob/main/research/gpu/transfer.md'}>
            {t('See all errors and baselines', 'Voir les erreurs et méthodes de référence')}
          </Link>
        </section>
      )}
      <div className="recordDetail">
        <Metrics
          items={[
            [t('Processor', 'Processeur'), curve.cpu],
            ['RAM', curve.ram + ' GiB'],
            ['Threads', curve.threads],
            [t('Driver', 'Pilote'), curve.driver],
          ]}
        />
        <Metrics
          items={[
            [t('File', 'Fichier'), fmt(curve.sizeGiB) + ' GiB'],
            [t('GPU layers requested', 'Couches GPU demandées'), protocol.gpuLayers],
            [t('Expert layers on CPU', 'Couches expertes CPU'), curve.cpuExperts],
            ['Date', curve.date],
          ]}
        />
      </div>
      <small>{curve.gguf}</small>
    </div>
  )
}
export function DepthResults() {
  const { t } = useFit()
  const fmt = useRate()
  const [model, m] = useState(''),
    [gpu, g] = useState(''),
    [quant, q] = useState(''),
    [limit, more] = useState(12)
  const name = (r: Curve) => r.count + ' × ' + r.gpu
  const rows = profiles
    .filter(
      (r) =>
        (!model || model === r.model) && (!gpu || gpu === name(r)) && (!quant || quant === r.quant),
    )
    .sort((a, b) => b.paramsB - a.paramsB)
  const count = rows.reduce((s, r) => s + r.points.length, 0)
  return (
    <section className="recordDirectory">
      <h3>{t('CUDA throughput by cache depth', 'Débit CUDA selon la profondeur du cache')}</h3>
      <p>
        {t(
          'Open a configuration to compare measured rates and the two-point estimate. Three runs per depth, 512 prompt tokens and 128 generated. Values in tok/s, with decode standard deviation.',
          'Ouvrez une configuration pour comparer débits mesurés et estimation à deux points. Trois essais par profondeur, 512 tokens en entrée et 128 en sortie. Valeurs en tok/s avec écart-type de génération.',
        )}
      </p>
      <p className="recordCredit">
        {protocol.engine} · {protocol.backend} · Flash Attention ·{' '}
        <Link href={protocol.source}>Data: Local LLM Advisor</Link> ·{' '}
        <Link href={protocol.license}>CC BY 4.0</Link>
      </p>
      <div className="recordFilters" onChange={() => more(12)}>
        <Pick name={t('Model', 'Modèle')} values={profiles.map((r) => r.model)} value={model} set={m} />
        <Pick name="GPU" values={profiles.map(name)} value={gpu} set={g} />
        <Pick
          name={t('Quantization', 'Quantification')}
          values={profiles.map((r) => r.quant)}
          value={quant}
          set={q}
        />
        <button
          onClick={() => {
            m('')
            g('')
            q('')
            more(12)
          }}
        >
          {t('Reset', 'Réinitialiser')}
        </button>
      </div>
      <div className="recordTools between">
        <span role="status">
          {rows.length} {rows.length === 1 ? t('profile', 'profil') : t('profiles', 'profils')} ·{' '}
          {count} {count === 1 ? t('measurement', 'mesure') : t('measurements', 'mesures')}
        </span>
        <button
          className="text"
          disabled={!rows.length}
          onClick={() => download('siliconfit-cuda.json', { schema: 1, metadata: protocol, rows })}
        >
          <Download />
          JSON
        </button>
      </div>
      {rows.slice(0, limit).map((r) => (
        <details className="record" key={profiles.indexOf(r)}>
          <summary>
            <span>
              <strong>{r.model}</strong>
              <small>{r.quant}</small>
            </span>
            <span>
              <b>{name(r)}</b>
              <small>
                {r.cpuExperts
                  ? r.cpuExperts + ' ' + t('expert layers on CPU', 'couches expertes CPU')
                  : r.cpu}
              </small>
            </span>
            <span className="recordPlan">
              {r.points.length} {t('depths', 'profondeurs')}
            </span>
            <span>
              <strong>{fmt(r.points[0].tps)} tok/s</strong>
              <small>
                {t('Depth', 'Profondeur')} {r.points[0].depth}
              </small>
            </span>
            <ChevronDown />
          </summary>
          <DepthCheck curve={r} />
        </details>
      ))}
      {rows.length > limit && (
        <button className="moreRecords" onClick={() => more(limit + 12)}>
          {t('Show more', 'Voir plus')}
          <ChevronDown />
        </button>
      )}
      <p>
        {t(
          'Estimates apply only to the archived configurations.',
          'Les estimations concernent uniquement les configurations archivées.',
        )}{' '}
        <Link href={github + '/tree/main/research/gpu'}>
          {t('Validation and limits', 'Validation et limites')}
        </Link>
      </p>
    </section>
  )
}

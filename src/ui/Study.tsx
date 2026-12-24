import { useState } from 'react'
import { Download } from 'lucide-react'
import runs from '../../research/cpu-runs.json' with { type: 'json' }
import { download, github, num, range, useFit } from './state.ts'
import { Link } from './shared.tsx'

// Recorded before the last SmolLM2 run. Reproduction is checked in tests/evidence.test.ts.
const forecast: [number, number] = [83.36186492400674, 154.81489200172678]
export function Study() {
  const { t, lang } = useFit()
  const decimal = (n: number) =>
    n.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const [index, select] = useState(4)
  const run = runs[index]
  const samples = run.samples
  const observed = run.median
  const expected = index === 4 ? forecast : null
  const limit = Math.ceil(Math.max(...samples.map((s) => s.tps), expected?.[1] ?? 0) / 20) * 20
  const xpos = (x: number) => (100 * x) / limit + '%'
  const ttft = samples.map((s) => s.ttftMs).sort((a, b) => a - b)[Math.floor(samples.length / 2)]
  const unstable =
    run.mad / observed > 0.15 || samples.some((s) => Math.abs(s.tps / observed - 1) > 0.35)
  const title = (i: number) => (i < 5 ? 'SmolLM2 135M · Q2_K' : 'Stories15M · ' + runs[i].quant)
  return (
    <section className="study">
      <header className="between">
        <h2>{t('CPU measurements', 'Mesures CPU')}</h2>
        <button onClick={() => download('siliconfit-cpu-runs.json', runs)}>
          <Download />
          {t('Raw data', 'Données brutes')}
        </button>
      </header>
      <p>
        {t(
          'Linux x64 virtual machine · AMD EPYC · Ollama',
          'Machine virtuelle Linux x64 · AMD EPYC · Ollama',
        )}{' '}
        {run.version} · {run.date.slice(0, 10)}
      </p>
      <label>
        {t('Test series', 'Série de mesures')}
        <select value={index} onChange={(e) => select(Number(e.target.value))}>
          {runs.map((r, i) => (
            <option key={r.date} value={i}>
              {i + 1}. {title(i)} · {r.options.context}
            </option>
          ))}
        </select>
      </label>
      <p className="chartCaption">
        {run.options.threads === 1 ? '1 thread' : t('Default threads', 'Threads par défaut')} ·{' '}
        {run.options.context.toLocaleString(lang)} {t('tokens reserved', 'tokens réservés')}
      </p>
      <div className="reading">
        <div>
          <span>{t('Median', 'Médiane')}</span>
          <strong>{decimal(observed)}</strong> tok/s
        </div>
        <div>
          <span>MAD</span>
          <strong>{decimal(run.mad)}</strong> tok/s
        </div>
        <div>
          <span>{t('Median TTFT', 'TTFT médian')}</span>
          <strong>{num(ttft, 3)}</strong> ms
        </div>
      </div>
      <div className="chartCaption">
        {t('Generation', 'Génération')} · {samples.length} × {run.options.tokens} tokens
      </div>
      <div role="list" className="bars">
        {samples.map((s, i) => (
          <div role="listitem" key={i}>
            <span>0{i + 1}</span>
            <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
              <rect x="0" y="7" width="100%" height="10" fill="var(--line)" />
              {expected && (
                <rect
                  x={xpos(expected[0])}
                  y="0"
                  width={xpos(expected[1] - expected[0])}
                  height="24"
                  fill="var(--good)"
                  opacity=".20"
                />
              )}
              <rect x="0" y="7" width={xpos(s.tps)} height="10" fill="var(--accent)" />
              <line
                x1={xpos(observed)}
                x2={xpos(observed)}
                y1="0"
                y2="24"
                stroke="var(--fg)"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <strong>{decimal(s.tps)}</strong>
          </div>
        ))}
      </div>
      <p className="chartCaption">
        {t(
          'Bars start at zero. The vertical line marks the median.',
          'Les barres partent de zéro. Le trait vertical marque la médiane.',
        )}
      </p>
      {expected ? (
        <p className="finding">
          {t('Prior estimate in green', 'Estimation préalable en vert')} ·{' '}
          <b>{range(expected, ' tok/s')}</b> ·{' '}
          {t('midpoint error', 'erreur du milieu de la fourchette')} +
          {decimal(100 * ((forecast[0] + forecast[1]) / (2 * observed) - 1))} %.{' '}
          {t(
            'Three earlier series used the same model and machine with a 512-token reservation. Only the reservation doubled. Mean occupancy stayed at 101 tokens.',
            'Les trois séries précédentes utilisaient le même modèle sur la même machine avec 512 tokens réservés. Seule la réservation a doublé. L’occupation moyenne est restée à 101 tokens.',
          )}
        </p>
      ) : unstable ? (
        <p className="finding warn">
          {t(
            'High variability. These readings were excluded from calibration.',
            'Forte dispersion. Ces mesures ont été écartées de la calibration.',
          )}
        </p>
      ) : (
        <p className="finding">
          {t(
            'This series contributed to the estimate for the 1,024-token reservation.',
            'Cette série a contribué à l’estimation pour 1 024 tokens réservés.',
          )}
        </p>
      )}
      <p>
        {t(
          'These short engineering tests illustrate one host. They cannot predict other machines or establish a ranking.',
          'Ces essais courts illustrent une seule machine. Ils ne permettent pas de prédire les performances d’autres ordinateurs ni d’établir un classement.',
        )}
      </p>
      <div className="actions">
        <Link href={github + '/blob/main/docs/beta-validation.md'}>
          {t('Reproduction steps', 'Reproduire les mesures')}
        </Link>
        <Link href={github + '/blob/main/research/engine-evaluation.md'}>
          {t('GPU prediction errors', 'Erreurs de prédiction GPU')}
        </Link>
      </div>
    </section>
  )
}

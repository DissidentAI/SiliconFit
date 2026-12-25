import { useState, useEffect, useRef } from 'react'
import { download, github, useFit } from './state.ts'
import { Link } from './shared.tsx'
import { browserVariation, loadTiny, tinyCPU, tinyHash, tinyURL, verifyTokens } from '../tiny.ts'
import { tinyGPU } from '../tiny-gpu.ts'

const middle = (xs: number[]) => [...xs].sort((a, b) => a - b)[1]

async function measure(
  file: File | null,
  gpu: boolean,
  signal: AbortSignal,
  progress: (i: number) => void,
) {
  const adapter = gpu ? await navigator.gpu?.requestAdapter().catch(() => null) : null
  if (gpu && !adapter) throw Error('adapter')
  signal.throwIfAborted()
  const weights = await loadTiny(file, signal)
  signal.throwIfAborted()
  const device = adapter ? await tinyGPU(weights, signal, adapter) : null
  try {
    const run = device?.run ?? tinyCPU(weights)
    const milliseconds: number[] = []
    for (let i = 0; i <= 3; i++) {
      progress(i + 1)
      await new Promise((resolve) => setTimeout(resolve, 20))
      signal.throwIfAborted()
      const start = performance.now()
      const ids = await run()
      const duration = performance.now() - start
      signal.throwIfAborted()
      verifyTokens(ids)
      if (i > 0) {
        if (duration <= 0) throw Error('clock')
        milliseconds.push(duration)
      }
    }
    const rates = milliseconds.map((ms) => 16000 / ms)
    const median = middle(rates)
    return {
      protocol: 'sf-browser-stories-v1',
      backend: gpu ? 'WebGPU' : 'CPU JS',
      fallback: device?.fallback ?? null,
      sha256: tinyHash,
      generated: 16,
      warmup: 1,
      milliseconds,
      medianTps: median,
      madTps: middle(rates.map((r) => Math.abs(r - median))),
    }
  } finally {
    device?.close()
  }
}
export function BrowserBench() {
  const { lang, t } = useFit()
  const [file, pick] = useState<File | null>(null)
  const [gpu, setGPU] = useState(false)
  const [status, setStatus] = useState('')
  const [running, setRunning] = useState(false)
  const [result, save] = useState<Awaited<ReturnType<typeof measure>> | null>(null)
  const current = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      current.current?.abort()
      current.current = null
    },
    [],
  )
  const number = (n: number) => n.toLocaleString(lang, { maximumSignificantDigits: 3 })
  async function start() {
    if (current.current) return
    const job = (current.current = new AbortController())
    const stop = () => job.abort()
    const onHidden = () => {
      if (document.hidden) stop()
    }
    document.addEventListener('visibilitychange', onHidden)
    const timeout = setTimeout(stop, 30000)
    save(null)
    setRunning(true)
    setStatus(t('Checking weights…', 'Vérification des poids…'))
    try {
      const data = await measure(file, gpu, job.signal, (i) =>
        setStatus(i === 1 ? t('Warm-up…', 'Chauffe…') : t('Run ', 'Essai ') + (i - 1) + ' / 3'),
      )
      job.signal.throwIfAborted()
      save(data)
      setStatus(t('16 verified tokens per run', '16 tokens vérifiés par essai'))
    } catch (error) {
      if (current.current !== job) return
      setStatus(
        job.signal.aborted
          ? t('Stopped. No result saved.', 'Arrêt du test. Aucun résultat enregistré.')
          : error instanceof Error && error.message === 'adapter'
            ? t(
                'No WebGPU adapter. Select CPU to run the test.',
                'Aucun adaptateur WebGPU. Sélectionnez le CPU pour lancer le test.',
              )
            : error instanceof Error && error.message === 'tokens'
              ? t(
                  'Reference mismatch. Timing discarded.',
                  'Tokens différents de la référence. Mesure écartée.',
                )
              : t(
                  'Check the exact file or network access. WebGPU requires a compatible adapter.',
                  'Vérifiez le fichier ou votre connexion. WebGPU exige un adaptateur compatible.',
                ),
      )
    } finally {
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', onHidden)
      if (current.current === job) {
        current.current = null
        setRunning(false)
      }
    }
  }
  function clear() {
    save(null)
    setStatus('')
  }
  return (
    <section className="study browserBench">
      <h2>{t('Test this browser', 'Tester ce navigateur')}</h2>
      <p>
        {t(
          'Run Stories260K on this phone or computer. One warm-up and three short runs. Keep the tab visible. The score includes prompt processing and applies only to this tiny model.',
          'Exécutez Stories260K sur ce téléphone ou cet ordinateur. Une chauffe et trois essais courts. Gardez cet onglet visible. Le débit inclut le traitement du prompt et concerne uniquement ce petit modèle.',
        )}
      </p>
      <div className="inline">
        <label>
          {t('Compute', 'Calcul')}
          <select
            disabled={running}
            value={gpu ? 'gpu' : 'cpu'}
            onChange={(e) => {
              setGPU(e.target.value === 'gpu')
              clear()
            }}
          >
            <option value="cpu">CPU · JavaScript</option>
            <option value="gpu" disabled={!navigator.gpu}>
              WebGPU
            </option>
          </select>
        </label>
        <label>
          {t('Offline file (optional)', 'Fichier hors ligne (facultatif)')}
          <input
            disabled={running}
            type="file"
            onChange={(e) => {
              pick(e.target.files?.[0] ?? null)
              clear()
            }}
          />
        </label>
      </div>
      <p className="chartCaption">
        {file
          ? t('Local file only. No upload.', 'Fichier local uniquement. Aucun envoi.')
          : t(
              'Starting the test downloads 1.19 MB from Hugging Face. Results stay in this tab.',
              'Le lancement télécharge 1,19 Mo depuis Hugging Face. Les résultats restent dans cet onglet.',
            )}{' '}
        <Link href={tinyURL}>stories260K.gguf</Link> ·{' '}
        <Link href={github + '/blob/main/docs/browser-bench.md'}>{t('Protocol', 'Protocole')}</Link>
      </p>
      <div className="inline">
        {running ? (
          <button onClick={() => current.current?.abort()}>{t('Cancel', 'Annuler')}</button>
        ) : (
          <button className="primary" onClick={start}>
            {t('Run browser test', 'Lancer le test')}
          </button>
        )}
        <span role="status">{status}</span>
      </div>
      {result && (
        <div className="browserResult">
          <strong>
            {result.backend}{' '}
            {gpu &&
              (result.fallback === true
                ? t(
                    '· fallback adapter, excluded from hardware results',
                    '· adaptateur de secours, exclu des résultats matériels',
                  )
                : result.fallback === false
                  ? t('· non-fallback adapter', '· adaptateur sans repli')
                  : t('· adapter type unknown', '· type inconnu'))}
          </strong>
          <div className="reading">
            <div>
              <span>{t('Median', 'Médiane')}</span>
              <strong>{number(result.medianTps)} tok/s</strong>
            </div>
            <div>
              <span>MAD</span>
              <strong>{number(result.madTps)} tok/s</strong>
            </div>
            <div>
              <span>{t('Per run', 'Par essai')}</span>
              <strong>{number(middle(result.milliseconds))} ms</strong>
            </div>
          </div>
          <p>{result.milliseconds.map((ms) => number(16000 / ms)).join(' · ')} tok/s</p>
          {browserVariation(result) && (
            <p className="recordWarning" role="status">
              {t(
                'High variability. Close busy apps and repeat before comparing speeds.',
                'Forte dispersion. Fermez les applications actives et répétez le test avant de comparer les débits.',
              )}
            </p>
          )}
          <button onClick={() => download('siliconfit-browser.json', result)}>
            {t('Save timings', 'Enregistrer les mesures')} · JSON
          </button>
        </div>
      )}
    </section>
  )
}

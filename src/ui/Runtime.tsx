import { BrowserBench } from './BrowserBench.tsx'
import { Study } from './Study.tsx'
import { useState } from 'react'
import { ArrowRight, Download, RefreshCw, Send } from 'lucide-react'
import { contribution, type Entry } from '../data/index.ts'
import type { Message, Options, Run, Sample } from '../contracts.ts'
import { optionsSchema } from '../profile.ts'
import { num, range, desktop, useFit, download } from './state.ts'
import { Numeric, Link } from './shared.tsx'
function Controls({ bench }: { bench: boolean }) {
  const { options: o, setOptions, t } = useFit()
  const edit = (field: keyof Options, value: number | null) =>
    setOptions({ ...o, [field]: value ?? undefined })
  return (
    <>
      <div className="fields">
        {bench && (
          <label>
            Mode
            <select
              value={o.mode}
              onChange={(e) => setOptions({ ...o, mode: e.target.value as Options['mode'] })}
            >
              <option value="quick">Quick · 1 × 32</option>
              <option value="standard">Standard · 3 × 128</option>
              <option value="deep">Deep · 5 × 256</option>
              <option value="custom">Custom</option>
            </select>
          </label>
        )}
        {bench && o.mode === 'custom' && (
          <>
            <Numeric
              label="Tokens"
              min={1}
              max={512}
              step={1}
              value={o.tokens ?? 128}
              onChange={(v) => edit('tokens', v)}
            />
            <Numeric
              label={t('Repetitions', 'Répétitions')}
              min={1}
              max={10}
              step={1}
              value={o.repeats ?? 3}
              onChange={(v) => edit('repeats', v)}
            />
          </>
        )}
      </div>
      <details>
        <summary>
          {t('Expert settings', 'Réglages experts')} · {o.context} tokens
        </summary>
        <p>
          {t(
            'Change context in Hardware Lab. Blank settings use runtime defaults.',
            'Modifiez le contexte dans le simulateur. Un champ vide utilise le réglage du moteur.',
          )}
        </p>
        <div className="fields">
          <Numeric
            label="Threads"
            min={1}
            max={256}
            step={1}
            value={o.threads}
            onChange={(v) => edit('threads', v)}
          />
          <Numeric
            label="Batch"
            min={1}
            max={2048}
            step={1}
            value={o.batch}
            onChange={(v) => edit('batch', v)}
          />
          <Numeric
            label={t('GPU layers', 'Couches GPU')}
            min={0}
            max={999}
            step={1}
            value={o.gpuLayers}
            onChange={(v) => edit('gpuLayers', v)}
          />
        </div>
      </details>
    </>
  )
}
function History() {
  const { t, records, calibration, audit, report } = useFit()
  const reasons = {
    eligible: t('Eligible for CPU calibration', 'Retenu pour la calibration CPU'),
    variable: t(
      'Throughput varies too much. Retry under a steady load.',
      'Débit trop variable. Réessayez à charge constante.',
    ),
    short: t(
      'Use at least three repetitions of 32 generated tokens each.',
      'Utilisez au moins trois répétitions de 32 tokens générés chacune.',
    ),
    placement: t(
      'CPU execution or hardware could not be verified.',
      'Exécution CPU ou matériel non vérifiés.',
    ),
    depth: t(
      'Missing effective context or cache counters.',
      'Contexte effectif ou compteurs de cache manquants.',
    ),
    settings: t(
      'Thread, batch or layer settings differ.',
      'Les réglages de threads, de lot ou de couches diffèrent.',
    ),
    runtime: t('Ollama version changed or unavailable.', 'Version d’Ollama différente ou inconnue.'),
    revision: t(
      'Requires an exact Ollama catalogue revision.',
      'Nécessite une révision Ollama exacte du catalogue.',
    ),
    unsupported: t('Insufficient hardware evidence.', 'Informations matérielles insuffisantes.'),
  }
  const [preview, setPreview] = useState<Entry | null>(null)
  return (
    <>
      <h2>{t('Measured locally', 'Mesures locales')}</h2>
      <p>
        {calibration.length}{' '}
        {t(
          'eligible calibration runs · experimental, CPU only. No automatic sharing.',
          'mesures de calibration retenues · expérimental, CPU seul. Aucun partage automatique.',
        )}
      </p>
      {!records.length && <p>{t('No completed runs.', 'Aucun test terminé.')}</p>}
      {records.map(({ run: r, hardware: h }, i) => (
        <details key={r.date + i} open={i === 0}>
          <summary>
            {r.id} · {num(r.median, 4)} tok/s {r.samples.length >= 3 && '· MAD ' + num(r.mad, 3)} ·{' '}
            {r.samples.length}× · {r.date.slice(0, 10)}
          </summary>
          <p>
            {r.protocol} · {r.engine} {r.version} · {r.backend} · {r.options.context} tokens ·{' '}
            {r.options.mode} ·{' '}
            {r.options.threads === 1
              ? '1 thread'
              : r.options.threads
                ? r.options.threads + ' threads'
                : t('Default threads', 'Threads par défaut')}
          </p>
          <p className="evidence">
            {reasons[audit[i].status]}
            {audit[i].occupied !== null && ' · KV ≈ ' + audit[i].occupied + ' tokens'}
            {audit[i].relativeMAD !== null && ' · MAD ' + num(audit[i].relativeMAD! * 100, 2) + ' %'}
          </p>
          {audit[i].replay && (
            <p>
              {t('Replay with earlier runs only', 'Recalcul avec les seuls tests antérieurs')} ·{' '}
              {range(audit[i].replay!.range, ' tok/s')} ·{' '}
              {t('midpoint error', 'erreur du milieu de la fourchette')}{' '}
              {audit[i].replay!.errorPct.toFixed(1)} %
            </p>
          )}
          <div className="scroll samples">
            <table>
              <thead>
                <tr>
                  {[
                    'tok/s',
                    t('Generated', 'Générés'),
                    t('Prompt · uncached / total', 'Prompt · hors cache / total'),
                    'Prompt tok/s',
                    'TTFT ms',
                    'Load ms',
                    'RAM GiB',
                    'VRAM GiB',
                    'CPU %',
                    'GPU %',
                    'GPU W',
                    'GPU °C',
                  ].map((key) => (
                    <th key={key}>{key}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.samples.map((s, j) => (
                  <tr key={j}>
                    {[
                      s.tps,
                      s.tokens,
                      r.engine === 'ollama'
                        ? s.promptTokens + ' / ' + (s.promptTotalTokens ?? '—')
                        : '—',
                      s.promptTps,
                      s.ttftMs,
                      s.loadMs,
                      s.peakRamGB,
                      s.peakVramGB,
                      s.cpuUtilizationPct,
                      s.gpuUtilizationPct,
                      s.gpuWatts,
                      s.peakGpuTemperatureC,
                    ].map((v, k) => (
                      <td key={k}>{typeof v === 'string' ? v : num(v, 3)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <button onClick={() => download('measurement.json', r)}>
              <Download />
              {t('Local result', 'Résultat local')}
            </button>
            <button
              onClick={() => {
                try {
                  setPreview(contribution(h, r))
                } catch {
                  setPreview(null)
                  report(
                    t(
                      'Only validated Ollama catalogue revisions and complete measurements can be shared.',
                      'Seules les révisions Ollama validées et les mesures complètes peuvent être partagées.',
                    ),
                  )
                }
              }}
            >
              {t('Preview contribution', 'Prévisualiser la contribution')}
            </button>
          </div>
        </details>
      ))}
      {preview && (
        <section className="notice">
          <h3>SiliconFit Open Data</h3>
          <p>
            {t(
              'Nothing is uploaded. Review the entire record below. Share it under CC0 only if you agree. A public GitHub contribution reveals your account.',
              'Aucun envoi. Vérifiez toutes les données ci-dessous. Partagez sous CC0 uniquement si vous acceptez. Une contribution GitHub révèle publiquement votre compte.',
            )}
          </p>
          <pre>{JSON.stringify(preview, null, 2)}</pre>
          <div className="actions">
            <button onClick={() => setPreview(null)}>{t('Close', 'Fermer')}</button>
            <button className="primary" onClick={() => download('contribution.json', preview)}>
              {t('Save reviewed JSON', 'Enregistrer le JSON vérifié')}
            </button>
          </div>
        </section>
      )}
    </>
  )
}
function Playground({ id }: { id: string }) {
  const { t, job, progress, options } = useFit()
  const [draft, write] = useState(''),
    [messages, setMessages] = useState<Message[]>([]),
    [partial, setPartial] = useState('')
  const [stats, update] = useState<Sample | null>(null)
  return (
    <>
      <h2>Playground</h2>
      <p>
        {t(
          'Local Ollama chat. Messages stay in this view. Inference can use substantial memory and CPU.',
          'Conversation Ollama locale, conservée dans cette vue. L’inférence peut mobiliser beaucoup de mémoire et de CPU.',
        )}
      </p>
      {messages.map((m, i) => (
        <p className={'bubble ' + m.role} key={i}>
          {m.content}
        </p>
      ))}
      {partial && <p className="bubble">{partial}</p>}
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!draft.trim() || progress) return
          const next: Message[] = [...messages.slice(-28), { role: 'user', content: draft }]
          let text = ''
          write('')
          setMessages(next)
          const result = await job<Sample>(
            'chat',
            { id, messages: next, options: { ...options, tokens: 256 } },
            (p) => {
              text += p.text ?? ''
              setPartial(text)
            },
          )
          setPartial('')
          if (result) {
            update(result)
            setMessages([...next, { role: 'assistant', content: text }])
          } else {
            setMessages(messages)
            write(draft)
          }
        }}
      >
        <textarea
          required
          maxLength={4096}
          value={draft}
          onChange={(e) => write(e.target.value)}
          placeholder={t('Ask the local model…', 'Interrogez le modèle local…')}
        />
        <div className="between">
          <span>{stats && num(stats.tps, 3) + ' tok/s · TTFT ' + num(stats.ttftMs, 3) + ' ms'}</span>
          <button disabled={!!progress || !draft.trim()} className="primary">
            <Send />
            {t('Send', 'Envoyer')}
          </button>
        </div>
      </form>
    </>
  )
}
export function Runtime({ bench }: { bench: boolean }) {
  const { t, l, go, installed, refresh, options, active, setActive, progress, job, report } = useFit()
  const [confirm, ask] = useState(false)
  const [second, setSecond] = useState('')
  const id = installed?.find((m) => m.id === active)?.id || installed?.[0]?.id || ''
  if (!desktop)
    return (
      <div className="prose">
        {bench && (
          <>
            <BrowserBench />
            <Study />
          </>
        )}
        <h2>
          {bench
            ? t('Measure on your own machine', 'Mesurez sur votre machine')
            : t('Your local library', 'Votre bibliothèque locale')}
        </h2>
        <p>
          {t(
            'This site runs in the browser. Open SiliconFit Desktop to scan your computer, install Ollama models, chat and measure throughput. No account required.',
            'Ce site fonctionne dans le navigateur. Ouvrez SiliconFit Desktop pour détecter votre matériel, installer des modèles Ollama, discuter et mesurer le débit. Aucun compte requis.',
          )}
        </p>
        <button className="primary" onClick={() => go('download')}>
          {l('download')}
          <ArrowRight />
        </button>
        {bench && (
          <>
            <h3>{t('Reproduce a measurement', 'Reproduire une mesure')}</h3>
            <pre>siliconfit benchmark --model qwen3:8b --mode standard --yes</pre>
            <p>
              {t(
                'Use only with a locally installed model. Standard runs one warm-up and three timed requests.',
                'N’utilisez cette commande qu’avec un modèle installé. Le mode standard réalise une chauffe et trois requêtes chronométrées.',
              )}
            </p>
          </>
        )}
      </div>
    )
  return (
    <>
      <div className="between">
        <h3>Ollama</h3>
        <button onClick={refresh}>
          <RefreshCw />
          {t('Refresh', 'Actualiser')}
        </button>
      </div>
      {!installed ? (
        <p>
          {t(
            'Start Ollama on this computer, then refresh.',
            'Démarrez Ollama sur cet ordinateur puis actualisez.',
          )}{' '}
          <Link href="https://ollama.com/download">{t('Install Ollama', 'Installer Ollama')}</Link>
        </p>
      ) : !id ? (
        <button onClick={() => go('discover')}>
          {t('Find a model to install', 'Trouver un modèle à installer')}
        </button>
      ) : (
        <>
          <div className="fields">
            <label>
              {t('Installed model', 'Modèle installé')}
              <select
                disabled={!!progress}
                value={id}
                onChange={(e) => {
                  setActive(e.target.value)
                  setSecond('')
                  ask(false)
                }}
              >
                {installed.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} · {num(m.sizeGB, 3)} GB
                  </option>
                ))}
              </select>
            </label>
            {bench && installed.length > 1 && (
              <label>
                {t('Compare with', 'Comparer avec')}
                <select
                  value={second}
                  onChange={(e) => {
                    setSecond(e.target.value)
                    ask(false)
                  }}
                >
                  <option value="">—</option>
                  {installed
                    .filter((m) => m.id !== id)
                    .map((m) => (
                      <option key={m.id}>{m.id}</option>
                    ))}
                </select>
              </label>
            )}
          </div>
          <Controls bench={bench} />
          {bench ? (
            confirm ? (
              <section className="notice">
                <p>
                  {t(
                    'This benchmark can saturate CPU, GPU and memory. Only technical counters are saved locally. Run now?',
                    'Ce test peut saturer le CPU, le GPU et la mémoire. Seuls les compteurs techniques sont enregistrés localement. Lancer ?',
                  )}
                </p>
                <p>
                  {[id, second].filter(Boolean).join(' + ')} · {options.mode} · {options.context} tokens
                </p>
                <div className="actions">
                  <button onClick={() => ask(false)}>{t('Cancel', 'Annuler')}</button>
                  <button
                    className="primary"
                    onClick={async () => {
                      ask(false)
                      if (!optionsSchema.safeParse(options).success)
                        return report(t('Check expert settings.', 'Vérifiez les paramètres experts.'))
                      for (const tag of new Set([id, second].filter(Boolean)))
                        if (!(await job<Run>('benchmark', { id: tag, options, confirmed: true }))) break
                    }}
                  >
                    {t('Confirm run', 'Confirmer le test')}
                  </button>
                </div>
              </section>
            ) : (
              <button className="primary" disabled={!!progress} onClick={() => ask(true)}>
                {t('Run benchmark', 'Lancer le benchmark')}
              </button>
            )
          ) : (
            <>
              <button
                onClick={() => {
                  setActive(id)
                  go('benchmark')
                }}
              >
                Benchmark <ArrowRight />
              </button>
              <Playground key={id} id={id} />
            </>
          )}
        </>
      )}
      {bench && <History />}
    </>
  )
}

import { useState } from 'react'
import { Download, ChevronDown } from 'lucide-react'
import { useFit, download } from './state.ts'
import { Link, Metrics } from './shared.tsx'
import dataset from '../data/gpu-groups.json' with { type: 'json' }
const { metadata, rows } = dataset
export const gpuCount = rows.length
export function GpuGroups() {
  const { t, l } = useFit()
  const [gpu, setGPU] = useState('')
  const [backend, setBackend] = useState('')
  const [flash, setFlash] = useState('')
  const selected = rows.filter(
    (r) =>
      (!gpu || r.gpu === gpu) && (!backend || r.backend === backend) && (!flash || flash === r.flash),
  )
  const state = (s: string) =>
    s === 'unknown' ? l('unknown') : s === 'off' ? t('Off', 'Désactivée') : t('On', 'Activée')
  return (
    <section className="recordDirectory">
      <h3>
        {metadata.model} · {metadata.quant}
      </h3>
      <p>
        {t(
          'Published llama.cpp runs with 512 prompt tokens and 128 generated tokens. Each group gives equal weight to each contributor. Builds vary. Results are unranked.',
          'Essais llama.cpp publiés avec 512 tokens en entrée et 128 en sortie. Chaque contributeur a le même poids dans son groupe. Les versions varient. Aucun classement entre ces résultats.',
        )}
      </p>
      <p className="recordCredit">
        <Link href={metadata.citation}>localai.computer (2026)</Link> ·{' '}
        <Link href={metadata.license}>CC BY 4.0</Link> ·{' '}
        {t('Aggregated from llama.cpp discussions', 'Agrégats des discussions llama.cpp')}
      </p>
      <div className="recordFilters">
        <label>
          GPU
          <select value={gpu} onChange={(e) => setGPU(e.target.value)}>
            <option value="">{t('All', 'Tout')}</option>
            {[...new Set(rows.map((r) => r.gpu))].sort().map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          {t('Backend', 'Moteur de calcul')}
          <select value={backend} onChange={(e) => setBackend(e.target.value)}>
            <option value="">{t('All', 'Tout')}</option>
            {['CUDA', 'ROCm', 'Vulkan'].map((be) => (
              <option key={be}>{be}</option>
            ))}
          </select>
        </label>
        <label>
          Flash Attention
          <select value={flash} onChange={(e) => setFlash(e.target.value)}>
            <option value="">{t('All', 'Tout')}</option>
            {['on', 'off', 'unknown'].map((s) => (
              <option key={s} value={s}>
                {state(s)}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={() => {
            setBackend('')
            setGPU('')
            setFlash('')
          }}
        >
          {t('Reset', 'Réinitialiser')}
        </button>
      </div>
      <div className="recordTools between">
        <small role="status">
          {selected.length} / {rows.length} {t('groups', 'groupes')} ·{' '}
          {selected.reduce((n, r) => n + r.reports, 0)} {t('reports', 'rapports')}
        </small>
        <button
          className="text"
          disabled={!selected.length}
          onClick={() => download('siliconfit-gpu-summary.json', { metadata, rows: selected })}
        >
          <Download /> JSON
        </button>
      </div>
      {selected.map((r) => (
        <details key={[r.gpu, r.backend, r.flash, r.thread].join('/')} className="record">
          <summary>
            <span>
              <strong>{r.gpu}</strong>
              <small>
                {r.backend} · FA {state(r.flash)}
              </small>
            </span>
            <span>
              <b>
                {r.reports} {t('reports', 'rapports')}
              </b>
              <small>
                {r.contributors} {t('contributors', 'contributeurs')}
              </small>
            </span>
            <span className="recordPlan">
              {r.first} – {r.last}
            </span>
            <span>
              <strong>{r.tps} tok/s</strong>
              <small>MAD {r.mad ?? '—'}</small>
            </span>
            <ChevronDown />
          </summary>
          <div className="recordDetail">
            <Metrics
              items={[
                [t('Model', 'Modèle'), metadata.model + ' ' + metadata.quant],
                ['GPU', r.gpu],
                [t('Backend', 'Moteur'), r.backend],
                ['Flash Attention', state(r.flash)],
              ]}
            />
            <Metrics
              items={[
                [t('Median', 'Médiane'), r.tps + ' tok/s'],
                ['MAD', r.mad === null ? '—' : r.mad + ' tok/s'],
                [t('Period', 'Période'), r.first + ' – ' + r.last],
                ['Source', <Link href={metadata.sources + r.thread}>llama.cpp #{r.thread}</Link>],
              ]}
            />
          </div>
        </details>
      ))}
      <p>
        {t(
          'Median of per-contributor medians. Dispersion is withheld below three contributors. Host CPU, RAM, context and individual identities are omitted.',
          'Médiane des médianes par contributeur. La dispersion est masquée sous trois contributeurs. CPU hôte, RAM, contexte et identités sont absents.',
        )}
      </p>
    </section>
  )
}

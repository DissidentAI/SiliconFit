import { useState, useMemo, useDeferredValue } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { Link } from './shared.tsx'
import { useFit } from './state.ts'
import { modelIndex, modelSnapshot } from '../data/models.ts'
import { findModels } from '../data/search.ts'
const capabilities = [...new Set(modelIndex.flatMap((m) => m.capabilities))].sort()
export default function ModelIndex() {
  const { rows, t, inspect, go } = useFit()
  const [registry, setRegistry] = useState('')
  const [cap, setCap] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const q = useDeferredValue(query)
  const results = useMemo(() => findModels(modelIndex, q, registry, cap), [q, registry, cap])
  const verified = useMemo(() => new Map(rows.map((p) => [p.model.id, p.model])), [rows])
  return (
    <>
      <div className="actions">
        <button onClick={() => go('discover')}>
          <ChevronLeft />
          {t('Compatibility checks', 'Compatibilité')} · {verified.size}
        </button>
        <small>{modelSnapshot.snapshot}</small>
      </div>
      <p>
        {modelSnapshot.ollama.includedTags.toLocaleString()} {t('Ollama tags and', 'tags Ollama et')}{' '}
        {modelSnapshot.hub.repositories.toLocaleString()}{' '}
        {t(
          'Hugging Face repositories. Only pinned variants have a fit calculation and a verified install path. Check the source for terms and availability.',
          'dépôts Hugging Face. Seules les variantes vérifiées permettent un calcul et une installation. Consultez les conditions et la disponibilité à la source.',
        )}
      </p>
      <section className="directory">
        <div className="filters">
          <div className="search">
            <Search />
            <input
              type="search"
              placeholder={t('Name, tag, license or format', 'Nom, tag, licence ou format')}
              aria-label={t('Search database', 'Rechercher dans la base')}
              value={query}
              onChange={(e) => {
                setPage(0)
                setQuery(e.target.value)
              }}
            />
          </div>
          <select
            aria-label={t('Registry', 'Registre')}
            value={registry}
            onChange={(e) => {
              setPage(0)
              setRegistry(e.target.value)
            }}
          >
            <option value="">{t('All sources', 'Toutes les sources')}</option>
            <option>Ollama</option>
            <option>Hugging Face</option>
          </select>
          <select
            aria-label={t('Capability', 'Capacité')}
            value={cap}
            onChange={(e) => {
              setPage(0)
              setCap(e.target.value)
            }}
          >
            <option value="">{t('All capabilities', 'Toutes les capacités')}</option>
            {capabilities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="between">
          <strong role="status">
            {results.length.toLocaleString()} / {modelIndex.length.toLocaleString()}{' '}
            {t('entries', 'fiches')}
          </strong>
          <div className="inline">
            <button
              className="icon"
              aria-label={t('Previous', 'Précédent')}
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </button>
            {page + 1} / {Math.max(1, Math.ceil(results.length / 15))}
            <button
              className="icon"
              aria-label={t('Next', 'Suivant')}
              disabled={(page + 1) * 15 >= results.length}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className="directoryList">
          {results.slice(page * 15, page * 15 + 15).map((m) => {
            const needle = q.toLowerCase().trim().split(/\s+/)
            const matches = m.variants.filter((v) =>
              needle.every((w) =>
                [m.name + ':' + v.tag, v.size, v.digestPrefix].join(' ').toLowerCase().includes(w),
              ),
            )
            return (
              <details className="modelLine" key={m.source}>
                <summary>
                  <span>
                    <strong>{m.name}</strong>
                    <small>
                      {[
                        m.registry,
                        m.tags.length ? m.tags.length + ' tags' : null,
                        ...m.capabilities,
                        m.gated ? t('Restricted', 'Accès limité') : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  <span>{m.description}</span>
                </summary>
                <div className="between">
                  <Link href={m.source}>{t('Original source', 'Source originale')}</Link>
                  <small>{m.updated}</small>
                </div>
                {m.revision && <code>{m.revision}</code>}
                {m.variants.length > 0 && (
                  <div className="tagList">
                    {[...matches, ...m.variants.filter((v) => !matches.includes(v))].map((v) => {
                      const id = m.name + ':' + v.tag
                      const pinned = verified.get(id)
                      return (
                        <div className="between" key={id}>
                          <span>
                            {id}
                            <small>
                              {[v.size, v.context, v.input, v.digestPrefix].filter(Boolean).join(' · ')}
                            </small>
                          </span>
                          {pinned && pinned.digest.startsWith(v.digestPrefix) && (
                            <button className="text" onClick={() => inspect(id)}>
                              {t('Check fit', 'Vérifier')}
                              <ChevronRight />
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </details>
            )
          })}
        </div>
        {!results.length && (
          <p>
            {t(
              'No local results. Try another tag or clear the filters.',
              'Aucun résultat local. Essayez un autre tag ou effacez les filtres.',
            )}
          </p>
        )}
        {query.trim() && (
          <p className="credit">
            {t(
              'Continue on an external site with this query',
              'Transmettre cette recherche à un site externe',
            )}{' '}
            ·{' '}
            <Link href={'https://huggingface.co/models?search=' + encodeURIComponent(query)}>
              Hugging Face
            </Link>{' '}
            · <Link href={'https://ollama.com/search?q=' + encodeURIComponent(query)}>Ollama</Link>
          </p>
        )}
      </section>
    </>
  )
}

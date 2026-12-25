import pkg from '../../package.json' with { type: 'json' }
import { useState } from 'react'
import { entries, type Entry, groupKey } from '../data/index.ts'
import { useFit, github, download, num } from './state.ts'
import { Link, Numeric } from './shared.tsx'
import { Download } from 'lucide-react'
import { Records } from './Records.tsx'
export function Leaderboard() {
  return (
    <Records approved={entries.length}>
      <Community />
    </Records>
  )
}
function Community() {
  const { t } = useFit()
  const [filters, set] = useState<Record<string, string>>({})
  const [sort, order] = useState('speed')
  const keys = [
    'model',
    'gpu',
    'cpu',
    'os',
    'quant',
    'backend',
    'ramGB',
    'vramGB',
    'context',
    'protocol',
  ] as const
  const filtered = entries
    .filter((r) => keys.every((k) => !filters[k] || String(r[k]) === filters[k]))
    .filter((r) =>
      sort === 'cpu'
        ? r.backend === 'CPU'
        : sort === 'apple'
          ? r.unified && r.os === 'macOS'
          : sort === 'energy'
            ? !!r.energyJ
            : sort === 'vram'
              ? !!r.vramGB
              : true,
    )
  const score = (r: Entry) =>
    sort === 'energy' ? -r.energyJ! : sort === 'vram' ? r.tps / r.vramGB! : r.tps
  const groups = new Map<string, Entry[]>()
  for (const e of filtered) {
    const k = groupKey(e)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(e)
  }
  return (
    <>
      <p>
        {t(
          'Reviewed measurements only. Each workload, revision and runtime is ranked separately.',
          'Mesures vérifiées uniquement. Chaque charge, révision et moteur a son propre classement.',
        )}
      </p>
      <div className="actions">
        <Link href={github + '/blob/main/data/README.md'}>Data Card</Link>
        <button onClick={() => download('siliconfit-benchmarks.json', filtered)}>
          <Download />
          JSON ({filtered.length})
        </button>
      </div>
      {entries.length > 0 ? (
        <div className="fields">
          {keys.map((k) => (
            <label key={k}>
              {k}
              <select onChange={(e) => set({ ...filters, [k]: e.target.value })}>
                <option value="">{t('All', 'Tout')}</option>
                {[...new Set(entries.map((r) => String(r[k])))].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            {t('Objective', 'Objectif')}
            <select value={sort} onChange={(e) => order(e.target.value)}>
              <option value="speed">tok/s</option>
              <option value="vram">tok/s / GiB</option>
              <option value="energy">J / token</option>
              <option value="cpu">CPU</option>
              <option value="apple">Apple Silicon</option>
            </select>
          </label>
        </div>
      ) : (
        <div className="notice">
          <h3>{t('No approved measurements yet', 'Aucune mesure approuvée')}</h3>
          <p>
            {t(
              'Run a benchmark in Desktop, review the anonymized JSON, then contribute it voluntarily. Nothing is sent automatically.',
              'Lancez un test dans Desktop et vérifiez le JSON anonymisé avant toute contribution volontaire. Aucun envoi automatique.',
            )}
          </p>
          <Link href={github + '/blob/main/docs/dataset.md'}>
            {t('Contribution guide', 'Guide de contribution')}
          </Link>
        </div>
      )}
      {[...groups].map(([k, group]) => (
        <section key={k}>
          <h3>
            {group[0].model} · {group[0].version} · {group[0].context} tokens
          </h3>
          <code>{k}</code>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    'CPU',
                    'GPU',
                    t('System', 'Système'),
                    'RAM',
                    'VRAM',
                    'Backend',
                    'n',
                    'tok/s',
                    'MAD',
                    'J/token',
                    'tok/s/GiB',
                    'Date',
                  ].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {group
                  .sort((a, b) => score(b) - score(a))
                  .map((r, i) => (
                    <tr key={i}>
                      <td>{r.cpu}</td>
                      <td>{r.gpu ? r.gpuCount + ' × ' + r.gpu : '—'}</td>
                      <td>
                        {r.os} · {r.arch}
                      </td>
                      <td>{r.ramGB ? r.ramGB + ' GiB' : '—'}</td>
                      <td>{r.vramGB ? r.vramGB + ' GiB' : r.memory}</td>
                      <td>{r.backend}</td>
                      <td>{r.samples.length}</td>
                      <td>{num(r.tps, 3)}</td>
                      <td>{num(r.spread)}</td>
                      <td>{num(r.energyJ)}</td>
                      <td>{r.vramGB ? num(r.tps / r.vramGB) : '—'}</td>
                      <td>{r.date}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </>
  )
}
export function Settings() {
  const { lang, setLang, theme, setTheme, t, tariff, setTariff, volume, setVolume, hardware } = useFit()
  return (
    <>
      <div className="fields">
        <label>
          {t('Language', 'Langue')}
          <select value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="en">English</option>
            <option value="fr">Français</option>
          </select>
        </label>
        <label>
          {t('Appearance', 'Apparence')}
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="light">{t('Light', 'Clair')}</option>
            <option value="dark">{t('Dark', 'Sombre')}</option>
          </select>
        </label>
      </div>
      <h3>{t('Electricity assumptions', 'Hypothèses électriques')}</h3>
      <p>
        {t(
          'Replace these examples with your rate and monthly output. Enter whole-system load in Hardware Lab.',
          'Remplacez ces exemples par votre tarif et votre volume de sortie mensuel. Indiquez la puissance dans le simulateur.',
        )}
      </p>
      <div className="fields">
        <Numeric label="€ / kWh" value={tariff} onChange={(n) => setTariff(Math.max(0, n ?? 0))} />
        <Numeric
          label={t('Tokens per month', 'Tokens par mois')}
          max={1e12}
          value={volume}
          onChange={(n) => setVolume(Math.max(0, n ?? 0))}
        />
      </div>
      <h3>{t('Privacy', 'Confidentialité')}</h3>
      <p>
        {t(
          'No telemetry. No automatic contributions. Only display preferences persist in the browser. Hardware exports are for personal use. Desktop keeps the last 100 benchmarks in your home folder.',
          'Aucune télémétrie ni contribution automatique. Seuls les réglages visuels persistent dans le navigateur. Les rapports matériels sont à usage privé. Desktop conserve les 100 derniers tests dans votre dossier personnel.',
        )}
      </p>
      <button onClick={() => download('siliconfit.json', hardware)}>
        <Download />
        {t('Export hardware report', 'Exporter le rapport matériel')}
      </button>
    </>
  )
}
export function Downloads() {
  const { t } = useFit()
  const mobile = /Android|iPad|iPhone|Mobile/i.test(navigator.userAgent)
  const platform = mobile
    ? ''
    : /win/i.test(navigator.platform)
      ? 'Windows'
      : /mac/i.test(navigator.platform)
        ? 'macOS'
        : /linux/i.test(navigator.platform)
          ? 'Linux'
          : ''
  const tag = 'v' + pkg.version
  const base = github + '/releases/download/' + tag + '/'
  const packages = [
    { os: 'Windows', cpu: 'x64', file: 'windows-x64', formats: ['exe'] },
    { os: 'macOS', cpu: 'Apple Silicon', file: 'macos-arm64', formats: ['dmg'] },
    { os: 'macOS', cpu: 'Intel', file: 'macos-x64', formats: ['dmg'] },
    { os: 'Linux', cpu: 'x64', file: 'linux-amd64', formats: ['AppImage', 'deb'] },
    { os: 'Linux', cpu: 'ARM64', file: 'linux-arm64', formats: ['AppImage', 'deb'] },
  ].sort((a, b) => Number(b.os === platform) - Number(a.os === platform))
  return (
    <div className="prose">
      <h2>SiliconFit Desktop</h2>
      <p>
        {t(
          'Your hardware. Your models. Your intelligence.',
          'Votre matériel. Vos modèles. Votre intelligence.',
        )}
      </p>
      <p>
        {t(
          'The desktop launcher opens the same interface locally and scans the machine. Choose the build matching your processor.',
          'Le lanceur ouvre cette interface en local et détecte votre matériel. Choisissez la version adaptée à votre processeur.',
        )}
      </p>
      <div className="actions">
        <Link href={github + '/releases/tag/' + tag}>{tag}</Link>
        <Link href="https://dissidentai.github.io/SiliconFit/data/SiliconFit.sqlite">
          {t('SQLite · latest data', 'SQLite · données récentes')}
        </Link>
        <Link href={base + 'SiliconFit.sqlite'}>
          {t('SQLite · release', 'SQLite · version publiée')}
        </Link>
        <Link href={base + 'SiliconFit-offline.html'}>{t('Offline HTML', 'HTML hors ligne')}</Link>
        <Link href={base + 'SHA256SUMS'}>SHA256SUMS</Link>
      </div>
      <p>
        {t(
          'Windows builds are unsigned. Mac builds are not notarized. Verify the checksum. If the app is blocked, keep protections enabled and build from source.',
          'L’EXE Windows est non signé. Les versions Mac ne sont pas notariées. Vérifiez l’empreinte. En cas de blocage, gardez les protections actives et utilisez les sources.',
        )}
      </p>
      <div className="downloads">
        {packages.map((pkg) => (
          <div className="between" key={pkg.file}>
            <span>
              <strong>{pkg.os}</strong> · {pkg.cpu}
            </span>
            <div className="actions">
              {pkg.formats.map((format) => (
                <a
                  key={format}
                  className={'button ' + (platform === pkg.os ? 'primary' : '')}
                  href={base + 'SiliconFit-' + pkg.file + '.' + format}
                  aria-label={pkg.os + ' ' + pkg.cpu + ' ' + format}
                  rel="noreferrer"
                >
                  <Download />
                  {format === 'AppImage' ? format : format.toUpperCase()}
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
      <h3>{t('From source · Node 22.13+', 'Depuis les sources · Node 22.13+')}</h3>
      <pre>{'git clone ' + github + '.git\ncd SiliconFit\nnpm ci\nnpm run build\nnpm run desktop'}</pre>
      <Link href="https://ollama.com/download">
        {t(
          'Install Ollama for local chat and model pulls',
          'Installer Ollama pour discuter et télécharger',
        )}
      </Link>
    </div>
  )
}
export function Docs() {
  const { t } = useFit()
  return (
    <div className="prose">
      <h2>Your hardware. Your models. Your intelligence.</h2>
      <p>
        {t(
          'Choose a hardware profile or import your Desktop report, select a use case, then open a recommendation. Check the boxes beside models to compare variants.',
          'Choisissez une configuration ou importez votre rapport Desktop, sélectionnez un usage puis ouvrez une recommandation. Cochez les modèles à comparer.',
        )}
      </p>
      <h3>{t('Reading the estimates', 'Comprendre les estimations')}</h3>
      <p>
        {t(
          'We budget weights, an F16 key/value cache and runtime overhead. Shared and unified memory are never added to dedicated VRAM. Rates use assumed bandwidth efficiency and optional compute limits. Ranges are scenarios, not measured confidence intervals. A dash means unknown.',
          'Les calculs incluent poids, cache clé-valeur F16 et moteur. La mémoire partagée ou unifiée ne s’ajoute jamais à la VRAM dédiée. Les débits dépendent de la bande passante et du calcul. Les intervalles illustrent des scénarios sans garantie statistique. Un tiret indique une donnée inconnue.',
        )}
      </p>
      <p>
        {t(
          'Fit describes loading and generation. Disk space is checked separately. Task tags and parameter counts are ranking heuristics. Pareto highlights variants with no better trade-off across the available metrics.',
          'La compatibilité concerne le chargement et la génération. Le disque est vérifié séparément. Les usages et le nombre de paramètres guident le classement. Pareto repère les compromis non dominés pour les indicateurs disponibles.',
        )}
      </p>
      <h3>{t('Local measurements', 'Mesures locales')}</h3>
      <p>
        {t(
          'Start Ollama, review the model terms, and confirm the download. Use Benchmark for a warm-up and timed requests. MAD measures the typical absolute deviation from the median. Experimental calibration transfers observed bandwidth only across similar CPU workloads.',
          'Démarrez Ollama, vérifiez la licence, puis confirmez le téléchargement. Benchmark effectue une chauffe et des mesures chronométrées. MAD désigne la médiane des écarts absolus à la médiane. La calibration expérimentale transfère la bande passante observée entre charges CPU similaires.',
        )}
      </p>
      <div className="actions">
        {[
          'engine',
          'hardware',
          'database',
          'systems',
          'models',
          'records',
          'benchmark',
          'dataset',
          'cli',
        ].map((d) => (
          <Link key={d} href={github + '/blob/main/docs/' + d + '.md'}>
            {d}
          </Link>
        ))}
        <Link href={github}>GitHub</Link>
      </div>
    </div>
  )
}

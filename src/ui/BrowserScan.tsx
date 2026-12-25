import { useState, useRef } from 'react'
import { ScanLine, ArrowRight, X } from 'lucide-react'
import { useFit } from './state.ts'
import { browserScan, type BrowserScan } from '../browser.ts'
import { Metrics, Numeric } from './shared.tsx'
import { profile } from '../profile.ts'

export function DetectBrowser() {
  const { t, l, apply, go, report } = useFit()
  const dialog = useRef<HTMLDialogElement>(null)
  const [scan, setScan] = useState<BrowserScan | null>(null)
  const [ram, setRam] = useState<number | null>(null)
  const [busy, wait] = useState(false)
  const h = scan?.hardware
  const unknown = l('unknown')
  async function run() {
    wait(true)
    try {
      setScan(await browserScan())
    } catch (e) {
      report(e)
      dialog.current?.close()
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <button
        onClick={() => {
          setScan(null)
          setRam(null)
          dialog.current?.showModal()
        }}
      >
        <ScanLine />
        {t('Detect device', 'Détecter')}
      </button>
      <dialog ref={dialog} aria-labelledby="scan-title">
        <article>
          <div className="between">
            <h2 id="scan-title">{t('Browser detection', 'Détection web')}</h2>
            <button
              className="icon"
              aria-label={t('Close', 'Fermer')}
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <p>
            {t(
              'Read OS, device, logical processors, graphics adapter and approximate memory in this tab. Nothing is saved or sent.',
              'Lecture du système, appareil, processeurs logiques, adaptateur graphique et mémoire approximative dans cet onglet. Aucune sauvegarde ni transmission.',
            )}
          </p>
          {!scan || !h ? (
            <button className="primary" disabled={busy} onClick={run}>
              <ScanLine />
              {busy ? t('Detecting…', 'Détection…') : t('Scan locally', 'Analyser localement')}
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const checked = profile.safeParse({ ...h, device: scan.model || undefined, ramGB: ram })
                if (!checked.success) return
                apply(checked.data, 'browser')
                dialog.current?.close()
                go('lab')
              }}
            >
              <Metrics
                items={[
                  ['OS', h.os === 'unknown' ? unknown : h.os],
                  [t('Device', 'Appareil'), scan.model || unknown],
                  [t('Architecture', 'Architecture'), h.arch === 'unknown' ? unknown : h.arch],
                  [t('Logical processors', 'Processeurs logiques'), h.threads ?? unknown],
                  [
                    'GPU ' + scan.api,
                    scan.software
                      ? t('Software renderer', 'Rendu logiciel')
                      : (h.gpus[0]?.name ?? unknown),
                  ],
                  [
                    t('Rounded RAM hint', 'Indication RAM arrondie'),
                    scan.ramHint ? scan.ramHint + ' GiB' : unknown,
                  ],
                ]}
              />
              <Numeric
                label={t('Installed RAM · GiB (optional)', 'RAM installée · Gio (facultatif)')}
                min={0.1}
                value={ram}
                onChange={setRam}
              />
              <p>
                {t(
                  'Browsers may cap or hide values. Enter known RAM or choose a device in Hardware Lab. The initial plan uses CPU only.',
                  'Le navigateur peut plafonner ou masquer les valeurs. Indiquez la RAM connue ou choisissez un appareil dans le simulateur. La simulation initiale utilise le CPU seul.',
                )}
              </p>
              <button className="primary">
                {t('Review in Hardware Lab', 'Vérifier dans le simulateur')} <ArrowRight />
              </button>
            </form>
          )}
        </article>
      </dialog>
    </>
  )
}

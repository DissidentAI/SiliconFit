// Opt-in offline inference using a user-provided, digest-checked Stories260K.
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const file = process.argv[2]
assert(
  file && process.argv.includes('--yes'),
  'Provide the Stories260K path and --yes for a short inference check',
)
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 780 }, locale: 'en-US' })
  page.setDefaultTimeout(15000)
  const requests = []
  page.on('request', (r) => {
    if (r.url().startsWith('http')) requests.push(r.url())
  })
  await page.goto(pathToFileURL('build/SiliconFit-offline.html').href + '#benchmark')
  await page.context().setOffline(true)
  const pane = page.locator('.browserBench')
  await pane.locator('input[type=file]').setInputFiles(file)
  for (const engine of process.argv.includes('--webgpu') ? ['cpu', 'gpu'] : ['cpu']) {
    await pane.locator('select').selectOption(engine)
    await pane.getByRole('button', { name: 'Run browser test' }).click()
    await pane
      .getByRole('status')
      .filter({ hasText: /verified|No WebGPU|discarded|Check the|Stopped/ })
      .waitFor()
    assert.equal(await pane.locator('.inline [role=status]').innerText(), '16 verified tokens per run')
    const saved = page.waitForEvent('download')
    await pane.getByRole('button', { name: /Save timings/ }).click()
    const data = JSON.parse(await readFile(await (await saved).path(), 'utf8'))
    assert.deepEqual(Object.keys(data), [
      'protocol',
      'backend',
      'fallback',
      'sha256',
      'generated',
      'warmup',
      'milliseconds',
      'medianTps',
      'madTps',
    ])
    assert.equal(data.backend, engine === 'cpu' ? 'CPU JS' : 'WebGPU')
    assert.equal(data.milliseconds.length, 3)
    assert(data.milliseconds.every((x) => x > 0))
    assert.equal(data.medianTps, 16000 / [...data.milliseconds].sort((a, b) => a - b)[1])
    const noisy =
      data.madTps > 0.15 * data.medianTps ||
      data.milliseconds.some((ms) => Math.abs(16000 / ms - data.medianTps) > 0.35 * data.medianTps)
    assert.equal(await pane.getByText(/High variability/).isVisible(), noisy)
    assert(await page.evaluate(() => document.body.scrollWidth <= 320))
    assert.deepEqual(requests, [])
    if (process.env.SCREEN_DIR)
      await pane.screenshot({ path: process.env.SCREEN_DIR + '/browser-' + engine + '.png' })
    console.log(JSON.stringify(data))
  }
} finally {
  await browser.close()
}

import pkg from '../package.json' with { type: 'json' }
import { test, expect } from '@playwright/test'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { example } from '../src/profile.ts'
import { recommend } from '../src/engine/index.ts'

for (const width of [1536, 1280, 768, 390, 320]) {
  test('Overview, details, comparison and navigation at ' + width, async ({ page }) => {
    const issues: string[] = []
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) issues.push(m.text())
    })
    page.on('pageerror', (e) => issues.push(e.message))
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1024 })
    await page.goto('/')
    await expect(page).toHaveTitle(/SiliconFit.*local AI/)
    await expect(page.locator('h1')).toHaveText('Overview')
    await expect(page.locator('.result')).toHaveCount(5)
    await page.evaluate(() => document.fonts.ready)
    expect(
      await page.evaluate(() => Array.from(document.images).every((i) => i.naturalWidth > 0)),
    ).toBe(true)
    if (process.env.SF_SHOTS)
      await page.screenshot({
        path: process.env.SF_SHOTS + '/overview-' + width + '.png',
        fullPage: true,
      })
    await page.getByLabel('Use case').selectOption('coding')
    const first = recommend(example, 'coding', 4096)[0]
    await expect(page.locator('.result').first()).toHaveAttribute('data-model', first.model.id)
    await page.locator('.identity').first().click()
    await expect(page.getByRole('dialog')).toContainText(first.model.id)
    await page.keyboard.press('Escape')
    await page.locator('.result input').nth(0).check()
    await page.locator('.result input').nth(1).check()
    await page.locator('.selection .primary').click()
    await expect(page.locator('table thead th')).toHaveCount(3)
    for (const key of [
      'lab',
      'models',
      'benchmark',
      'leaderboard',
      'settings',
      'docs',
      'download',
      'discover',
      'overview',
    ]) {
      if (width <= 1060) await page.getByLabel('Menu', { exact: true }).click()
      await page.locator('nav a:not(.brand)[href="#' + key + '"]').click()
      await expect(page.locator('nav a.active')).toHaveAttribute('href', '#' + key)
      if (key === 'download') {
        const links = page.locator('.downloads a')
        await expect(links).toHaveCount(7)
        const paths = await links.evaluateAll((items) => items.map((item) => item.getAttribute('href')))
        expect(new Set(paths).size).toBe(7)
        expect(
          paths.every((link) =>
            link?.startsWith(
              'https://github.com/DissidentAI/SiliconFit/releases/download/v' +
                pkg.version +
                '/SiliconFit-',
            ),
          ),
        ).toBe(true)
      }
      expect(await page.evaluate(() => document.body.scrollWidth), key).toBeLessThanOrEqual(width)
    }
    expect(issues).toEqual([])
  })
}
test('Hardware Lab, import, search, comparison, language and theme', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Edit hardware').click()
  await page.getByText('CPU only', { exact: true }).click()
  await page.getByLabel('RAM · GiB', { exact: true }).fill('8')
  await page.getByLabel('Context · tokens').fill('2048')
  await page.getByRole('button', { name: 'Apply configuration' }).click()
  await expect(page.locator('.profile')).toContainText('8 GiB')
  await expect(page.locator('.listFoot')).toContainText('2048')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByRole('alert')).toContainText('Invalid')
  await page.locator('input[type=file]').setInputFiles({
    name: 'scan.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(example)),
  })
  await expect(page.locator('.profile')).toContainText('Imported')
  await page.getByText('Explore all models').click()
  await page.getByRole('searchbox').fill('qwen3:8b')
  await page.getByLabel('Quantization').selectOption('Q8_0')
  await expect(page.locator('.result')).toHaveCount(1)
  await page.getByText('Settings', { exact: true }).click()
  await page.getByLabel('Appearance').selectOption('dark')
  await page.getByLabel('Language').selectOption('fr')
  await page.reload()
  await expect(page.locator('h1')).toHaveText('Réglages')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
test('Packaged app scans the actual host and shares the CLI engine', async ({ page }) => {
  const exe = 'build/siliconfit.cjs'
  const child = spawn(process.execPath, [exe, 'desktop', '--no-open'], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  try {
    const url = String((await once(child.stdout, 'data'))[0]).match(/http:\/\/127.0.0.1:\d+/)![0]
    await page.goto(url)
    await expect(page.locator('.profile')).toContainText('Detected', { timeout: 18000 })
    const cli = JSON.parse(
      execFileSync(process.execPath, [exe, 'simulate', '--json'], { encoding: 'utf8' }),
    )
    await page.locator('input[type=file]').setInputFiles({
      name: 'device.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(cli.hardware)),
    })
    const id = cli.results[0].model.id
    await expect(page.locator('.result').first()).toHaveAttribute('data-model', id)
    const text = await page.locator('.result .rate').first().innerText()
    await page.goto('/')
    await expect(page.locator('.result').first()).toHaveAttribute('data-model', id)
    await expect(page.locator('.result .rate').first()).toHaveText(text)
  } finally {
    child.kill()
  }
})

test('Optional offline export loads the full catalogue without requests', async ({ page }) => {
  const { pathToFileURL } = await import('node:url')
  execFileSync(process.execPath, ['scripts/offline.mjs'])
  const errors: string[] = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.context().setOffline(true)
  await page.goto(pathToFileURL('build/SiliconFit-offline.html').href)
  await expect(page.locator('.result')).toHaveCount(5)
  await expect
    .poll(() => page.evaluate(() => Array.from(document.images).every((i) => i.naturalWidth > 0)))
    .toBe(true)
  await page.getByText('Explore all models').click()
  await expect(page.locator('.result')).toHaveCount(recommend(example, 'general', 4096).length)
  expect(errors).toEqual([])
})

test('KV occupancy in the simulator stays in bounds and matches the CLI', async ({ page }) => {
  const issues: string[] = []
  page.on('pageerror', (e) => issues.push(e.message))
  await page.goto('/#lab')
  const occupancy = page.getByLabel('Mean KV occupancy')
  await occupancy.fill('4097')
  await expect(page.getByText('Apply configuration')).toBeDisabled()
  await occupancy.fill('128')
  await page.getByText('Apply configuration').click()
  await page.locator('.identity').first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('128 tokens')
  const result = JSON.parse(
    execFileSync(
      process.execPath,
      ['build/siliconfit.cjs', 'simulate', '--occupied', '128', '--json'],
      { encoding: 'utf8' },
    ),
  ).results[0]
  expect(result.occupiedTokens).toBe(128)
  await expect(dialog).toContainText(result.model.id)
  const rate = result.speed.map((x: number) => String(+x.toPrecision(x >= 100 ? 3 : 2))).join(' – ')
  await expect(dialog).toContainText(rate)
  expect(issues).toEqual([])
})

test('published CPU study shows the actual samples and explains rejected calibration', async ({
  page,
}) => {
  await page.goto('/#benchmark')
  await expect(page.locator('.bars [role=listitem]')).toHaveCount(5)
  await expect(page.locator('.finding')).toContainText('+7.1')
  await page.getByLabel('Test series').selectOption('0')
  await expect(page.locator('.bars [role=listitem]')).toHaveCount(3)
  await expect(page.locator('.finding')).toContainText('excluded')
  const download = page.waitForEvent('download')
  await page.getByText('Raw data').click()
  expect((await download).suggestedFilename()).toEqual('siliconfit-cpu-runs.json')
})

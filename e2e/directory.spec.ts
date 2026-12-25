import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

for (const width of [1360, 390, 320]) {
  test('Phone search and offline recommendation parity at ' + width, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width, height: 850 })
    if (width === 390) {
      execFileSync(process.execPath, ['scripts/offline.mjs'])
      page.on('request', (r) => {
        if (!r.url().startsWith('data:') && !r.url().startsWith('file:')) errors.push(r.url())
      })
      await page.context().setOffline(true)
      await page.goto(pathToFileURL('build/SiliconFit-offline.html').href + '#phones')
    } else await page.goto('/#phones')
    const fits = async () =>
      expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width)
    await page.getByLabel('Find hardware').fill('iPhone 16')
    await expect(page.locator('.partLine').first()).toContainText('iPhone 16')
    await expect(page.locator('.partLine').filter({ hasText: 'iPhone 15' })).toHaveCount(0)
    await page.getByLabel('Find hardware').fill('Pixel 9')
    await page.getByLabel('Manufacturer').selectOption('Google')
    await expect(page.locator('.partLine').first()).toContainText('Google Pixel 9')
    await fits()
    await page.locator('.partLine button').filter({ hasText: 'Google Pixel 9' }).first().click()
    await expect(page.getByLabel('RAM · GiB', { exact: true })).toHaveValue('12')
    await expect(page.getByRole('combobox', { name: 'OS', exact: true })).toHaveValue('Android')
    await page.getByLabel('App RAM limit').fill('3')
    await expect(page.getByRole('meter', { name: 'RAM budget' })).toHaveAttribute('max', '3')
    await page.getByText('Apply configuration').click()
    const cli = JSON.parse(
      execFileSync(
        process.execPath,
        [
          'build/siliconfit.cjs',
          'simulate',
          '--device',
          'Google Pixel 9',
          '--app-limit',
          '3',
          '--json',
        ],
        { encoding: 'utf8', maxBuffer: 2 ** 22 },
      ),
    )
    await expect(page.locator('.profile')).toContainText('Google Pixel 9')
    await expect(page.locator('.result').first()).toHaveAttribute('data-model', cli.results[0].model.id)
    await expect(page.locator('.result .rate').first()).toHaveText('Unknown')
    await fits()
    await page.getByText('Explore all models').click()
    await page.getByRole('button', { name: /Model database/ }).click()
    await page.getByLabel('Search database').fill('qwen3:8b-q8_0')
    await expect(page.locator('.modelLine')).toHaveCount(1)
    await page.locator('.modelLine summary').click()
    const row = page.locator('.tagList .between').first()
    await expect(row).toContainText('qwen3:8b-q8_0')
    await row.getByText('Check fit').click()
    await expect(page.getByRole('dialog')).toContainText('qwen3:8b-q8_0')
    await page.keyboard.press('Escape')
    await page.getByLabel('Search database').fill('whisper')
    await page.getByLabel('Registry').selectOption('Hugging Face')
    await expect(page.locator('.modelLine').first()).toContainText(/whisper/i)
    await fits()
    expect(errors).toEqual([])
  })
}
test('Replacing the graphics card requires choosing a simulation backend', async ({ page }) => {
  await page.goto('/#lab')
  await page.getByText('Hardware database').click()
  await page.getByLabel('Product type').selectOption('gpu')
  await page.getByLabel('Find hardware').fill('RTX 4090')
  await page.locator('.partLine button').first().click()
  await expect(page.getByRole('combobox', { name: 'Backend' })).toHaveValue('unknown')
  await expect(page.getByLabel('VRAM · GiB')).toHaveValue('24')
  await page.getByRole('combobox', { name: 'Backend' }).selectOption('CUDA')
  await page.getByText('Apply configuration').click()
  await expect(page.locator('.profile')).toContainText('4090')
  await expect(page.locator('.profile')).toContainText('24 GiB VRAM')
})

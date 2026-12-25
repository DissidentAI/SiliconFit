import { test, expect } from '@playwright/test'

test('device detection requests only selected browser hints and keeps them in this tab', async ({
  page,
}) => {
  const leaks: string[] = []
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      deviceMemory: { value: 8 },
      hardwareConcurrency: { value: 12 },
      userAgentData: {
        value: {
          platform: 'Android',
          getHighEntropyValues: async (keys: string[]) => {
            if (keys.join() !== 'architecture,bitness,model') throw Error('Unnecessary hints')
            return { model: 'Test phone', architecture: 'arm', bitness: '64' }
          },
        },
      },
      gpu: { value: { requestAdapter: async () => ({ info: { description: 'Test GPU' } }) } },
    })
  })
  await page.goto('/')
  await page.getByText('Detect device').click()
  page.on('request', (req) => leaks.push(req.url()))
  await page.getByText('Scan locally').click()
  const modal = page.getByRole('dialog')
  await expect(modal).toContainText('Test GPU')
  await expect(modal).toContainText('arm64')
  await expect(modal).toContainText('12')
  await expect(modal).toContainText('8 GiB')
  await expect(modal.getByRole('spinbutton')).toHaveValue('')
  await modal.getByRole('spinbutton').fill('6')
  await page.getByText('Review in Hardware Lab').click()
  await expect(page.getByLabel('RAM · GiB', { exact: true })).toHaveValue('6')
  await expect(page.getByLabel('Cores', { exact: true })).toHaveValue('')
  await expect(page.getByRole('combobox', { name: 'Backend', exact: true })).toHaveValue('CPU')
  await page.getByLabel('App RAM limit').fill('2.5')
  await page.getByText('Apply configuration').click()
  await expect(page.locator('.profile')).toContainText('Test phone')
  await expect(page.locator('.profile')).toContainText('12 threads')
  await expect(page.locator('.rate').first()).toContainText('Unknown')
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Test phone')
  expect(leaks).toEqual([])
})

test('real browser detection on a compact screen handles missing or redacted capabilities', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await page.getByText('Detect device').click()
  await page.getByText('Scan locally').click()
  await expect(page.getByText('Review in Hardware Lab')).toBeVisible()
  await expect(page.getByRole('dialog')).toContainText('Logical processors')
  await page.getByText('Review in Hardware Lab').click()
  await expect(page.getByLabel('RAM · GiB', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Cores', { exact: true })).toHaveValue('')
  await page.getByRole('combobox', { name: 'OS', exact: true }).selectOption('iOS')
  await page.getByLabel('RAM · GiB', { exact: true }).fill('4')
  await page.getByLabel('App RAM limit').fill('0.2')
  await page.getByText('Apply configuration').click()
  await expect(page.locator('.result')).toHaveCount(0)
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(320)
})

test('browser GPU lookup requires a manual variant and backend selection', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', {
      value: {
        requestAdapter: async () => ({
          info: { description: 'NVIDIA GeForce RTX 4090 (0x00002684) Direct3D11' },
        }),
      },
    })
  })
  await page.goto('/')
  await page.getByText('Detect device').click()
  await page.getByText('Scan locally').click()
  await page.getByText('Review in Hardware Lab').click()
  await page.getByText('Look up RTX 4090').click()
  await expect(page.getByLabel('Find hardware')).toHaveValue('RTX 4090')
  await expect(page.getByRole('combobox', { name: 'Backend' })).toHaveValue('CPU')
  await page.locator('.partLine button').first().click()
  await expect(page.getByRole('combobox', { name: 'Backend' })).toHaveValue('unknown')
  await expect(page.getByLabel('VRAM · GiB')).toHaveValue('24')
})

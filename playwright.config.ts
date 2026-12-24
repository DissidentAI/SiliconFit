import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 45000,
  use: { baseURL: 'http://127.0.0.1:4194', locale: 'en-US', reducedMotion: 'reduce' },
  webServer: {
    command: 'npm exec -- vite preview --port 4194 --host 127.0.0.1 --strictPort',
    url: 'http://127.0.0.1:4194',
    timeout: 20000,
  },
})

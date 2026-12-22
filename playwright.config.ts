import { defineConfig } from '@playwright/test'

export default defineConfig({
  fullyParallel: true,
  testDir: 'e2e',
  timeout: 15_000,
})

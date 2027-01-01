import { defineConfig } from '@playwright/test'

// Runs against the built app: `npm run build` first.
export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'packaged.spec.ts',
  globalSetup: './e2e/setup.ts',
  timeout: 30_000,
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
})

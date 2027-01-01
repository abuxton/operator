import { defineConfig } from '@playwright/test'

// GitHub's Macs draw without a graphics chip, so the rain takes several times longer to fall there.
const slow = Boolean(process.env.CI) && process.platform === 'darwin'

// Runs against the built app: `npm run build` first.
export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'packaged.spec.ts',
  globalSetup: './e2e/setup.ts',
  timeout: slow ? 90_000 : 30_000,
  expect: { timeout: slow ? 20_000 : 5_000 },
  fullyParallel: true,
  workers: slow ? 2 : 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
})

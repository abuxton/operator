import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// Runs against the packaged app for this computer: `npm run package` first.
export default defineConfig({ ...base, testIgnore: [], testMatch: 'packaged.spec.ts', timeout: 60_000 })

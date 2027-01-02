import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // Starting git a dozen times, as some tests do, can take over 5 seconds on GitHub's Windows.
    testTimeout: process.platform === 'win32' ? 20_000 : 5000,
    include: ['{core,electron,plugin-host,plugins,examples,src}/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
  },
})

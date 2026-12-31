import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['{core,electron,plugin-host,plugins,src}/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
  },
})

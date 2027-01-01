import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['{core,electron,plugin-host,plugins,examples,src}/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
  },
})

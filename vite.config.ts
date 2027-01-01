import { existsSync, readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type Rollup } from 'vite'
import electron from 'vite-plugin-electron/simple'

// Every folder in plugins/ with a manifest is a package. There is no list to maintain.
const packages = readdirSync('plugins').filter((id) => existsSync(`plugins/${id}/operator.plugin.json`))
const entries = Object.fromEntries(packages
  .filter((id) => existsSync(`plugins/${id}/index.ts`))
  .map((id) => [`plugins/${id}/index`, `plugins/${id}/index.ts`]))

const copyPluginFiles = (): Plugin => ({
  name: 'copy-plugin-files',
  generateBundle() {
    const files = packages.flatMap((id) => [`plugins/${id}/operator.plugin.json`, `plugins/${id}/README.md`])
    // `lint` says when a document is missing. A plugin that is still being written can do without.
    for (const fileName of ['plugins/support.json', ...files].filter((file) => existsSync(file))) {
      this.emitFile({ type: 'asset', fileName, source: readFileSync(fileName) })
    }
  },
})

// Zod mentions `@__PURE__` in two ordinary comments, and Rollup says it dropped them. Any other warning still shows.
const onwarn: Rollup.WarningHandlerWithDefault = (warning, warn) => {
  if (warning.code === 'INVALID_ANNOTATION' && warning.id?.includes('/node_modules/zod/')) return
  warn(warning)
}

export default defineConfig({
  base: './',
  // The page only ever runs in Electron's own Chromium.
  build: { target: 'esnext', rollupOptions: { onwarn } },
  plugins: [
    react(),
    electron({
      main: {
        entry: { main: 'electron/main.ts', 'plugin-host': 'plugin-host/entry.ts', ...entries },
        // Runs in Electron's own Node, and the plugin host uses top-level await.
        vite: { build: { target: 'node22', rollupOptions: { onwarn } }, plugins: [copyPluginFiles()] },
        // The plugin turns Chromium's sandbox off by default. Keep it on, except on Linux,
        // where many distributions don't let an unpackaged app use it.
        onstart: ({ startup }) => startup(process.platform === 'linux' ? ['.', '--no-sandbox'] : ['.']),
      },
      preload: { input: 'electron/preload.ts', vite: { build: { rollupOptions: { onwarn } } } },
    }),
  ],
})

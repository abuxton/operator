import { existsSync, readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import electron from 'vite-plugin-electron/simple'

// Every folder in plugins/ with a manifest is a package. There is no list to maintain.
const packages = readdirSync('plugins').filter((id) => existsSync(`plugins/${id}/operator.plugin.json`))
const entries = Object.fromEntries(packages
  .filter((id) => existsSync(`plugins/${id}/index.ts`))
  .map((id) => [`plugins/${id}/index`, `plugins/${id}/index.ts`]))

const copyManifests = (): Plugin => ({
  name: 'copy-plugin-manifests',
  generateBundle() {
    for (const id of packages) {
      const fileName = `plugins/${id}/operator.plugin.json`
      this.emitFile({ type: 'asset', fileName, source: readFileSync(fileName) })
    }
  },
})

export default defineConfig({
  base: './',
  // The page only ever runs in Electron's own Chromium.
  build: { target: 'esnext' },
  plugins: [
    react(),
    electron({
      main: {
        entry: { main: 'electron/main.ts', 'plugin-host': 'plugin-host/entry.ts', ...entries },
        // Runs in Electron's own Node, and the plugin host uses top-level await.
        vite: { build: { target: 'node22' }, plugins: [copyManifests()] },
        // The plugin turns Chromium's sandbox off by default. Keep it on, except on Linux,
        // where many distributions don't let an unpackaged app use it.
        onstart: ({ startup }) => startup(process.platform === 'linux' ? ['.', '--no-sandbox'] : ['.']),
      },
      preload: { input: 'electron/preload.ts' },
    }),
  ],
})

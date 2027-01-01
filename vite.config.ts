import { existsSync, readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type Rollup } from 'vite'
import electron from 'vite-plugin-electron/simple'
import { packagedBuildOf } from './electron/build-info'
import { missingFrom, NOTICES } from './scripts/third-party.mjs'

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

/** Nothing ships without its licence. The list comes from package.json, and this looks at what was really bundled. */
const checkLicences = (): Plugin => ({
  name: 'check-licences',
  apply: 'build',
  generateBundle() {
    const missing = missingFrom(readFileSync(NOTICES, 'utf8').replaceAll('\r\n', '\n'), [...this.getModuleIds()])
    if (missing.length) this.error(`${NOTICES} has no licence for ${missing.join(', ')}. Run npm run docs:licences. If that doesn't add it, it belongs in "dependencies".`)
  },
})

// Lets test builds of one version be told apart. CI sets OPERATOR_COMMIT for a pull request.
const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
const packagedBuild = await packagedBuildOf('.', version, process.env.OPERATOR_COMMIT)

// Zod mentions `@__PURE__` in two ordinary comments, and Rollup says it dropped them. Any other warning still shows.
const onwarn: Rollup.WarningHandlerWithDefault = (warning, warn) => {
  if (warning.code === 'INVALID_ANNOTATION' && warning.id?.includes('/node_modules/zod/')) return
  warn(warning)
}

export default defineConfig({
  base: './',
  // The page only ever runs in Electron's own Chromium.
  build: { target: 'esnext', modulePreload: { polyfill: false }, rollupOptions: { onwarn } },
  plugins: [
    react(),
    checkLicences(),
    electron({
      main: {
        entry: { main: 'electron/main.ts', 'plugin-host': 'plugin-host/entry.ts', ...entries },
        // Runs in Electron's own Node, and the plugin host uses top-level await.
        vite: { define: { PACKAGED_BUILD: JSON.stringify(packagedBuild ?? '') }, build: { target: 'node22', rollupOptions: { onwarn } }, plugins: [copyPluginFiles(), checkLicences()] },
        // The plugin turns Chromium's sandbox off by default. Keep it on, except on Linux,
        // where many distributions don't let an unpackaged app use it.
        onstart: ({ startup }) => startup(process.platform === 'linux' ? ['.', '--no-sandbox'] : ['.']),
      },
      preload: { input: 'electron/preload.ts', vite: { build: { rollupOptions: { onwarn } }, plugins: [checkLicences()] } },
    }),
  ],
})

import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

// Imports go one way (design spec, section 4.1): everything may import core,
// core imports nothing else, and nobody imports a plugin.
const layer = (dir, forbidden, packages = []) => ({
  files: [`${dir}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': ['error', {
      paths: packages.map((name) => ({ name, message: `${dir}/ must not depend on ${name}.` })),
      patterns: [{
        // Only from the top folder: electron/ has a plugins folder of its own.
        regex: `^(\\.\\./)+(${forbidden.join('|')})/`,
        message: `${dir}/ must not import from ${forbidden.join('/, ')}/. Shared code belongs in core/.`,
      }],
    }],
  },
})

export default tseslint.config(
  { ignores: ['dist', 'dist-electron', 'release', 'node_modules', 'tmp', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    ...reactHooks.configs.flat.recommended,
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-refresh': reactRefresh },
    rules: {
      // Off in gridwatch too: these React Compiler rules are stricter than React 18 needs.
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/refs': 'off',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['electron/**/*.ts', 'plugin-host/**/*.ts', 'plugins/**/*.ts', 'examples/**/*.ts', 'e2e/**/*.ts', 'scripts/**/*.mjs', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  layer('core', ['src', 'electron', 'plugin-host', 'plugins'], ['electron', 'react', 'react-dom']),
  layer('src', ['electron', 'plugin-host', 'plugins'], ['electron']),
  layer('electron', ['src', 'plugin-host', 'plugins']),
  layer('plugin-host', ['src', 'electron', 'plugins']),
  // The template is copied into plugins/, so the same holds for it.
  layer('examples', ['src', 'electron', 'plugin-host', 'plugins'], ['electron']),
  layer('plugins', ['src', 'electron', 'plugin-host', 'plugins'], ['electron']),
)

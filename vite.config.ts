import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import electron from 'vite-plugin-electron/simple'

export default defineConfig({
  base: './',
  // The page only ever runs in Electron's own Chromium.
  build: { target: 'esnext' },
  plugins: [
    react(),
    electron({
      main: {
        entry: 'electron/main.ts',
        // The plugin turns Chromium's sandbox off by default. Keep it on, except on Linux,
        // where many distributions don't let an unpackaged app use it.
        onstart: ({ startup }) => startup(process.platform === 'linux' ? ['.', '--no-sandbox'] : ['.']),
      },
      preload: { input: 'electron/preload.ts' },
    }),
  ],
})

import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/700.css'
import '@fontsource/dotgothic16/400.css'
import './theme/tokens.css'
import './theme/base.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { DRAWABLE } from './rain/glyphs'
import { restWhileAway } from './rain/rest'
import { App } from './shell/App'
import { loadRainFonts } from './theme/look'
import { Wall } from './wall/Wall'

const root = createRoot(document.getElementById('root')!)

if (import.meta.env.DEV && new URLSearchParams(location.search).has('rain-lab')) {
  // Development only, in any browser: `npm run dev`, then http://localhost:5173/?rain-lab
  const [{ RainLab }] = await Promise.all([import('./lab/RainLab'), loadRainFonts(DRAWABLE.join(''))])
  root.render(<StrictMode><RainLab /></StrictMode>)
} else {
  const { settings, app } = window.operator
  const wall = new URLSearchParams(location.search).get('wall')
  // Loaded first, so the window never flashes with the wrong colours or density.
  const [initialSettings, platform, version] = await Promise.all([
    settings.get(), app.platform(), app.version(), loadRainFonts(DRAWABLE.join('')), restWhileAway(),
  ])
  root.render(
    <StrictMode>
      {wall ? <Wall id={wall} initialSettings={initialSettings} version={version} />
        : <App initialSettings={initialSettings} platform={platform} version={version} />}
    </StrictMode>,
  )
}

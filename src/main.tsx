import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/700.css'
import '@fontsource/dotgothic16/400.css'
import './theme/tokens.css'
import './theme/base.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './shell/App'

// Loaded first, so the window never flashes with the wrong density.
const [settings, platform] = await Promise.all([window.operator.settings.get(), window.operator.app.platform()])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App initialSettings={settings} platform={platform} />
  </StrictMode>,
)

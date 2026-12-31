import { useEffect, useState } from 'react'
import type { PluginList } from '../../core/plugins'

/** The plugins as they are now, or null until they are known. */
export function usePlugins(): PluginList | null {
  const [plugins, setPlugins] = useState<PluginList | null>(null)
  useEffect(() => {
    let latest = 0
    let open = true
    const load = () => {
      const mine = ++latest
      // Answers can arrive out of order. Only the newest counts.
      void window.operator.plugins.list().then((list) => { if (open && mine === latest) setPlugins(list) }, console.error)
    }
    load()
    const stop = window.operator.on('plugins.changed', load)
    return () => { open = false; stop() }
  }, [])
  return plugins
}

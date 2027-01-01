import { useEffect } from 'react'

/** Escape hides the label that appeared on what is pointed at or focused, until the person goes on to something else. */
export function useTips(): void {
  useEffect(() => {
    const root = document.documentElement
    const hide = (event: KeyboardEvent) => { if (event.key === 'Escape') root.dataset.tips = 'off' }
    const show = () => { delete root.dataset.tips }
    window.addEventListener('keydown', hide, true)
    document.addEventListener('pointerover', show)
    document.addEventListener('focusin', show)
    return () => {
      window.removeEventListener('keydown', hide, true)
      document.removeEventListener('pointerover', show)
      document.removeEventListener('focusin', show)
    }
  }, [])
}

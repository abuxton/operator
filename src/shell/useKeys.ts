import { useContext, useEffect, useRef } from 'react'
import { pressOf, type KeyId, type Pressed } from '../../core/keys'
import { SettingsContext } from './settings-context'

export const MAC = navigator.platform.startsWith('Mac')

const NOT_TEXT = ['button', 'checkbox', 'radio', 'range', 'color', 'file', 'submit', 'reset']

/** Whether keys go into something, such as a search box. In a list of choices, letters pick one. */
export const isTyping = (target: EventTarget | null): boolean =>
  (target instanceof HTMLInputElement && !NOT_TEXT.includes(target.type))
  || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
  || (target instanceof HTMLElement && target.isContentEditable)

/** Whether the arrows change what is focused, such as a slider. */
const takesArrows = (target: EventTarget | null): boolean => target instanceof HTMLInputElement && ['range', 'radio'].includes(target.type)

export type KeyHandlers = Partial<Record<KeyId, (pressed: Pressed, event: KeyboardEvent) => void>>

/**
 * Answers keys from the list in `core/keys.ts` wherever the focus is, except while the person types or has to
 * confirm something. `first` comes before every other listener, and the press ends there.
 */
export function useKeys(handlers: KeyHandlers, { singleKeys, first = false }: { singleKeys?: boolean; first?: boolean } = {}): void {
  const settings = useContext(SettingsContext)?.settings
  const now = useRef({ handlers, singleKeys: true })
  now.current = { handlers, singleKeys: singleKeys ?? settings?.singleKeys ?? true }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const pressed = pressOf(event, { mac: MAC, singleKeys: now.current.singleKeys })
      const handle = pressed && now.current.handlers[pressed.id]
      if (!handle) return
      if (pressed.id !== 'screensAlways' && isTyping(event.target)) return
      if (pressed.by && takesArrows(event.target)) return
      // Only the arrows do something again while they are held.
      if ((event.repeat && !pressed.by) || document.querySelector('dialog:modal')) return
      handle(pressed, event)
      if (first) event.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKeyDown, first)
    return () => window.removeEventListener('keydown', onKeyDown, first)
  }, [first])
}

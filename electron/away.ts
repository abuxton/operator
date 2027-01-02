type Source<Event extends string> = { on(event: Event, listener: () => void): unknown }

/**
 * Whether the screen is locked, so that nobody can see the windows. To a page it is still visible then,
 * and on a Mac it would go on drawing behind the lock with the screens off.
 */
export function watchAway({ computer, windows, isLocked, onChange }: {
  computer: Source<'lock-screen'> & Source<'unlock-screen'>
  windows: Source<'browser-window-focus'>
  /** Asks the computer how it is now. */
  isLocked(): Promise<boolean>
  onChange(): void
}): () => boolean {
  let away = false
  let heard = 0
  const set = (next: boolean) => {
    heard++
    if (away === next) return
    away = next
    onChange()
  }
  const ask = async () => {
    const before = heard
    const locked = await isLocked().catch((error: unknown) => {
      console.warn('Could not ask whether the screen is locked:', error instanceof Error ? error.message : error)
      return false
    })
    // Something heard in the meantime is newer.
    if (heard === before) set(locked)
  }
  computer.on('lock-screen', () => set(true))
  computer.on('unlock-screen', () => set(false))
  // In case the unlocking was missed. A window can get the focus behind the lock too, so that alone says nothing.
  windows.on('browser-window-focus', () => { if (away) void ask() })
  // The computer only says what changes, and Operator can be started behind the lock, as by an update.
  void ask()
  return () => away
}

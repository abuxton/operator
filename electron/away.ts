type Source<Event extends string> = { on(event: Event, listener: () => void): unknown }

/**
 * Whether the screen is locked, so that nobody can see the windows. To a page it is still visible then,
 * and on a Mac it would go on drawing behind the lock with the screens off.
 */
export function watchAway({ computer, windows, onChange }: {
  computer: Source<'lock-screen'> & Source<'unlock-screen'>
  windows: Source<'browser-window-focus'>
  onChange(): void
}): () => boolean {
  let away = false
  const set = (next: boolean) => () => {
    if (away === next) return
    away = next
    onChange()
  }
  computer.on('lock-screen', set(true))
  computer.on('unlock-screen', set(false))
  // In case the unlocking was missed: a window can't be used behind the lock.
  windows.on('browser-window-focus', set(false))
  return () => away
}

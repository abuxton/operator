import type { Layout } from '../../core/rain-layout'
import { hash, noise } from './engine'

/** Gives each session's columns an order of their own, so that no kind of mark lines up across the screen. It follows from the session, so it never changes. */
export function mixColumns(layout: Layout): Layout {
  return {
    ...layout,
    groups: layout.groups.map((group) => {
      const place = (id: string) => noise(hash(group.key), hash(id))
      return { ...group, streamIds: [...group.streamIds].sort((a, b) => place(a) - place(b)) }
    }),
  }
}

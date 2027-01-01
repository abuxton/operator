import { describe, expect, it } from 'vitest'
import type { Layout, Placed } from '../../core/rain-layout'
import { mixColumns } from './order'

const IDS = ['main', 'where', 'state', 'doing', 'context']
const placed = (key: string, streamIds = IDS): Placed =>
  ({ key, x: 0, y: 0, width: 100, height: 100, cell: 10, frame: false, form: 'streams', streamIds, opacity: 1 })
const mixed = (...groups: Placed[]): string[][] => mixColumns({ groups, hiddenSessions: 2 } satisfies Layout).groups.map(({ streamIds }) => streamIds)
const many = Array.from({ length: 500 }, (_, i) => placed(`demo:${i}`))

describe('mixColumns', () => {
  it('keeps every column, and everything else about the layout', () => {
    const layout: Layout = { groups: [placed('a')], hiddenSessions: 2 }
    const [group] = mixColumns(layout).groups
    expect([...group.streamIds].sort()).toEqual([...IDS].sort())
    expect({ ...mixColumns(layout), groups: [{ ...group, streamIds: IDS }] }).toEqual(layout)
  })

  it('puts each kind of column in each position about equally often', () => {
    const orders = mixed(...many)
    for (const id of IDS) {
      for (let at = 0; at < IDS.length; at++) {
        const share = orders.filter((order) => order[at] === id).length / orders.length
        expect(share, `${id} at ${at}`).toBeGreaterThan(0.12)
        expect(share, `${id} at ${at}`).toBeLessThan(0.28)
      }
    }
  })

  it("keeps a session's order, whoever is beside it and whichever columns have given way", () => {
    for (const { key } of many.slice(0, 50)) {
      const [whole] = mixed(placed(key))
      expect(mixed(placed('other'), placed(key))[1]).toEqual(whole)
      expect(mixed(placed(key, ['main', 'state', 'doing']))[0]).toEqual(whole.filter((id) => id !== 'where' && id !== 'context'))
    }
  })
})

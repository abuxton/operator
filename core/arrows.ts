// Where an arrow key goes on a screen: to the nearest control that way, row by row.

export interface Box { left: number; top: number; right: number; bottom: number }
/** A control on the screen. `pane` is the part of the screen it is in, such as a list or the detail beside it. */
export interface Spot { box: Box; pane: unknown }
export type Way = 'up' | 'down' | 'left' | 'right'

/** How far two controls may overlap and still count as one after the other. */
const SLACK = 4

/** How far apart two stretches are. Below 0 is how much they share. */
const gap = (from: [number, number], to: [number, number]) => Math.max(to[0] - from[1], from[0] - to[1])
const across = ({ left, right }: Box): [number, number] => [left, right]
const along = ({ top, bottom }: Box): [number, number] => [top, bottom]
const middle = ([start, end]: [number, number]) => (start + end) / 2

/** The position in `spots` to go to, or -1 when there is nothing that way. */
export function nextSpot(from: Spot, spots: Spot[], way: Way): number {
  const vertical = way === 'up' || way === 'down'
  const back = way === 'up' || way === 'left'
  const [main, cross] = vertical ? [along, across] : [across, along]
  const distance = ({ box }: Spot) => (back ? main(from.box)[0] - main(box)[1] : main(box)[0] - main(from.box)[1])
  const ahead = spots.map((spot, index) => ({ spot, index, distance: distance(spot) })).filter((each) => each.distance >= -SLACK)
  const facing = ({ spot }: { spot: Spot }) => gap(cross(from.box), cross(spot.box)) < 0
  const near = (list: typeof ahead) => Math.min(...list.map((each) => each.distance))
  const aside = ({ spot }: { spot: Spot }) => Math.abs(middle(cross(spot.box)) - middle(cross(from.box)))

  if (!vertical) {
    // In the same row first. In another part of the screen, what stands nearest to it will do.
    const own = ahead.filter((each) => each.spot.pane === from.pane && facing(each))
    const others = ahead.filter(({ spot }) => spot.pane !== from.pane)
    const list = own.length ? own : others.filter(facing).length ? others.filter(facing) : others
    const reach = near(list)
    return list.filter((each) => each.distance <= reach + SLACK).sort((a, b) => aside(a) - aside(b))[0]?.index ?? -1
  }

  // What is beside this part of the screen isn't under it. A row is never passed over, even if it starts elsewhere.
  const own = ahead.filter((each) => each.spot.pane === from.pane || facing(each))
  const list = own.length ? own : ahead
  if (!list.length) return -1
  const first = list.reduce((a, b) => (b.distance < a.distance ? b : a)).spot.box
  const row = list.filter(({ spot }) => gap(along(first), along(spot.box)) < -Math.min(SLACK, (spot.box.bottom - spot.box.top) / 2))
  const beside = (each: { spot: Spot }) => Math.max(0, gap(across(from.box), across(each.spot.box)))
  return row.sort((a, b) => beside(a) - beside(b) || a.spot.box.left - b.spot.box.left)[0].index
}

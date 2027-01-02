/**
 * The part of each tile in a picture that isn't empty: left, top, width and height within its tile, in pixels, one tile
 * after the other. Copying only that looks the same and costs much less. It includes an empty pixel on each side,
 * because a copy of another size blends each pixel with its neighbours.
 */
export function inkOf(
  { data, width }: Pick<ImageData, 'data' | 'width'>, tile: { width: number; height: number }, count: number, perLine: number,
): Int16Array {
  const ink = new Int16Array(count * 4)
  for (let index = 0; index < count; index++) {
    const [fromX, fromY] = [(index % perLine) * tile.width, Math.floor(index / perLine) * tile.height]
    let [left, top, right, bottom] = [tile.width, tile.height, -1, -1]
    for (let y = 0; y < tile.height; y++) {
      for (let x = 0; x < tile.width; x++) {
        if (!data[((fromY + y) * width + fromX + x) * 4 + 3]) continue
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        bottom = y
      }
    }
    if (right < 0) continue
    left = Math.max(0, left - 1)
    top = Math.max(0, top - 1)
    ink.set([left, top, Math.min(tile.width, right + 2) - left, Math.min(tile.height, bottom + 2) - top], index * 4)
  }
  return ink
}

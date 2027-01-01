// Small solid models, drawn as characters by marching a ray through each one. Each model is a
// signed distance: how far a point is from its surface, negative inside.

const { abs, max, min, hypot, sin, cos } = Math

const box = (x: number, y: number, z: number, width: number, height: number, depth: number, round = 0.04) => {
  const [dx, dy, dz] = [abs(x) - width + round, abs(y) - height + round, abs(z) - depth + round]
  return hypot(max(dx, 0), max(dy, 0), max(dz, 0)) + min(max(dx, dy, dz), 0) - round
}
/** `across` is the distance from the axis, `along` the position on it. */
const cylinder = (across: number, along: number, radius: number, half: number) => {
  const [dr, dh] = [across - radius, abs(along) - half]
  return min(max(dr, dh), 0) + hypot(max(dr, 0), max(dh, 0)) - 0.03
}

type Solid = (x: number, y: number, z: number, time: number) => number

export const SOLIDS = {
  /** A switchboard jack with nothing plugged in, under its lamp. */
  jack: (x, y, z) => {
    const across = hypot(x, y + 0.15)
    const plate = min(box(x, y, z - 0.2, 0.72, 0.9, 0.1), cylinder(across, z, 0.46, 0.16))
    return min(max(plate, -cylinder(across, z, 0.2, 0.6)), hypot(x, y - 0.6, z - 0.1) - 0.13)
  },
  /** A large breaker switch, off: its lever hangs out of the bottom of the slot. */
  breaker: (x, y, z) => {
    const plate = max(box(x, y, z - 0.3, 0.7, 0.95, 0.1), -box(x, y, z, 0.2, 0.7, 1))
    const t = max(0, min(1, (-y * 0.55 - (z - 0.3) * 0.75) / 0.865))
    const lever = hypot(x, y + 0.55 * t, z - 0.3 + 0.75 * t) - 0.1
    return min(plate, lever, hypot(max(abs(x) - 0.3, 0), y + 0.55, z + 0.45) - 0.17)
  },
  /** A mast on a ball, listening. */
  mast: (x, y, z, time) => {
    const pole = cylinder(hypot(x, z), y + 0.05, 0.05, 0.6)
    const foot = cylinder(hypot(x, z), y + 0.78, 0.42 + 0.3 * min(0, y + 0.7), 0.1)
    const swell = 0.42 + 0.06 * sin(time * 2)
    const ring = hypot(hypot(x, y - 0.55) - swell, z) - 0.05
    return min(pole, foot, hypot(x, y - 0.55, z) - 0.17, ring)
  },
  /** An old monitor. */
  screen: (x, y, z) => {
    const tube = max(box(x, y - 0.1, z, 0.85, 0.65, 0.45, 0.12), -box(x, y - 0.1, z + 0.5, 0.68, 0.48, 0.16, 0.08))
    return min(tube, box(x, y + 0.68, z, 0.4, 0.12, 0.3))
  },
  /** A cartridge to slide into a machine, with its label and its row of contacts. */
  cartridge: (x, y, z) => {
    const body = max(box(x, y, z, 0.72, 0.85, 0.16, 0.06), -box(x, y - 0.2, z + 0.2, 0.52, 0.42, 0.1, 0.02))
    const slot = box(abs(abs(x) - 0.24) - 0.12, y + 0.82, z + 0.14, 0.05, 0.2, 0.12, 0.01)
    return max(body, -slot)
  },
  coin: (x, y, z) => {
    const across = hypot(x, y)
    const rim = max(cylinder(across, z, 0.85, 0.16), 0.7 - across)
    return max(min(cylinder(across, z, 0.85, 0.1), rim), -box(x, y, z, 0.24, 0.24, 1))
  },
  /** A sphere that ripples. */
  pulse: (x, y, z, time) => (hypot(x, y, z) - 0.72 - 0.13 * sin(7 * x + time * 2) * sin(7 * y) * sin(7 * z)) * 0.6,
  plug: (x, y, z) => min(
    cylinder(hypot(x, z), y + 0.1, 0.5, 0.34),
    cylinder(hypot(x, z), y + 0.62, 0.22, 0.22),
    box(abs(x) - 0.22, y - 0.6, z, 0.07, 0.34, 0.14, 0.02),
  ),
  dial: (x, y, z) => max(
    cylinder(hypot(x, y) + 0.035 * cos(18 * Math.atan2(y, x)), z, 0.8, 0.24),
    -box(x, y - 0.5, z + 0.28, 0.06, 0.26, 0.16, 0.01),
  ),
} satisfies Record<string, Solid>
export type SolidName = keyof typeof SOLIDS

const SHADES = '.,:-=+*oxX#%@'

/** One view of a solid. It turns slowly as `time`, in seconds, passes. */
export function renderSolid(name: SolidName, columns: number, rows: number, time: number): string {
  const solid: Solid = SOLIDS[name]
  const [turn, tilt] = [sin(time * 0.7) * 0.75 + 0.25, 0.3 + 0.15 * sin(time * 0.5)]
  const [cosTurn, sinTurn, cosTilt, sinTilt] = [cos(turn), sin(turn), cos(tilt), sin(tilt)]
  const distance = (x: number, y: number, z: number) => {
    const [y2, z2] = [y * cosTilt - z * sinTilt, y * sinTilt + z * cosTilt]
    return solid(x * cosTurn + z2 * sinTurn, y2, -x * sinTurn + z2 * cosTurn, time)
  }
  // A character is about 0.6 as wide as it is tall.
  const scale = 2.05 / min(columns * 0.6, rows * 1.02)

  const shade = (column: number, row: number): string => {
    const x = (column - columns / 2 + 0.5) * 0.6 * scale
    const y = -(row - rows / 2 + 0.5) * 1.02 * scale
    let z = -1.6
    let gap = 1
    for (let step = 0; step < 28 && z < 1.6; step++) {
      gap = distance(x, y, z)
      if (gap <= 0.012) break
      z += gap * 0.9
    }
    if (gap > 0.03 || z >= 1.6) return ' '
    // Lit from the upper left, by how the surface faces the light.
    const nudge = 0.02
    const nx = distance(x + nudge, y, z) - gap
    const ny = distance(x, y + nudge, z) - gap
    const nz = distance(x, y, z + nudge) - gap
    const light = (-0.45 * nx + 0.6 * ny - 0.66 * nz) / (hypot(nx, ny, nz) || 1)
    return SHADES[max(0, min(12, Math.floor((light * 0.85 + 0.2) * 12)))]
  }

  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) => shade(column, row)).join('')).join('\n')
}

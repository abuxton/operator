import { expect, it } from 'vitest'
import { COLUMNS, ROWS, SETTLED_MS, renderSwitchboard, type Board } from './cord-board'

const AGENTS = ['Sample one', 'Sample two', 'Sample three']
const lines = (layer: string) => layer.split('\n')
const all = (board: Board) => [board.panel, board.cords, board.lamps]
const lamps = (board: Board) => board.lamps.split('(@)').length - 1

it('keeps its size at every moment, with one character in each place', () => {
  for (let time = 0; time <= SETTLED_MS; time += 60) {
    const layers = all(renderSwitchboard(time, AGENTS)).map(lines)
    for (const layer of layers) {
      expect(layer).toHaveLength(ROWS)
      for (const line of layer) expect(line).toHaveLength(COLUMNS)
    }
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLUMNS; x++) {
      expect(layers.filter((layer) => layer[y][x] !== ' ').length).toBeLessThanOrEqual(1)
    }
  }
})

it('uses plain ASCII', () => {
  for (const layer of all(renderSwitchboard(SETTLED_MS, AGENTS))) expect(layer).toMatch(/^[\n -~]*$/)
})

it('starts dark, and lights one lamp for each agent and each plug', () => {
  expect(lamps(renderSwitchboard(0, AGENTS))).toBe(0)
  const plugs = lamps(renderSwitchboard(SETTLED_MS, []))
  expect(plugs).toBeGreaterThan(4)
  expect(lamps(renderSwitchboard(SETTLED_MS, AGENTS))).toBe(plugs + AGENTS.length)
})

it('stays still once every plug is in', () => {
  expect(renderSwitchboard(SETTLED_MS + 500, AGENTS)).toEqual(renderSwitchboard(SETTLED_MS, AGENTS))
})

it('counts the agents it has no room for, and shortens long names', () => {
  const { cords } = renderSwitchboard(SETTLED_MS, ['An agent with a very long name', 'b', 'c', 'd', 'e', 'f', 'g'])
  expect(cords).toContain('An agent with..')
  expect(cords).toContain('+3 more')
})

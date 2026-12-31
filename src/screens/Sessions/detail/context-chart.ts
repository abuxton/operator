const LEVELS = '▁▂▃▄▅▆▇█'

/**
 * How full the context was over a session, as a line of blocks from empty to full, with a line below it
 * that marks where the conversation was compacted. At most `width` characters each.
 */
export function contextChart(
  history: { timestamp: string; tokens: number }[],
  compactions: { timestamp: string }[],
  window: number,
  width: number,
): { line: string; marks: string } {
  const columns = Math.min(width, history.length)
  const columnOf = (index: number) => Math.floor((index * columns) / history.length)
  const peaks = new Array<number>(columns).fill(0)
  history.forEach(({ tokens }, index) => { peaks[columnOf(index)] = Math.max(peaks[columnOf(index)], tokens) })
  const marks = new Array<string>(columns).fill(' ')
  for (const { timestamp } of compactions) {
    const next = history.findIndex((point) => point.timestamp >= timestamp)
    if (timestamp && columns) marks[next < 0 ? columns - 1 : columnOf(next)] = '▲'
  }
  return { line: peaks.map((tokens) => LEVELS[Math.round(Math.min(1, tokens / window) * 7)]).join(''), marks: marks.join('') }
}

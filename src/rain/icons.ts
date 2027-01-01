import type { Mark } from '../../core/marks'

/** The white rabbit: one character, an upside-down R whose legs are the ears. It means that a session waits for the person. */
export const RABBIT = 'R'

/** Operator's own drawings of the marks, as SVG paths in a box of 24 by 24, drawn as lines. */
export const ICONS: Record<Exclude<Mark, 'waiting'>, string> = {
  terminal: 'M3 5H21V19H3ZM7 9L10 12L7 15M12 15H16',
  desktop: 'M3 4H21V16H3ZM12 16V20M7 20H17',
  editor: 'M8 6L3 12L8 18M16 6L21 12L16 18M13.5 5L10.5 19',
  cloud: 'M7 18H17A4 4 0 0 0 17.5 10A6 6 0 0 0 6.5 9.5A4.3 4.3 0 0 0 7 18Z',
  server: 'M4 4H20V11H4ZM4 13H20V20H4ZM8 7.5H8.1M8 16.5H8.1',
  working: 'M7 4L19 12L7 20Z',
  idle: 'M4 13L10 19L20 6',
  ended: 'M6 6H18V18H6Z',
  reading: 'M2 12Q12 2 22 12Q12 22 2 12ZM12 9A3 3 0 1 1 11.9 9',
  editing: 'M4 20L5 15L16 4L20 8L9 19ZM13 7L17 11',
  running: 'M14 2L5 13H11L9 22L19 10H13Z',
  thinking: 'M9 17C9 14 6 13 6 9A6 6 0 0 1 18 9C18 13 15 14 15 17ZM9 21H15',
  helpers: 'M12 3V9M12 9L5 15V21M12 9L19 15V21M12 9V21',
  tool: 'M12 3L20 7.5V16.5L12 21L4 16.5V7.5ZM12 9A3 3 0 1 1 11.9 9',
  // A cup. Its lines lie so close that they fill it.
  roomy: 'M5 4L7 20H17L19 4',
  half: 'M5 4L7 20H17L19 4M6.8 18H17.2M6.5 16H17.5M6.2 14H17.8M6.0 12H18.0',
  full: 'M5 4L7 20H17L19 4M6.8 18H17.2M6.5 16H17.5M6.2 14H17.8M6.0 12H18.0M5.8 10H18.2M5.5 8H18.5',
  nothing: 'M7 12H17',
  unknown: 'M8 8A4 4 0 1 1 13 12Q12 13 12 15M12 19V19.5',
}

import { createRequire } from 'node:module'

/** Electron downloads itself the first time it is asked for. Do that once, before the workers race to. */
export default function setup() {
  createRequire(import.meta.url)('electron')
}

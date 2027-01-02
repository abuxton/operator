import fs from 'node:fs'
import path from 'node:path'
import { readText } from '../../../core/session-files'
import type { SavedTokens } from './tokens'

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined)

/** A snapshot gridwatch left beside a session. It doesn't say how gridwatch knew the window. */
export function parseGridwatch(source: string): SavedTokens | undefined {
  try {
    const stats = JSON.parse(source)?.tokenStats
    const peak = count(stats?.peakTokens)
    return peak ? { peak, initial: count(stats.initialTokens), window: count(stats.contextWindow), estimated: count(stats.contextWindow) !== undefined } : undefined
  } catch {
    return undefined
  }
}

/** Figures from logs that Copilot will delete, kept in Operator's own folder. */
export function createSaved(dataDir: string) {
  const file = path.join(dataDir, 'tokens.json')
  let loaded: Promise<Map<string, SavedTokens>> | undefined
  let changed = false

  const load = async () => {
    try {
      const raw = JSON.parse(await readText(file) ?? '{}')
      return new Map(Object.entries(raw).filter((entry): entry is [string, SavedTokens] => count((entry[1] as SavedTokens)?.peak) !== undefined))
    } catch {
      return new Map<string, SavedTokens>()
    }
  }

  return {
    all: () => (loaded ??= load()),
    async keep(id: string, { peak, initial, window, estimated }: SavedTokens) {
      const all = await this.all()
      const next = { peak, initial, window, estimated }
      if (JSON.stringify(all.get(id)) === JSON.stringify(next)) return
      all.set(id, next)
      changed = true
    },
    /** Writes what changed, whole or not at all. */
    async save() {
      if (!changed) return
      const temporary = `${file}.${process.pid}.tmp`
      await fs.promises.mkdir(dataDir, { recursive: true })
      await fs.promises.writeFile(temporary, JSON.stringify(Object.fromEntries(await this.all())))
      await fs.promises.rename(temporary, file)
      changed = false
    },
  }
}

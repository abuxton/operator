import fs from 'node:fs'
import path from 'node:path'
import type { z } from 'zod'
import type { PluginContext } from './contract'

/** One small file of a plugin's own, in its data folder. A damaged one counts as empty. */
export function createSavedJson<T>({ file, schema, empty, log }: { file: string; schema: z.ZodType<T>; empty: T; log: PluginContext['log'] }) {
  let saved = ''
  let failed = false
  return {
    async load(): Promise<T> {
      try {
        saved = await fs.promises.readFile(file, 'utf8')
        return schema.parse(JSON.parse(saved))
      } catch {
        return empty
      }
    },
    /** Writes what changed, whole or not at all. A failure is logged once, and doesn't stop the plugin. */
    async save(value: T): Promise<void> {
      const text = JSON.stringify(value)
      if (text === saved) return
      try {
        await fs.promises.mkdir(path.dirname(file), { recursive: true })
        await fs.promises.writeFile(`${file}.tmp`, text)
        await fs.promises.rename(`${file}.tmp`, file)
        saved = text
        failed = false
      } catch (error) {
        if (!failed) log('warn', `Could not save ${path.basename(file)}: ${(error as Error).message}`)
        failed = true
      }
    },
  }
}

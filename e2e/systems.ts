import { readFileSync } from 'node:fs'
import path from 'node:path'

/** Whether a plugin's manifest offers this platform on the system the tests run on. Elsewhere the app says "Works on … only", and never starts it. */
export function offeredHere(platformId: string): boolean {
  const file = path.join(import.meta.dirname, '..', 'plugins', platformId.split('/')[0], 'operator.plugin.json')
  const { contributes } = JSON.parse(readFileSync(file, 'utf8')) as { contributes: { id: string; os?: string[] }[] }
  const platform = contributes.find(({ id }) => id === platformId)
  if (!platform) throw new Error(`${file} has no ${platformId}`)
  return platform.os?.includes(process.platform) ?? true
}

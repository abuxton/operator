import { stat } from 'node:fs/promises'
import path from 'node:path'
import type { PluginManifest } from '../../core/contract'
import { finished, type OtherAgent, type SupportEntry } from '../../core/support'

const inHome = (place: string, home: string) => (place.startsWith('~/') ? path.join(home, place.slice(2)) : place)
/** Asks only whether it is there. It is never opened, so one that can't be read counts too. */
const isThere = (place: string) => stat(place).then(() => true, () => false)

/** The agents without a plugin, those on this computer first. */
export async function otherAgents(entries: SupportEntry[], manifests: PluginManifest[], home: string): Promise<OtherAgent[]> {
  const done = finished(entries, manifests)
  const others = await Promise.all(entries.filter(({ id }) => !done.includes(id)).map(async (entry) => ({
    ...entry,
    found: (await Promise.all((entry.looksFor ?? []).map((place) => isThere(inHome(place, home))))).includes(true),
  })))
  return others.sort((a, b) => Number(b.found) - Number(a.found))
}

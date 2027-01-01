import { cp, lstat, mkdir, readlink, rename, rm, rmdir, symlink } from 'node:fs/promises'
import path from 'node:path'

const isThere = (target: string) => lstat(target).then(() => true, (error: NodeJS.ErrnoException) => {
  if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false
  throw error
})

/** One file, folder or link as it is, links as links. */
async function copy(from: string, to: string): Promise<void> {
  const stat = await lstat(from)
  if (stat.isSymbolicLink()) await symlink(await readlink(from), to)
  else await cp(from, to, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true, errorOnExist: true, force: false })
}

export interface Backup {
  /** Puts one of them, or all, back exactly as they were. What is new goes. */
  restore(target?: string): Promise<void>
  /** Forgets the copies. */
  drop(): Promise<void>
}

/** Copies files and folders into `folder`, before something changes them. One that isn't there is remembered as that. */
export async function backUp(targets: string[], folder: string): Promise<Backup> {
  await mkdir(folder, { recursive: true })
  const kept = new Map<string, { copy?: string; missing: string[] }>()
  for (const [n, target] of [...new Set(targets)].entries()) {
    const saved = path.join(folder, String(n))
    const was = await isThere(target)
    if (was) await copy(target, saved)
    // The folders around it that are made for it have to go again too, the innermost first.
    const missing: string[] = []
    for (let around = path.dirname(target); !await isThere(around) && around !== path.dirname(around); around = path.dirname(around)) missing.push(around)
    kept.set(target, { ...(was && { copy: saved }), missing })
  }

  async function putBack(target: string): Promise<void> {
    const { copy: saved, missing } = kept.get(target)!
    if (saved) {
      // Ready beside it first, so that running out of space leaves what is there.
      const ready = `${target}.operator-${process.pid}`
      await rm(ready, { recursive: true, force: true })
      await mkdir(path.dirname(target), { recursive: true })
      await copy(saved, ready)
      await rm(target, { recursive: true, force: true })
      await rename(ready, target)
    } else {
      await rm(target, { recursive: true, force: true })
      // Something else may be in them by now. Then they stay.
      for (const around of missing) await rmdir(around).catch(() => undefined)
    }
  }

  return {
    async restore(target) {
      const failed: unknown[] = []
      for (const each of target ? [target] : kept.keys()) await putBack(each).catch((error) => failed.push(error))
      if (failed.length) throw new AggregateError(failed, `Not everything could be put back: ${failed.map((error) => (error as Error).message).join('; ')}. The copies are in ${folder}.`)
    },
    drop: () => rm(folder, { recursive: true, force: true }),
  }
}

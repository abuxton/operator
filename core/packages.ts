import type { InstalledPackage, PackageOffer, PackagePart, PackageRun } from './contract'
import type { ReviewedFile, SkillFact } from './skill-review'
import type { ReviewState, Skill } from './skills'
import type { FoundProgram } from './tools'

/** An agent that people install packages for, and its own word for them. */
export interface PackageAgent { agent: string; word: string }

/** What is worth reading in a package: what runs, then the same as in a skill. */
export type PackageFact = SkillFact | (Pick<SkillFact, 'file' | 'line' | 'detail' | 'more'> & { kind: `package-${PackageRun['kind']}` })

/** A source that was opened in a folder where no agent looks. Nothing of it is staged yet. */
export interface OpenedPackages { id: string; agent: string; source: string; offers: PackageOffer[] }

/** One package, staged to be read before it is installed. */
export interface StagedPackage {
  name: string
  version?: string
  description: string
  /** Empty when it is too large to compare. Then it isn't installed. */
  hash: string
  facts: PackageFact[]
  parts: PackagePart[]
  files: (ReviewedFile & { size: number })[]
  /** Other packages that would come with it. Then it isn't installed either. */
  brings: string[]
  downloads?: string
  live: boolean
  updatesItself: boolean
  reviewed: boolean
}

export interface Package extends Omit<InstalledPackage, 'hash'> {
  key: string
  agent: string
  /** The ids of the places it works in. */
  places: string[]
  review: ReviewState
}

/** `off` means that an update wasn't what was reviewed, so it was switched off. */
export interface PackageChange { state: 'done' | 'undone' | 'off'; why?: string }

/** Whether there is a newer version, and that version, staged to be read. */
export interface PackageUpdate { version?: string; staged?: StagedPackage }

/** What the person is about to do, to show the commands for it. */
export type PackagePlan =
  | { do: 'install'; id: string; name: string; placeId: string }
  | { do: 'update'; key: string }
  | { do: 'remove'; key: string; deleteData: boolean }

export type PackageProgram = FoundProgram & { program: string; least?: string }

/** A package is reviewed with every file in it, so that counts for the skills that it brought. A skill only says the package's name: if several have that name, all of them have to be reviewed. */
export const coverReviews = (skills: Skill[], packages: Package[]): Skill[] => skills.map((skill) => {
  if (skill.review === 'reviewed' || !skill.pluginName) return skill
  const from = packages.filter(({ agent, name, places }) => agent === skill.agent && name === skill.pluginName && places.some((id) => skill.places.includes(id)))
  return from.length && from.every(({ review }) => review === 'reviewed') ? { ...skill, review: 'reviewed', reviewedWith: skill.pluginName } : skill
})

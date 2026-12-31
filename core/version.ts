type Version = { numbers: number[]; pre: string[] }

const SEMVER = /^v?(\d{1,9})\.(\d{1,9})\.(\d{1,9})(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/

function parse(text: string): Version | null {
  const match = SEMVER.exec(text)
  return match && { numbers: match.slice(1, 4).map(Number), pre: match[4]?.split('.') ?? [] }
}

function comparePart(a: string | undefined, b: string | undefined): number {
  if (a === b) return 0
  if (a === undefined) return -1
  if (b === undefined) return 1
  const [aIsNumber, bIsNumber] = [/^\d+$/.test(a), /^\d+$/.test(b)]
  if (aIsNumber && bIsNumber) return Number(a) - Number(b)
  if (aIsNumber !== bIsNumber) return aIsNumber ? -1 : 1
  return a < b ? -1 : 1
}

/** Whether one version comes after another, by the rules of semver. False when either isn't a version. */
export function isNewer(candidate: string, current: string): boolean {
  const [a, b] = [parse(candidate), parse(current)]
  if (!a || !b) return false
  for (const [index, number] of a.numbers.entries()) if (number !== b.numbers[index]) return number > b.numbers[index]
  // A release comes after its own release candidates.
  if (!a.pre.length || !b.pre.length) return !a.pre.length && b.pre.length > 0
  for (let index = 0; index < Math.max(a.pre.length, b.pre.length); index++) {
    const order = comparePart(a.pre[index], b.pre[index])
    if (order) return order > 0
  }
  return false
}

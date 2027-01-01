// The two steps of .github/workflows/release.yml that are more than one command. docs/releasing.md says what they are for.
//   node scripts/release.mjs check <tag>           stops a tag that isn't ready to be built
//   node scripts/release.mjs draft <tag> <folder>  puts the installer in the tag's draft. The folder is laid out like release/
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

function readTag(tag) {
  const [, final, candidate] = /^v(\d+\.\d+\.\d+)(-rc\.\d+)?$/.exec(tag) ?? []
  if (!final) throw new Error(`${tag} isn't a version, such as v0.2.0 or v0.2.0-rc.1.`)
  return { version: tag.slice(1), final, isCandidate: candidate !== undefined }
}

/** Needs every branch of GitHub's in the clone, and the tag checked out. */
export function checkTag(tag, folder = '.') {
  const { version, final, isCandidate } = readTag(tag)
  const packaged = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8')).version
  if (packaged !== version) throw new Error(`The tag is ${tag}, but package.json says ${packaged}.`)

  const remote = 'refs/remotes/origin/'
  const branches = execFileSync('git', ['for-each-ref', '--contains', 'HEAD', '--format=%(refname)', remote], { cwd: folder })
    .toString().split(/\s+/).map((ref) => ref.slice(remote.length))
  const isRight = isCandidate ? (branch) => branch === `release/${final}` || branch.startsWith('hotfix/') : (branch) => branch === 'main'
  if (!branches.some(isRight)) throw new Error(`${tag} isn't on ${isCandidate ? `release/${final} or a hotfix branch` : 'main'}.`)
}

const github = (...args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })

/** Publishing is a person's step, so nothing here may do it. */
export function fillDraft(tag, folder, gh = github) {
  const { version, isCandidate } = readTag(tag)
  const installer = path.join(folder, version, `Operator-Mac-${version}-arm64.dmg`)
  if (!existsSync(installer)) throw new Error(`${installer} is missing.`)

  // Asking for the release of a tag doesn't find drafts. The list has them, newest first.
  const releases = JSON.parse(gh('api', '--paginate', '--slurp', 'repos/{owner}/{repo}/releases?per_page=100')).flat()
  const ours = releases.filter((release) => release.tag_name === tag)
  if (ours.some((release) => !release.draft)) throw new Error(`${tag} is already published, and people may have its file. Use the next number.`)
  if (ours.length > 1) throw new Error(`${tag} has ${ours.length} drafts. Delete all but one.`)
  if (ours.length === 1) {
    gh('release', 'upload', tag, installer, '--clobber')
    return
  }
  // Left to itself, GitHub may count from a candidate.
  const previous = releases.find((release) => !release.draft && !release.prerelease)
  gh('release', 'create', tag, installer, '--draft', '--verify-tag', '--title', `Operator ${version}`, '--generate-notes',
    ...(isCandidate ? ['--prerelease'] : []), ...(previous ? ['--notes-start-tag', previous.tag_name] : []))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , step, tag, folder] = process.argv
  try {
    if (step === 'check') checkTag(tag)
    else if (step === 'draft') fillDraft(tag, folder)
    else throw new Error('Say check or draft.')
  } catch (error) {
    console.error(process.env.GITHUB_ACTIONS ? `::error::${error.message}` : error.message)
    process.exitCode = 1
  }
}

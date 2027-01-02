// Writes Casks/operator.rb for a published release, so that nobody types a checksum: node scripts/brew-cask.mjs 0.2.0
// docs/releasing.md says when. It changes nothing unless the whole download is right.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const REPO = 'abuxton/operator'
export const CASK = 'Casks/operator.rb'

// `brew audit` compares the macOS version with the one that the app itself names.
const caskOf = (version, sha256) => `# Written by scripts/brew-cask.mjs, after a release is published.
cask "operator" do
  version "${version}"
  sha256 "${sha256}"

  url "https://github.com/${REPO}/releases/download/v#{version}/Operator-Mac-#{version}-arm64.dmg"
  name "Operator"
  desc "Shows what your coding agents are doing, as falling code"
  homepage "https://github.com/${REPO}"

  livecheck do
    url :url
    strategy :github_latest
  end

  depends_on arch: :arm64
  depends_on macos: :ventura

  app "Operator.app"

  uninstall quit: "com.abuxton.operator"

  zap trash: [
    "~/.config/operator",
    "~/Library/Application Support/Operator",
  ]

  caveats <<~EOS
    macOS stops Operator the first time, because it isn't signed with a paid
    Apple account, so Apple can't say who made it. To allow this one app, open it,
    close the warning, go to System Settings, Privacy & Security, and press
    Open Anyway. macOS may ask again after an upgrade.
    Installing, in the README at github.com/abuxton/operator, also has a command
    that allows it in a terminal, and says when not to use it.
  EOS
end
`

const numbers = (version) => version.split('.').map(Number)
function isOlder(a, b) {
  const [x, y] = [numbers(a), numbers(b)]
  const at = x.findIndex((n, i) => n !== y[i])
  return at !== -1 && x[at] < y[at]
}

export async function writeCask(version, { file = CASK, get = fetch } = {}) {
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error(`${version} isn't a released version, such as 0.2.0.`)
  const current = existsSync(file) ? /^ {2}version "(.+)"$/m.exec(readFileSync(file, 'utf8'))?.[1] : undefined
  if (current && isOlder(version, current)) throw new Error(`The cask already has ${current}, which is newer than ${version}.`)

  // Without signing in, GitHub shows only what is published.
  const answer = await get(`https://api.github.com/repos/${REPO}/releases/tags/v${version}`)
  if (!answer.ok) throw new Error(`There is no published release v${version} (GitHub answered ${answer.status}).`)
  const release = await answer.json()
  if (release.draft || release.prerelease) throw new Error(`v${version} is a ${release.draft ? 'draft' : 'pre-release'}.`)

  const name = `Operator-Mac-${version}-arm64.dmg`
  const asset = release.assets.find((one) => one.name === name)
  if (!asset) throw new Error(`v${version} has no ${name}.`)
  const download = await get(`https://github.com/${REPO}/releases/download/v${version}/${name}`)
  if (!download.ok) throw new Error(`${name} couldn't be downloaded (${download.status}).`)
  const bytes = Buffer.from(await download.arrayBuffer())
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  if (bytes.length !== asset.size || asset.digest !== `sha256:${sha256}`) throw new Error(`${name} didn't arrive whole, or isn't the file that was released.`)

  writeFileSync(file, caskOf(version, sha256))
  return sha256
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    console.log(`${CASK}: ${process.argv[2]}, ${await writeCask(process.argv[2])}`)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

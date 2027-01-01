# Written by scripts/brew-cask.mjs, after a release is published.
cask "operator" do
  version "0.1.1"
  sha256 "3abd275620773d2df7418c7b862f7c73b223a4c48cfc40f5fbdc8d1057643fa5"

  url "https://github.com/abuxton/operator/releases/download/v#{version}/Operator-Mac-#{version}-arm64.dmg"
  name "Operator"
  desc "Shows what your coding agents are doing, as falling code"
  homepage "https://github.com/abuxton/operator"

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
  EOS
end

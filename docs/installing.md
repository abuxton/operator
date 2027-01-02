# Installing Operator

Operator is for Macs with an Apple chip (M1 or later). Download the `.dmg` file from [the latest release](https://github.com/abuxton/operator/releases/latest), open it, and drag Operator to Applications.

## With Homebrew

```
brew tap abuxton/operator https://github.com/abuxton/operator
brew install --cask abuxton/operator/operator
```

The first line tells [Homebrew](https://brew.sh) where Operator is, and is needed once. The second installs the same file as above, after comparing its checksum. Its full name makes Homebrew trust this one app, and nothing else from here. macOS still stops it the first time, as below.

- **Is Operator in Applications already?** Move it to the Bin first. Your settings, tags and notes stay.
- **A new version:** `brew upgrade --cask abuxton/operator/operator`. It closes Operator first. It may come a little later than on GitHub.
- **Removing it:** `brew uninstall --cask abuxton/operator/operator` keeps your settings, tags and notes. With `--zap` it also moves the two folders [below](#removing-it) to the Bin.

## Why macOS stops it the first time

Apple checks apps from developers who pay for an Apple account. Operator doesn't have one, so macOS can't say who made it, and asks you to decide. Only go on if the file came from `github.com/abuxton/operator`.

**The usual way.** Open Operator once and close the warning. Then go to System Settings, Privacy & Security, and press **Open Anyway** next to Operator. This allows this one app. The protection stays on for everything else.

**In a terminal.** This does it without the warning:

```
xattr -dr com.apple.quarantine /Applications/Operator.app
```

Your browser marks what it downloads, and macOS checks marked apps before they first open. The command takes that mark off Operator, and changes nothing else. It also skips the check, so don't use it:

- on an app you didn't get from the address above
- when macOS says Operator is damaged or contains malware: delete it, and [tell us](https://github.com/abuxton/operator/issues)
- on a whole folder, such as `/Applications`

Never turn Gatekeeper, the protection itself, off for Operator. It isn't needed.

A new version is a new download, so macOS asks again.

## Checking where a download was built

You don't have to do this. Each release has a signed record of the file, which shows that it was built on GitHub from this repository's code, and not changed since. To check yours, with [GitHub's command-line tool](https://cli.github.com) signed in:

```
gh attestation verify ~/Downloads/Operator-Mac-0.1.2-arm64.dmg --repo abuxton/operator --signer-workflow abuxton/operator/.github/workflows/release.yml
```

This says where the file came from. It isn't Apple's check, so macOS still asks. The test installers from CI have no such record.

## Removing it

Quit Operator, and move it from Applications to the Bin.

Your settings, tags, notes and daily totals stay, in case you come back. To remove those too, delete these two folders. A clone of Operator uses the same ones.

- `~/.config/operator`: your settings
- `~/Library/Application Support/Operator`: everything else that Operator keeps

Your agents' own files stay as they are. That includes skills and plugins you installed with Operator: remove those under SKILLS first, if you don't want them.

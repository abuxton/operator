# Installing Operator

Operator is for Macs with an Apple chip (M1 or later). Download the `.dmg` file from [the latest release](https://github.com/abuxton/operator/releases/latest), open it, and drag Operator to Applications.

macOS stops it the first time. Press **Open Anyway** in System Settings, Privacy & Security, or allow it in a terminal before you open it (optional):

```
xattr -dr com.apple.quarantine /Applications/Operator.app
```

This takes off the mark that makes macOS check Operator, and so skips the check. [Read when not to use it](#why-macos-stops-it-the-first-time) first.

## With Homebrew

```
brew tap abuxton/operator https://github.com/abuxton/operator
brew install --cask abuxton/operator/operator
```

The first line tells [Homebrew](https://brew.sh) where Operator is, and is needed once. The second installs the same file as above, after comparing its checksum.

macOS stops this copy the first time too. Press **Open Anyway**, or allow it with a third line (optional). It does the same as above, and [the same cautions](#why-macos-stops-it-the-first-time) count:

```
xattr -dr com.apple.quarantine /Applications/Operator.app
```

**Homebrew asks whether to trust it.** It asks this once for anything that isn't Homebrew's own:

```
Homebrew will trust and load this cask.
  https://github.com/abuxton/operator/operator
==> Do you want to proceed with the trust change? [y/n]
```

A cask is the small file that tells Homebrew how to install an app. It is code, and Homebrew runs it as you. Operator's is [Casks/operator.rb](../Casks/operator.rb), if you want to read it first. Press `y` to trust this one cask, also when it changes for a new version. Nothing else from here is trusted. With `n`, nothing is installed.

- **To answer before it asks,** run `brew trust --cask abuxton/operator/operator` between the two lines. `brew untrust --cask abuxton/operator/operator` takes it back.
- **In a script,** where nobody can answer, Homebrew doesn't ask. Because the second line has the cask's full name, it counts as a yes.
- **"Refusing to load cask"** means that it isn't trusted yet. Run the `brew trust` line above, and try again.

[Homebrew's page about trust](https://docs.brew.sh/Tap-Trust) has the rest.

**Is Operator in Applications already?** Then Homebrew stops with "there is already an App". Your settings, tags and notes stay in both of these:

- **Move it to the Bin,** and run the second line again. This always works.
- **Or let Homebrew take over the copy you have,** with `brew install --cask --adopt abuxton/operator/operator`. It has to be the same version as Homebrew's. If it isn't, Homebrew says so and changes nothing. It compares only the version, not the files.

Once Homebrew has it:

- **A new version:** `brew upgrade --cask abuxton/operator/operator`. It closes Operator first, and opens it again if it was open. It may come a little later than on GitHub. Homebrew may warn that Operator's "signer changed". That is expected, because Operator isn't signed with an Apple account. macOS may [ask again](#after-a-new-version), or not.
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

### After a new version

A new version is a new download, so macOS may ask again. If it does, allow it in the same way as the first time. After the first `brew upgrade` that we tried, from 0.1.2 to 0.1.3 on one Mac, it didn't ask. Yours may.

## Checking where a download was built

You don't have to do this. Each release has a signed record of the file, which shows that it was built on GitHub from this repository's code, and not changed since. To check yours, with [GitHub's command-line tool](https://cli.github.com) signed in:

```
gh attestation verify ~/Downloads/Operator-Mac-0.1.3-arm64.dmg --repo abuxton/operator --signer-workflow abuxton/operator/.github/workflows/release.yml
```

This says where the file came from. It isn't Apple's check, so macOS still asks. The test installers from CI have no such record.

## Removing it

Quit Operator, and move it from Applications to the Bin.

Your settings, tags, notes and daily totals stay, in case you come back. To remove those too, delete these two folders. A clone of Operator uses the same ones.

- `~/.config/operator`: your settings
- `~/Library/Application Support/Operator`: everything else that Operator keeps

Your agents' own files stay as they are. That includes skills and plugins you installed with Operator: remove those under SKILLS first, if you don't want them.

# Installing Operator

There is no release yet. These notes are for the test installers that [CI](../.github/workflows/ci.yml) builds, and for the releases to come.

## macOS

Use the `arm64` file on a Mac with an Apple chip (M1 or later), and `x64` on an Intel one. Open it, and drag Operator to Applications.

### Why macOS stops it the first time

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

## Windows

Nobody has tried the installers on a real PC yet. Windows may warn that it doesn't know who made Operator, for the same reason.

## Removing it

Quit Operator. On macOS, move it from Applications to the Bin. On Windows, uninstall it under Settings, Apps.

Your settings, tags and notes stay, in case you come back. To remove those too, delete these folders. A clone of Operator uses the same ones.

| | Settings | Tags, notes and what it remembers |
|---|---|---|
| macOS | `~/.config/operator` | `~/Library/Application Support/Operator` |
| Windows | `%APPDATA%\Operator` | `%APPDATA%\Operator` |

Your agents' own files are never touched.

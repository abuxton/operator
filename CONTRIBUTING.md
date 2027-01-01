# Contributing to Operator

Thank you for helping. Most people come here to add an agent that Operator can't watch yet: for that, read this page and then the [guide to writing a plugin](docs/plugins/guide.md).

For anything bigger than a fix, [open an issue](https://github.com/abuxton/operator/issues) first, so that nobody builds the same thing twice. The [list of agents](docs/supported-agents.md) says which are planned, and which were checked and can't be done.

## Run it

You need [Node.js](https://nodejs.org) 22 or later, and git.

```
git clone https://github.com/abuxton/operator
cd operator
git switch develop
npm install
OPERATOR_DEMO=1 npm run dev
```

`OPERATOR_DEMO=1` adds 24 invented sessions, so there is something to see without using an agent. In PowerShell, run `$env:OPERATOR_DEMO=1` first and then `npm run dev`. Your own sessions show as well, if you have any. To keep those out of a screenshot, switch the other agents off in PLUGINS.

[CLAUDE.md](CLAUDE.md) has every command and the rules for each part of the code. They hold for people as much as for Claude.

## Branches and pull requests

- Work lands in `develop`. `main` only holds releases.
- Make a fork, unless you can push here. Branch from `develop`, and call the branch what it does: `feature/codex-plugin` or `bugfix/rain-on-resize`. If there is a ticket, put its number first: `feature/23-contributor-guide`.
- Open the pull request into `develop`, one for each piece of work. Say what a person will notice, and how you tried it. Show a screenshot if something looks different.

## Checks that must pass

| Command | What it checks |
|---|---|
| `npm run lint` | The code's style, and that every generated page is up to date |
| `npm run typecheck` | Types |
| `npm test` | Unit tests |
| `npm run build`, then `npm run test:e2e` | The real window. On Linux without a screen, put `xvfb-run -a` in front of the second |

GitHub runs them all on each pull request. When `lint` says that a page is out of date, it names the command that writes it again.

Write a test for what you change, and see it fail before you make it pass.

## Rules without exceptions

- **Nothing real in the repository.** It is public. Transcripts, prompts, names, e-mail addresses, keys and paths in fixtures and screenshots are invented. Write a fixture by hand. Don't clean up a real one: something always stays behind.
- **Operator only reads.** It never changes an agent's files, and never runs a command on the person's computer that changes something. Where the person has to change something, it says what, why and how to undo it.
- **No guesses.** What an agent doesn't record isn't shown, and Operator says so.
- **Original artwork and words only.** Falling characters are fine as a style. Logos, and names, characters, quotes, sound or pictures from films, are not.
- **A new library needs a yes first.** Ask in the issue.

## Licence

Operator is under the [MIT licence](LICENSE), and so is everything you contribute. Only send what you wrote yourself or may pass on under that licence. If you take code from another MIT project, keep its copyright line at the top of the file and say so in the pull request, so that its notice goes into [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

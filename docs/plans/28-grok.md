# 28: Grok CLI plugin

**Needs:** 04, 14, 20, 23, 27. **Spec:** sections 4.4, 4.5, 4.10. **Issue:** #131.

## Outcome

Sessions of xAI's Grok command line show in the rain, under SESSIONS, TOKENS and ACTIVITY, and its skills under SKILLS. Each has its name, folder, branch, models, prompts, tools, files, subagents, tokens by day, context and a command to carry it on.

## Approach

adam asked for it on 2027-01-02, after Codex, "at least the local command line agent version" **[adam]**. The rest is **[call]**.

What Grok leaves behind, from its source and from running 1.0.122 on Linux against a pretend model (both 2027-01-02):

| Where, in `~/.grok` | What is there |
|---|---|
| `sessions/<project>/<id>/summary.json` | Name, folder, repository, branch, times, model, what kind of session it is, and when it was forked |
| `events.jsonl` there | Each turn's start and end, each tool's start and end, each request for permission and its answer |
| `updates.jsonl` there | The conversation: prompts, answers, changes to files, compactions, and how many tokens the context holds |
| `usage.json` there | Tokens and cost of each turn and of the session, by model |
| `signals.json` there | The size of the context and of the model's window |
| `subagents/<id>/meta.json` there | Each subagent's type, task and state. Its own session is among the others, and is marked |
| `active_sessions.json` | The open sessions, each with its process and when it was opened |

- **Running.** A session is open if Grok lists it and its process is there and began before the session was opened. A crash leaves the entry, and its number can go to another program.
- **Cut off.** After a crash the last turn has no end. Once the session is opened again, a turn from before that doesn't count as work.
- **Waiting.** A request for permission without an answer, `ask_user_question` and `exit_plan_mode` all bring the rabbit. Grok writes a request down even for what it then allows by itself, so a request counts after 5 seconds.
- **Without a list entry**, as in an editor, a session counts as running for a minute after the last sign of life of an open turn.
- **Forks** begin with a copy of the other session's conversation and of its `usage.json`. What is older than the fork isn't counted.
- **Subagents.** A session's `usage.json` holds their tokens already, so theirs aren't added.
- **Prompts** that Grok writes to itself are marked `syntheticPrompt`, and don't count.

## Out of scope

Grok's app and website. Skills that Grok's plugins bring, folders that its `config.toml` adds, and which skills are switched off: Operator has no reader for that form. Commands in `commands/` folders.

## Job 28.1: The plugin

**Files:** `plugins/grok/`, `plugins/support.json`, `e2e/app.ts`, `e2e/fake-npx/npx.mjs`, and the pages that are written from manifests

**Tests**
- A session gives its folder, models, prompts, tools and files, and what Grok tells itself isn't a prompt.
- A fork doesn't count what it copied. Subagents show in the session that started them, and count once.
- A session is running only if Grok lists it and the same process is there, or if a turn is open and something happened in the last minute.
- A request for permission, a question and a plan wait for the person. An answered request doesn't.
- A turn that a crash cut off isn't work after the session was opened again.
- A folder in an unknown form is counted as unreadable, and the others still show.
- Nothing in Grok's folder changes.

**Done when:** tests pass, and a real Grok in a terminal shows as working, waiting, ready, and no longer running after it was closed. Done on Linux on 2027-01-02, with a real permission prompt, a question, a subagent, a fork, a crash and a resumed session.

## Task 28.2: Try it on a Mac (a person)

Ask Grok something in a terminal on a Mac with a real account. It should fall in the rain while it is open, with its tokens, and the command under CONTINUE should carry it on. adam's Mac had no `~/.grok` folder on 2027-01-02.

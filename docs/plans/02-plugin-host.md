# 02: Plugin host and contract

**Needs:** 01. **Spec:** sections 4.2 to 4.7, 6.

## Outcome

A plugin package dropped into `plugins/` is found, started in its own process and shown on a PLUGINS screen, and a plugin that crashes affects nothing else. A `demo` package proves it with fake sessions.

## Approach

The contract is zod schemas in `core/contract`, with the TypeScript types derived from them, so the compiler and the runtime checks can't disagree. The host manager is written against a small process interface, so its restart rules are tested with a fake process and a fake clock. The riskiest unknown is whether utility processes load plugin code inside a packaged app, so job 2.2 proves that in a packaged build and not only in development.

## Out of scope

Real agents (04, 06, 07). Skill methods (14, 15), which are added to the contract then. Packages from outside the app (11).

## Job 2.1: Contract schemas

**Files:** `core/contract/{manifest,session,runtime,index}.ts` and tests, `core/session-key.ts` and test

**Build**
- Schemas and types exactly as spec sections 4.3 to 4.5. Export `parseManifest(raw: unknown): { ok: true; manifest: PluginManifest } | { ok: false; error: string }`.
- `parseRecords(raw: unknown): { records: SessionRecord[]; rejected: number }` keeps valid records and counts the rest.
- `sessionKey(agent: string, nativeId: string): string` and `parseSessionKey(key: string): { agent: string; nativeId: string } | null`.

**Tests**
- A manifest is refused when: `contract` is 2; `contributes` is empty; a platform id is `claude/cli` but its agent is `copilot`; it has a platform and no `main`; `main` is `../x.js` or absolute; `sigil` has two characters.
- The error names the field, e.g. `contributes.0.sigil: …`.
- Native ids `a/b`, `..`, an empty string and 201 characters are rejected. A UUID is accepted.
- A session with two threads of the same id is rejected.
- `parseRecords([valid, { nativeId: 'x' }])` returns one record and `rejected: 1`.
- `parseSessionKey('demo:abc')` round-trips. `parseSessionKey('abc')` is `null`.

**Done when:** `core/contract` imports only zod, and the tests pass.

## Job 2.2: Run a package in a utility process

**Needs:** 2.1. **Files:** `plugin-host/entry.ts`, `plugin-host/serve.ts` and test, `electron/plugins/rpc.ts` and test, `electron/plugins/discover.ts` and test, `vite.config.ts`, `plugins/demo/`

**Build**
- `discover(roots: string[]): Promise<{ manifest: PluginManifest; dir: string }[]>` with a list of refused packages and reasons alongside. Duplicate package, agent or platform ids and duplicate sigils refuse the later package, in path order.
- The Vite build compiles each `plugins/*/index.ts` to `dist-electron/plugins/<id>/index.js` and copies its manifest. It finds packages by folder. No list to maintain.
- `serve(module, port)` handles the messages in spec section 4.6 and answers a `describe` call with `{ agents: Record<string, string[]>; platforms: Record<string, string[]> }`, the optional methods each one has.
- `createRpcClient(port, { timeoutMs }): { call<T>(method, args, schema): Promise<T>; close(): void }`.
- `plugins/demo`: agent `demo`, whose skill methods come in 14, with two platforms, `demo/cli` (`scan`, `detail`, `archive`, `remove`) and `demo/desktop` (`annotate`). It makes 24 sessions from a fixed seed, covering every status, kind, thread kind and missing-data case. It loads only when `OPERATOR_DEMO=1`.

**Tests**
- A reply that fails its schema rejects with an error naming the method. A plugin that throws rejects with its message and the client stays usable.
- A call with no reply rejects after the limit (fake timers).
- `describe` lists `annotate` and not `scan` for `demo/desktop`.
- Two packages that share a sigil: the first loads, the second is refused with a reason naming both.

**Done when:** as well as the tests, a packaged build (`electron-builder --dir`; add electron-builder and a minimal config in this job, app id `com.abuxton.operator`) with `OPERATOR_DEMO=1` logs 24 sessions received from the utility process. Paste that log into the pull request. If packaged loading fails, stop and report: it changes the design.

## Job 2.3: Host manager

**Needs:** 2.2. **Files:** `electron/plugins/host-manager.ts` and test, `electron/plugins/spawn.ts`

**Build**
- `createHostManager(deps: { spawn(pkg): HostProcess; now(): number; setTimer: typeof setTimeout; … })` with `start()`, `stop()`, `setEnabled(pluginId, on)`, `retry(packageId)`, `status(): PluginStatus[]`, `call(platformId, method, args)` and an `onChange` event. `HostProcess` has `port`, `kill()` and `onExit(cb)`.
- Restart, timeout and status rules exactly as spec section 4.6.
- Turning off a package's last enabled platform stops its process. Quitting stops them all.

**Tests** (fake process and clock)
- Crashes restart after 1, 5 and 30 s. The fourth within 10 minutes gives `failed` and no restart. `retry` starts it again with a fresh count.
- A crash, then 10 quiet minutes, then a crash: the wait is 1 s again.
- Package A crashes: calls to B still succeed.
- A crash during a call rejects that call at once, without waiting for the time limit.
- `detect` returning `available: false` gives `unavailable` with its reason, and no `scan` is sent.

**Done when:** the tests pass, and killing the demo process by hand in `npm run dev` brings its sessions back within 2 seconds.

## Job 2.4: Session store

**Needs:** 2.3. **Files:** `core/merge.ts` and test, `electron/session-store.ts` and test, `electron/meta-store.ts` and test, `core/api.ts`

**Build**
- `mergeSessions(scans: { agent; platform; records }[], annotations: { platform; byId }[], meta: Map<string, SessionMeta>): Session[]`, with the rules in spec section 4.5.
- `interface Session extends Omit<SessionRecord, 'nativeId' | 'badges'> { key; agent; platforms: string[]; badges: string[]; displayTitle: string; meta: SessionMeta; stale: boolean; can: { detail: boolean; archive: boolean; remove: boolean; reveal: boolean } }`.
- `interface SessionMeta { tags: string[]; notes: string; pinned: boolean; title?: string }`. A corrupt file reads as empty and is not overwritten.
- The store scans on the schedule in spec section 4.6 and sends a `sessions.changed` event only when something changed.
- API: `sessions.list()`, `sessions.detail(key)`, `sessions.refresh()`, `plugins.list()`, `plugins.setEnabled(id, on)`, `plugins.retry(packageId)`.

**Tests**
- Two platforms, same id: one session, both platforms, base from the later `updatedAt`, missing fields filled from the other.
- An annotation title doesn't replace a record title. A rename beats both.
- An annotation for an id nobody scanned is ignored.
- A platform goes down: its sessions stay with `stale: true`. When its next scan omits one, that session goes.
- A slow scan: a second tick doesn't start another.

**Done when:** `await window.operator.sessions.list()` in the dev console returns 24 demo sessions, some with two platforms.

## Job 2.5: PLUGINS screen and contract test kit

**Needs:** 2.4. **Files:** `src/screens/Plugins/`, `core/contract/testkit.ts`, `plugins/demo/demo.test.ts`, `e2e/plugins.spec.ts`

**Build**
- Agents as groups with their platforms beneath. Each shows its sigil, name, version, status in words, last scan time, session count, unreadable count, declared `access`, on/off switch and generated settings form. Failed packages show the error and RETRY. Refused packages are listed with the reason.
- `describePlatformContract(name, setup: () => Promise<{ manifest; module; ctx; expectedIds: string[] }>)`: a Vitest suite any package can run. It checks that `detect` never throws, all records pass the schema, ids are unique, results survive `structuredClone`, a second scan is equal, `detail` of an unknown id is `null`, and `dispose` resolves.

**Tests**
- `demo` passes the kit.
- Playwright: turning `demo` off empties the session list, and turning it on fills it again.

**Done when:** both pass, and the screen is usable by keyboard alone.

## Watch for

- A plugin that logs thousands of lines a second: keep the last 200 per package.
- A plugin that returns the same id twice: keep the later one and count one rejected.
- Quitting during a scan must not leave processes behind. Check with the process list.

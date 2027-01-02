import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { runTool, toolEnv } from './run'

let cwd = ''
beforeAll(async () => { cwd = await mkdtemp(path.join(tmpdir(), 'operator-run-')) })
afterAll(() => rm(cwd, { recursive: true, force: true }))
const run = (code: string, over: Partial<Parameters<typeof runTool>[0]> = {}) => runTool({ program: process.execPath, args: ['-e', code], cwd, ...over })

it('gives what a program said, and its exit code', async () => {
  expect(await run('console.log("[]"); console.error("hm"); process.exitCode = 1')).toEqual({ code: 1, stdout: '[]\n', stderr: 'hm\n' })
})

it('passes arguments as they are, without a shell', async () => {
  const args = ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', '; rm -rf ~', '$HOME', "it's"]
  expect(JSON.parse((await run('', { args })).stdout)).toEqual(['; rm -rf ~', '$HOME', "it's"])
})

it('finds node for a program that starts it by name, and leaves out what npm set for Operator', () => {
  const env = toolEnv('/opt/tools/npx', { PATH: '/usr/bin', HOME: '/home/demo', npm_config_registry: 'x', ELECTRON_RUN_AS_NODE: '1', NODE_OPTIONS: '--inspect' }, { EXTRA: '1' })
  expect(env).toEqual({ PATH: ['/opt/tools', '/usr/bin'].join(path.delimiter), HOME: '/home/demo', GIT_TERMINAL_PROMPT: '0', EXTRA: '1' })
})

it('says when a program can\'t be started', () => expect(run('', { program: path.join(cwd, 'nothing') })).rejects.toMatchObject({ kind: 'start' }))
it('ends a program that says too much', () => expect(run('const s = "x".repeat(1e6); setInterval(() => process.stdout.write(s), 1)')).rejects.toMatchObject({ kind: 'output' }))
it('ends a program that takes too long', () => expect(run('setInterval(() => {}, 1000)', { timeoutMs: 300 })).rejects.toMatchObject({ kind: 'time' }))
it('doesn\'t start one that was stopped before', () => expect(run('', { signal: AbortSignal.abort() })).rejects.toMatchObject({ kind: 'stopped' }))

it.skipIf(process.platform === 'win32')('stops a program together with what it started', async () => {
  const stop = new AbortController()
  const beats = path.join(cwd, 'beats')
  const size = () => stat(beats).then((file) => file.size, () => 0)
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
  const child = `setInterval(() => require("fs").appendFileSync(${JSON.stringify(beats)}, "."), 10)`
  const running = run(`require("child_process").spawn(process.execPath, ["-e", ${JSON.stringify(child)}]); setInterval(() => {}, 1000)`, { signal: stop.signal })
  while (!await size()) await wait(20)
  stop.abort()
  await expect(running).rejects.toMatchObject({ kind: 'stopped' })
  await wait(50)
  const then = await size()
  await wait(150)
  expect(await size()).toBe(then)
})

it.skipIf(process.platform === 'win32')('keeps its limit when something that it left running holds on to what it said', async () => {
  const pidFile = path.join(cwd, 'left')
  const left = `require("fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000)`
  const code = `require("child_process").spawn(process.execPath, ["-e", ${JSON.stringify(left)}], { detached: true, stdio: "inherit" }).unref()`
  try {
    await expect(run(code, { timeoutMs: 500, graceMs: 100 })).rejects.toMatchObject({ kind: 'time' })
  } finally {
    process.kill(Number(await readFile(pidFile, 'utf8')))
  }
})

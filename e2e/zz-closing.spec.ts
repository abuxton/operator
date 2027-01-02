import { expect, test } from './app'

const demo = { env: { OPERATOR_DEMO: '1' } }
// Where in the closing the menu is used: turns of the event loop, or milliseconds, after close().
const turns = [0, 1, 3, 5, 10, 20, 50, 100, 300]
const ms = Array.from({ length: 6 }, (_, i) => i)
for (const [kind, n] of [...turns.map((n) => ['turns', n] as const), ...ms.map((n) => ['ms', n] as const), ['gone', 0] as const, ['close', 0] as const, ['closed', 0] as const, ['quiet', 0] as const]) {
  test(`${kind} ${n}`, async ({ launch }) => {
    const { app } = await launch(demo)
    let out = ''
    app.process().stdout?.on('data', (d) => { out += d })
    let over = false
    app.process().on('exit', (code, signal) => { out += `EXIT ${code} ${signal}`; if (over) console.log(`LATER ${kind} ${n} ${Date.now()} ${out}`) })
    try {
      await app.evaluate(async ({ app, BrowserWindow, Menu }, [kind, n]) => {
        const w = BrowserWindow.getAllWindows()[0]
        const wc = w.webContents
        const t = Date.now()
        const say = (s: string) => process.stdout.write(`[${s} +${Date.now() - t} win=${w.isDestroyed()} wc=${wc.isDestroyed()} n=${BrowserWindow.getAllWindows().length}]`)
        for (const e of ['close', 'closed', 'hide', 'blur']) w.on(e as 'close', () => say(e))
        wc.on('destroyed', () => say('wc destroyed'))
        const close = BrowserWindow.prototype.close
        BrowserWindow.prototype.close = function () { say(`close() from ${new Error().stack!.split('\n').slice(2, 6).map((l) => l.trim().replace(/\(.*\//, '(')).join(' < ')}`); return close.call(this) }
        for (const e of ['before-quit', 'will-quit', 'quit', 'browser-window-created', 'activate', 'window-all-closed']) app.on(e as 'quit', () => say(e))
        const click = () => { say('click'); Menu.getApplicationMenu()!.items.find(({ label }) => label === 'View')!.submenu!.items.find(({ label }) => label === 'Activity')!.click(); say('clicked') }
        if (kind === 'gone') wc.once('destroyed', click)
        if (kind === 'close') w.once('close', click)
        if (kind === 'closed') w.prependOnceListener('closed', click)
        w.close()
        say('called')
        if (kind === 'ms') { const until = performance.now() + Number(n); const go = () => performance.now() >= until ? click() : setImmediate(go); go() }
        if (kind === 'turns') { let i = 0; const go = () => i++ >= Number(n) ? click() : setImmediate(go); go() }
        await new Promise((r) => setTimeout(r, 1200))
        say('end')
      }, [kind, n] as [string, number])
    } catch (error) { out += ` ERROR ${String(error).split('\n')[0]}` }
    over = true
    console.log(`RESULT ${kind} ${n} ${out}`)
    expect(out).not.toContain('ERROR')
    expect(out).not.toContain('EXIT')
  })
}

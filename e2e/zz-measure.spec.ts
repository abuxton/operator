import { test } from './app'

// Temporary: what each process costs, and how often the window draws.
test('measure', async ({ launch }) => {
  test.setTimeout(120_000)
  const { app, page } = await launch({ env: { OPERATOR_DEMO: '1' } })
  const look = () => app.evaluate(({ app }) => app.getAppMetrics().map((m) => `${m.type} ${m.name ?? ''} cpu=${m.cpu.cumulativeCPUUsage?.toFixed(2)} mb=${Math.round(m.memory.workingSetSize / 1024)}`).join('\n'))
  const frames = () => page.evaluate(() => new Promise<string>((done) => {
    let count = 0
    const from = performance.now()
    const tick = () => { count++; if (performance.now() - from > 15_000) done(`${(count / 15).toFixed(1)} frames a second`); else requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  }))
  console.log(await look())
  console.log('MEASURE', await frames())
  console.log(await look())
})

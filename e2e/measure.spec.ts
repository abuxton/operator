import { test } from './app'
test.describe.configure({ mode: 'serial' })
for (const [round, sound] of [true, false, true, false, true, false, true, false].entries()) {
  test(`${sound ? 'sound' : 'silent'} ${round}`, async ({ launch }) => {
    const { page } = await launch({ boot: true, config: { sound } })
    await page.locator('[data-rain]').waitFor()
    await page.waitForTimeout(1500)
    console.log('MEASURED', sound, JSON.stringify(await page.evaluate(async () => {
      const long: number[][] = []
      new PerformanceObserver((list) => list.getEntries().forEach((e) => long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true })
      await new Promise((done) => setTimeout(done, 100))
      return { audio: (window as any).measured, paint: performance.getEntriesByType('paint').map((e) => Math.round(e.startTime)), long }
    })))
  })
}

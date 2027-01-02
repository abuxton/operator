import { test } from './app'

// Temporary: how often the window draws, with the characters in pictures of different sizes.
test('measure', async ({ launch }) => {
  test.setTimeout(600_000)
  const { app, page } = await launch({ env: { OPERATOR_DEMO: '1' } })
  page.on('console', (message) => { if (message.text().startsWith('ATLAS')) seen = message.text() })
  let seen = ''
  console.log('MEASURE gpu', JSON.stringify(await app.evaluate(({ app }) => app.getGPUFeatureStatus())))
  console.log('MEASURE', JSON.stringify(await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl')
    return gl && [gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER), devicePixelRatio, innerWidth, innerHeight]
  })))
  const gpu = () => app.evaluate(({ app }) => app.getAppMetrics().find(({ type }) => type === 'GPU')?.cpu.cumulativeCPUUsage ?? 0)
  for (const [perSheet, colors] of [[99, 0], [1, 0], [4, 0], [8, 0], [99, 8], [99, 9], [99, 10], [99, 11], [99, 12], [99, 16], [1, 16], [4, 16], [8, 16], [99, 0]]) {
    await page.evaluate(([a, b]) => { localStorage.setItem('perSheet', String(a)); localStorage.setItem('colors', String(b)) }, [perSheet, colors])
    await page.reload()
    await page.waitForTimeout(5000)
    const from = await gpu()
    const rate = await page.evaluate(() => new Promise<number>((done) => {
      let count = 0
      const start = performance.now()
      const tick = () => { count++; if (performance.now() - start > 6000) done(count / 6); else requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    }))
    console.log(`MEASURE per sheet ${perSheet}, asked for ${colors}: ${rate.toFixed(1)} frames a second, graphics ${((await gpu()) - from).toFixed(1)} s, ${seen}`)
  }
})

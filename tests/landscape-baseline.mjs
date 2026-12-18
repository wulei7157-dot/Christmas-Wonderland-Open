// Run against the local production preview. Only the browser response is
// instrumented, leaving the app and the files in dist unchanged.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { prologueKey } from '../src/prologueSession.ts'

const output = 'test-results/landscape-baseline'
await mkdir(output, {recursive: true})
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH ? undefined : 'chrome',
  executablePath: process.env.CHROME_PATH,
})
try {
  const results = []
  for (const [width,height,deviceScaleFactor] of [[1440,900,1],[844,390,1],[844,390,3]]) {
    const page = await browser.newPage({
      viewport: {width,height}, deviceScaleFactor, locale: 'en-US',
      isMobile: width===844, hasTouch: width===844, reducedMotion: 'no-preference',
    })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', m => { if (m.type()==='error') errors.push(m.text()) })
    await page.route('http://127.0.0.1:4191/', async route => {
      const response = await route.fetch({maxRedirects: 0})
      await route.fulfill({response})
    })
    await page.route('**/WinterCanvas-*.js', async route => {
      const response = await route.fetch()
      const source = await response.text()
      const body = source.replace(/([\w$]+)\.shadowMap\.autoUpdate=/, 'window.baselineRenderer=$1;$&')
      assert.notEqual(body,source,'Check renderer capture against the current production bundle')
      await route.fulfill({response,body})
    })
    await page.addInitScript(key => sessionStorage.setItem(key,'complete'), prologueKey)
    await page.goto('http://127.0.0.1:4191/')
    await page.waitForFunction(() => window.baselineRenderer?.info.render.calls > 0)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await page.waitForTimeout(3000)
    const result = await page.evaluate(async () => {
      const renderer = window.baselineRenderer
      const gl = renderer.getContext()
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
      const intervals = []
      let last = await frame()
      const start = renderer.info.render.frame
      for (let i=0; i<360; i++) {
        const now = await frame()
        intervals.push(now-last)
        last = now
      }
      const frames = renderer.info.render.frame-start
      const total = intervals.reduce((a,b) => a+b)
      intervals.sort((a,b) => a-b)
      return {
        viewport: [innerWidth,innerHeight], deviceDPR: devicePixelRatio,
        renderDPR: renderer.getPixelRatio(), pixels: [gl.drawingBufferWidth,gl.drawingBufferHeight],
        gpu: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
        calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        frames, fps: 1000*frames/total, meanMs: total/frames, p95Ms: intervals[341],
      }
    })
    assert.deepEqual(errors,[])
    const file = `front-${width}-dpr${deviceScaleFactor}.png`
    await page.screenshot({path: `${output}/${file}`})
    results.push({file, chrome: browser.version(), ...result})
    console.log(results.at(-1))
    await page.close()
  }
  await writeFile(`${output}/metrics.json`, JSON.stringify(results,null,2)+'\n')
} finally {
  await browser.close()
}

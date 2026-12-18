import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { cameraFraming, FOV, LOOK_HEIGHT, polarLimit, presetAngles, shortestAzimuth } from '../src/scene/framing.ts'
import { gifts } from '../src/scene/giftLayout.ts'
import { translations } from '../src/i18n.ts'
import { prologueKey } from '../src/prologueSession.ts'
import { openingTimeline } from '../src/openingTimeline.ts'
import { guardianPerch, STAR_TAP_WINDOW } from '../src/scene/guardian/guardianMotion.ts'

const url = process.env.WONDERLAND_URL || 'http://127.0.0.1:5173/'
const output = process.env.WONDERLAND_CAPTURES || 'test-results'
const executablePath = process.env.CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined)
const launch = { executablePath, args: ['--enable-unsafe-swiftshader'] }
const desktop = { width: 1440, height: 900 }
const mobile = { width: 390, height: 844 }
const starCenter = [0, 5.86, 0.07]
const christmasTitle = 'MERRY CHRISTMAS'
const secretTitle = 'A SECRET CHRISTMAS MESSAGE'
const secretBody = 'Where snow and starlight meet, a little dragon keeps watch.'
const guardianGreetings = ['The night is kind tonight.', 'A little magic, just for you.', 'Stay a while, and watch the snow.']

async function showScene(page) {
  await page.goto(url)
  await enterThroughPrologue(page)
  try {
    await page.getByRole('button', { name: 'Front' }).waitFor({ timeout: 20000 })
  } catch (error) {
    throw new Error(`Scene did not start. Visible text: ${await page.locator('body').innerText()}`, { cause: error })
  }
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  assert.equal(await page.getByRole('heading', { name: christmasTitle, exact: true }).count(), 1)
  assert.ok(await page.locator('canvas').isVisible())
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth))
}

async function continueInPortrait(page) {
  const entry = page.locator('.turn-continue, .scene-settings')
  await entry.first().waitFor()
  if (await page.locator('.turn-continue').isVisible()) await page.locator('.turn-continue').click()
}

async function enterThroughPrologue(page) {
  await continueInPortrait(page)
  await page.locator('.scene-settings').waitFor()
  const start = page.locator('.prologue__start')
  if (await start.isVisible()) await start.click()
}

function pixelDifference(page, first, second) {
  return page.evaluate(async ([firstPng, secondPng]) => {
    async function decode(png) {
      const image = await createImageBitmap(await fetch(`data:image/png;base64,${png}`).then((response) => response.blob()))
      const canvas = new OffscreenCanvas(image.width, image.height)
      const context = canvas.getContext('2d')
      context.drawImage(image, 0, 0)
      const data = context.getImageData(0, 0, image.width, image.height).data
      image.close()
      return data
    }
    const [a, b] = await Promise.all([decode(firstPng), decode(secondPng)])
    let difference = 0
    for (let offset = 0; offset < a.length; offset += 4) {
      difference += Math.abs(a[offset] - b[offset]) + Math.abs(a[offset + 1] - b[offset + 1]) + Math.abs(a[offset + 2] - b[offset + 2])
    }
    return (difference / (a.length * 0.75))
  }, [first.toString('base64'), second.toString('base64')])
}

function recordCameraMatrix() {
  const viewLocations = new WeakSet()
  const webgl = WebGL2RenderingContext.prototype
  const getLocation = webgl.getUniformLocation
  const setMatrix = webgl.uniformMatrix4fv
  webgl.getUniformLocation = function (program, name) {
    const location = getLocation.call(this, program, name)
    if (location && name === 'viewMatrix') viewLocations.add(location)
    return location
  }
  webgl.uniformMatrix4fv = function (location, transpose, matrix, ...rest) {
    if (viewLocations.has(location)) window.testCameraMatrix = Array.from(matrix)
    return setMatrix.call(this, location, transpose, matrix, ...rest)
  }
}

function watchMotionUploads() {
  const webgl = WebGL2RenderingContext.prototype
  const upload = webgl.bufferSubData
  const locate = webgl.getUniformLocation
  const float = webgl.uniform1f
  const keys = new Set(['auroraSeconds', 'auroraDetail', 'mistSeconds', 'snowSeconds', 'gust', 'orbitSeconds', 'meteorAlpha', 'auroraAwake', 'lanternAwake', 'motesAwake'])
  const names = new WeakMap()
  window.weatherUniforms = {}
  window.motionUploads = { snow: 0, lamps: 0, sky: 0, motes: 0, meteor: 0 }
  webgl.getUniformLocation = function (program, name) {
    const location = locate.call(this, program, name)
    if (location && keys.has(name)) names.set(location, name)
    return location
  }
  webgl.uniform1f = function (location, value) {
    const name = names.get(location)
    if (name) window.weatherUniforms[name] = value
    if (name === 'snowSeconds') window.motionUploads.snow++
    if (name === 'auroraSeconds') window.motionUploads.sky++
    if (name === 'orbitSeconds') window.motionUploads.motes++
    if (name === 'meteorAlpha') window.motionUploads.meteor++
    return float.call(this, location, value)
  }
  webgl.bufferSubData = function (target, offset, data, ...rest) {
    if (data instanceof Float32Array) {
      if (data.length === 172 * 3) window.motionUploads.lamps++
    }
    return upload.call(this, target, offset, data, ...rest)
  }
}

async function screenPoint(page, [x, y, z]) {
  const { width, height } = page.viewportSize()
  const framing = cameraFraming(width, height)
  const camera = new PerspectiveCamera(FOV, width / height, 0.15, 120)
  camera.setViewOffset(width, height, -width * framing.offsetX, -height * framing.offsetY, width, height)
  camera.matrixWorldInverse.fromArray(await page.evaluate(() => window.testCameraMatrix))
  const p = new Vector3(x, y, z).project(camera)
  return { x: Math.round((1 + p.x) * width / 2), y: Math.round((1 - p.y) * height / 2) }
}

function watchGuardianUploads() {
  const webgl = WebGL2RenderingContext.prototype
  const locate = webgl.getUniformLocation
  const float = webgl.uniform1f
  const upload = webgl.bufferSubData
  const setMatrix = webgl.uniformMatrix4fv
  const names = new WeakMap()
  const transforms = new WeakSet()
  window.guardianFrames = { blink: 0, hover: 0, sparks: 0, reactionGlow: 0 }
  webgl.getUniformLocation = function (program, name) {
    const location = locate.call(this, program, name)
    if (location && ['blink', 'hover', 'reactionGlow'].includes(name)) names.set(location, name)
    if (location && name === 'modelViewMatrix' && locate.call(this, program, 'blink')) transforms.add(location)
    return location
  }
  webgl.uniformMatrix4fv = function (location, transpose, matrix, ...rest) {
    if (transforms.has(location)) {
      window.guardianFrames.pose = [matrix[13], Math.hypot(matrix[0], matrix[1], matrix[2]), Math.atan2(matrix[1], matrix[0])]
    }
    return setMatrix.call(this, location, transpose, matrix, ...rest)
  }
  webgl.uniform1f = function (location, value) {
    const name = names.get(location)
    if (name === 'reactionGlow' || name === 'hover') window.guardianFrames[name] = value
    if (name === 'blink') window.guardianFrames.blink = Math.max(window.guardianFrames.blink, value)
    return float.call(this, location, value)
  }
  webgl.bufferSubData = function (target, offset, data, ...rest) {
    if (data instanceof Float32Array && data.length === 72) window.guardianFrames.sparks++
    return upload.call(this, target, offset, data, ...rest)
  }
}

async function checkGuardianIdleMotion(page, label) {
  await page.waitForFunction(() => window.guardianFrames.pose)
  const sample = await page.evaluate(() => new Promise((resolve) => {
    const low = [Infinity, Infinity, Infinity]
    const high = [-Infinity, -Infinity, -Infinity]
    const intervals = []
    let start, last
    function frame(now) {
      start ??= now
      if (last !== undefined) intervals.push(now - last)
      last = now
      window.guardianFrames.pose.forEach((value, index) => {
        low[index] = Math.min(low[index], value)
        high[index] = Math.max(high[index], value)
      })
      if (now - start < 6200) requestAnimationFrame(frame)
      else {
        intervals.sort((a, b) => a - b)
        resolve({ travel: high[0] - low[0], breathing: high[1] / low[1] - 1, tilt: high[2] - low[2],
          frameMedianMs: intervals[Math.floor(intervals.length / 2)], frameP95Ms: intervals[Math.floor(intervals.length * 0.95)] })
      }
    }
    requestAnimationFrame(frame)
  }))
  assert.ok(sample.travel > 0.035 && sample.travel < 0.063, `${label} lift: ${sample.travel}`)
  assert.ok(sample.breathing > 0.008 && sample.breathing < 0.012, `${label} breath: ${sample.breathing}`)
  assert.ok(sample.tilt > 0.010 && sample.tilt < 0.019, `${label} tilt: ${sample.tilt}`)
  console.log(`Guardian idle ${label}: ${JSON.stringify(sample)}`)
}

function guardianPickPoint() {
  const perch = guardianPerch(gifts)
  return [perch[0], perch[1] + 1.73 * 0.67, perch[2]]
}

const orbSticker = /\/orb-wink(?:-[\w-]+)?\.svg(?:\?|$)/

test('idle downloads stay silent and share pending resources with early interactions', async () => {
  const browser = await chromium.launch(launch)
  const music = Promise.withResolvers()
  const sprite = Promise.withResolvers()
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop, reducedMotion: 'reduce' })
    await page.addInitScript(probeBellAudio)
    await page.addInitScript(recordOrnamentUploads)
    const requests = []
    const resources = /\.(flac|webp|png)(\?|$)/
    const stickers = []
    page.on('request', request => {
      if (orbSticker.test(request.url())) stickers.push(request.url())
      else if (resources.test(request.url())) requests.push(request.url())
    })
    await page.route(resources, async route => {
      const path = new URL(route.request().url()).pathname
      if (path.includes('quiet-snowfall')) await music.promise
      if (path.endsWith('.webp') && !orbSticker.test(path)) await sprite.promise
      await route.continue()
    })
    const prefetch = page.waitForRequest(/quiet-snowfall.*flac/)
    await page.goto(url)
    await prefetch
    assert.equal(stickers.length, 1)
    assert.equal(requests.length, 1)
    assert.equal(await page.evaluate(() => window.bellAudioProbe().created), 0)
    await enterThroughPrologue(page)
    await page.click('.audio-launch')
    await page.getByRole('switch', { name: 'Background music' }).click()
    await page.locator('.audio-status').waitFor()
    const artwork = page.waitForRequest(/guardian.*svg/)
    music.resolve()
    await artwork
    await page.waitForFunction(() => window.bellAudioProbe().playing.some(sound => sound.kind === 'music'))
    await page.click('.audio-launch')
    await page.focus('.scene')
    for (let n = 0; n < 3; n++) await page.keyboard.press('Shift+s')
    await page.waitForFunction(() => window.readOrnamentFrame().starEmission > 0.3)
    assert.equal(await page.getByRole('dialog').count(), 0)
    const wind = page.waitForRequest(/winter-breeze.*flac/)
    sprite.resolve()
    await page.getByRole('dialog', { name: secretTitle }).waitFor()
    await wind
    assert.equal(requests.length, 4)
    assert.equal(new Set(requests).size, 4)
    assert.equal(stickers.length, 1)
    assert.equal(await page.evaluate(() => window.bellAudioProbe().playing.some(sound => sound.kind === 'wind')), false)
  } finally {
    music.resolve()
    sprite.resolve()
    await browser.close()
  }
})

test('data saver leaves optional downloads to explicit actions', async () => {
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: mobile, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
    const requests = []
    const stickers = []
    page.on('request', request => {
      if (orbSticker.test(request.url())) stickers.push(request.url())
      else if (/\.(flac|webp|png)(\?|$)/.test(request.url())) requests.push(request.url())
    })
    await showScene(page)
    await page.waitForTimeout(1500)
    assert.deepEqual(requests, [])
    assert.equal(stickers.length, 1)
    await page.tap('.audio-launch')
    const music = page.waitForResponse(/quiet-snowfall.*flac/)
    await page.getByRole('switch', { name: 'Background music' }).tap()
    assert.ok((await music).ok())
    assert.equal(requests.length, 1)
    assert.equal(stickers.length, 1)
  } finally {
    await browser.close()
  }
})

test('the hidden star sequence flashes, reveals the reference sprite, and lets the guardian reopen her message', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(recordOrnamentUploads)
    await page.addInitScript(watchGuardianUploads)
    const errors = []
    const requests = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => { if (message.type() === 'error' && /GLSL|Shader|WebGL/.test(message.text())) errors.push(message.text()) })
    page.on('request', (request) => { if (/guardian(?:-[\w-]+)?\.svg(?:\?|$)/i.test(request.url())) requests.push(request.url()) })
    await showScene(page)
    await page.waitForFunction(() => Array.isArray(window.testCameraMatrix))
    const star = await screenPoint(page, starCenter)
    const guardianCenter = await screenPoint(page, guardianPickPoint())
    const crop = { x: guardianCenter.x - 55, y: guardianCenter.y - 28, width: 110, height: 98 }
    const beforeReveal = await page.screenshot({ clip: crop })
    await page.mouse.click(star.x, star.y, { clickCount: 2, delay: 65 })
    assert.equal(await page.evaluate(() => window.guardianFrames.pose), undefined)
    await page.waitForTimeout(STAR_TAP_WINDOW + 100)
    await page.mouse.click(star.x, star.y)
    assert.equal(await page.evaluate(() => window.guardianFrames.pose), undefined)
    await page.mouse.click(690, 240)
    await page.mouse.click(star.x, star.y, { clickCount: 2, delay: 65 })
    assert.equal(await page.evaluate(() => window.guardianFrames.pose), undefined)
    await page.mouse.click(star.x, star.y)
    await page.waitForFunction(() => window.readOrnamentFrame().starEmission > 0.3 && window.guardianFrames.sparks > 2, null, { timeout: 2600 })
    await page.waitForTimeout(1080)
    await page.screenshot({ path: `${output}/v1.3-arrival.png` })

    const card = page.getByRole('dialog', { name: secretTitle })
    await card.waitFor({ timeout: 4400 })
    assert.equal(requests.length, 1)
    assert.equal(await card.locator('#blessing-message').innerText(), secretBody)
    assert.ok(await card.getByText('A little magic, from your Christmas guardian.').isVisible())
    await page.waitForTimeout(340)
    await page.screenshot({ path: `${output}/v1.3-desktop-message.png` })
    await page.keyboard.press('Escape')
    await card.waitFor({ state: 'hidden' })
    assert.ok(await pixelDifference(page, await page.screenshot({ clip: crop }), beforeReveal) > 6, 'the sprite changes the visible pixels above the gift')
    await page.screenshot({ path: `${output}/v2.1a-guardian-desktop.png` })
    await page.waitForFunction(() => window.guardianFrames.blink > 0.7, null, { timeout: 4800 })
    await checkGuardianIdleMotion(page, 'desktop')
    await page.screenshot({ path: `${output}/v2.1a-guardian-desktop-idle.png` })

    const dragon = await screenPoint(page, guardianPickPoint())
    await page.mouse.move(dragon.x, dragon.y)
    await page.waitForFunction(() => window.guardianFrames.hover > 0.6, null, { timeout: 1800 })
    assert.equal(await page.locator('canvas').evaluate((canvas) => canvas.style.cursor), 'pointer')
    const before = await page.evaluate(() => window.testCameraMatrix)
    const idleScale = await page.evaluate(() => window.guardianFrames.pose[1])
    await page.mouse.click(dragon.x, dragon.y)
    await card.waitFor({ timeout: 1600 })
    assert.ok(guardianGreetings.includes(await card.locator('#blessing-message').innerText()))
    await page.waitForFunction((scale) => window.guardianFrames.reactionGlow > 0.19 && window.guardianFrames.pose[1] > scale * 1.018, idleScale)
    await page.screenshot({ path: `${output}/v2.1b-greeting-desktop.png` })
    assert.deepEqual(await page.evaluate(() => window.testCameraMatrix), before)
    await page.getByRole('button', { name: 'Close blessing' }).click()
    await card.waitFor({ state: 'hidden' })
    const view = await page.evaluate(() => window.testCameraMatrix)
    await drag(page, [dragon.x, dragon.y], [dragon.x + 160, dragon.y])
    await page.waitForFunction((before) => Math.abs(window.testCameraMatrix[2] - before[2]) > 0.04, view)
    await page.waitForFunction(() => window.guardianFrames.hover < 0.03 && window.guardianFrames.reactionGlow === 0)
    assert.equal(await card.count(), 0)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})

test('three phone taps unlock the guardian, with a still pose in reduced motion and a gentle idle otherwise', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: mobile, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' })
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(recordOrnamentUploads)
    await page.addInitScript(watchGuardianUploads)
    await page.addInitScript(probeBellAudio)
    await showScene(page)
    await page.waitForFunction(() => Array.isArray(window.testCameraMatrix))
    const star = await screenPoint(page, starCenter)
    for (let index = 0; index < 3; index++) await page.touchscreen.tap(star.x, star.y)
    const card = page.getByRole('dialog', { name: secretTitle })
    await card.waitFor({ timeout: 4200 })
    const bounds = await card.boundingBox()
    assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height < mobile.height * 0.52)
    assert.equal(await page.evaluate(() => window.guardianFrames.sparks), 0)
    await page.screenshot({ path: `${output}/v1.3-mobile-message.png`, scale: 'css' })
    await page.setViewportSize({ width: 320, height: 568 })
    assert.ok(await card.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth), 'the message fits a 320px phone')
    await page.setViewportSize(mobile)
    await page.getByRole('button', { name: 'Close blessing' }).tap()
    await page.waitForFunction(() => window.innerWidth === 390)
    const stillStar = await screenPoint(page, starCenter)
    for (let index = 0; index < 3; index++) await page.touchscreen.tap(stillStar.x, stillStar.y)
    assert.equal(await card.count(), 0, 'the same star sequence does not replay the entrance')
    const dragon = await screenPoint(page, guardianPickPoint())
    await page.touchscreen.tap(dragon.x, dragon.y)
    await card.waitFor({ timeout: 1600 })
    await page.getByRole('button', { name: 'Close blessing' }).tap()
    await card.waitFor({ state: 'hidden' })
    const still = await page.evaluate(() => window.guardianFrames.pose)
    await page.waitForTimeout(220)
    assert.ok(still)
    assert.deepEqual(await page.evaluate(() => window.guardianFrames.pose), still)
    assert.equal(await page.evaluate(() => window.guardianFrames.blink), 0)
    assert.equal(await page.evaluate(() => window.guardianFrames.reactionGlow), 0)

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await checkGuardianIdleMotion(page, 'phone')
    await page.waitForFunction(() => window.guardianFrames.blink > 0.7, null, { timeout: 2200 })
    await page.screenshot({ path: `${output}/v2.1a-guardian-phone-idle.png`, scale: 'css' })
    const bell = await frontBellPoint(page)
    await page.touchscreen.tap(bell.x, bell.y)
    await page.waitForFunction(() => window.bellAudioProbe().pitches.length === 1 && window.guardianFrames.reactionGlow < -0.37, null, { timeout: 2200 })
    await page.screenshot({ path: `${output}/v2.1b-surprised-phone.png`, scale: 'css' })
    await page.waitForFunction(() => window.guardianFrames.reactionGlow === 0)
    const gift = await screenPoint(page, giftCenter(4))
    await page.touchscreen.tap(gift.x, gift.y)
    await page.waitForFunction(() => window.guardianFrames.reactionGlow > 0.4 && window.guardianFrames.pose[2] < -0.04, null, { timeout: 2000 })
    await page.screenshot({ path: `${output}/v2.1b-happy-phone.png`, scale: 'css' })
    const giftCard = page.getByRole('dialog', { name: 'Dreams', exact: true })
    await giftCard.waitFor({ timeout: 2000 })
    await page.getByRole('button', { name: 'Close blessing' }).tap()
    await giftCard.waitFor({ state: 'hidden' })
    const mobileDragon = await screenPoint(page, guardianPickPoint())
    await page.touchscreen.tap(mobileDragon.x, mobileDragon.y)
    await card.waitFor({ timeout: 1600 })
    await page.waitForFunction(() => window.guardianFrames.reactionGlow > 0.19, null, { timeout: 1200 })
    await page.screenshot({ path: `${output}/v2.1b-greeting-phone.png`, scale: 'css' })
  } finally {
    await browser.close()
  }
})

function giftCenter(index) {
  const { x, z, h } = gifts[index]
  return [x, h * 0.58 + 0.015, z]
}

function observeGiftParticles() {
  const webgl = WebGL2RenderingContext.prototype
  const upload = webgl.bufferSubData
  window.giftSparkUploads = 0
  webgl.bufferSubData = function (target, offset, data, ...rest) {
    if (data instanceof Float32Array && data.length === 54) window.giftSparkUploads++
    return upload.call(this, target, offset, data, ...rest)
  }
}

async function signaturePosition(card) {
  const image = card.getByRole('img', { name: 'Christmas Wonderland', exact: true })
  await image.evaluate(async img => {
    await img.decode()
    await document.fonts.ready
    await Promise.all(img.closest('dialog').getAnimations().map(animation => animation.finished))
  })
  return card.evaluate(dialog => {
    const image = dialog.querySelector('.gift-card-signature').getBoundingClientRect()
    const box = dialog.getBoundingClientRect()
    const copy = dialog.querySelector('.gift-card-copy:not([inert])').getBoundingClientRect()
    const languages = dialog.querySelector('.language-control').getBoundingClientRect()
    return { top: image.top, centered: Math.abs(image.left + image.width / 2 - box.left - box.width / 2) < 1,
      inOrder: copy.bottom <= image.top && image.bottom <= languages.top,
      overflow: dialog.scrollHeight - dialog.clientHeight }
  })
}

test('all eight gifts keep their own poem across three languages, reopen, and return focus', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(observeGiftParticles)
    await showScene(page)
    const cameraStart = await page.evaluate(() => window.testCameraMatrix)
    const first = await screenPoint(page, giftCenter(0))
    await page.mouse.move(first.x, first.y)
    await page.waitForFunction(() => document.querySelector('canvas').style.cursor === 'pointer')
    await page.mouse.down()
    await page.mouse.move(first.x + 2, first.y + 2)
    await page.mouse.up()
    assert.deepEqual(await page.evaluate(() => window.testCameraMatrix), cameraStart)
    assert.equal(await page.getByRole('dialog').count(), 0, 'the lid opens before the blessing appears')
    await page.waitForFunction(() => window.giftSparkUploads > 3)
    await page.waitForTimeout(330)
    await page.screenshot({ path: `${output}/v1.2-gift-opening.png` })

    const card = page.getByRole('dialog')
    const firstPoem = 'Even the longest night cannot dim a single star.'
    await card.waitFor({ timeout: 3000 })
    await page.getByRole('button', { name: 'Close blessing' }).focus()
    await page.waitForTimeout(320)
    await page.screenshot({ path: `${output}/v2.2.2-poem-en.png` })
    assert.equal(await card.locator('#blessing-message').innerText(), firstPoem)
    const other = await screenPoint(page, giftCenter(2))
    await page.mouse.click(other.x, other.y)
    assert.equal(await card.count(), 1)
    assert.equal(await card.locator('#blessing-message').innerText(), firstPoem)
    async function checkPoem(index) {
      const { giftId } = gifts[index]
      const node = await card.elementHandle()
      const initial = await signaturePosition(card)
      for (const [locale, language] of [['zh-CN', '简体中文'], ['zh-HK', '繁體中文'], ['en', 'English']]) {
        await card.getByRole('button', { name: language }).click()
        const poem = translations[locale].blessing.gifts[giftId]
        assert.equal(await card.getAttribute('data-gift-id'), giftId)
        assert.ok(await node.evaluate((element) => element.open && element === document.querySelector('dialog')))
        assert.ok(await card.getByRole('heading', { name: poem.title, exact: true }).isVisible())
        const ornament = card.locator('.blessing-card__ornament')
        assert.equal((await ornament.textContent()).trim(), '')
        assert.ok(await ornament.locator('i').isVisible())
        if (locale !== 'en') {
          assert.equal(poem.message.split('\n').length, 2)
          assert.doesNotMatch(poem.message, /[，。！？；：]$/mu)
          assert.equal(await card.locator('#blessing-message').evaluate(el =>
            Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight))), 2)
        }
        assert.equal(await card.locator('#blessing-message').textContent(), poem.message)
        const position = await signaturePosition(card)
        assert.ok(position.centered && position.inOrder && position.overflow <= 1)
        assert.ok(Math.abs(position.top - initial.top) < 1, `Gift ${index + 1} moved in ${locale}`)
        if (index === 5) {
          await page.evaluate(() => document.fonts.ready)
          await page.screenshot({ path: `${output}/v3.0b-1-poem-${locale}.png` })
        }
      }
    }
    await checkPoem(0)
    await page.keyboard.press('Escape')
    await card.waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('scene')), true)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForTimeout(120)

    for (const index of [1, 2, 3, 4, 5, 6, 7]) {
      if (index === 5) await setCameraView(page, 'Back')
      const position = await screenPoint(page, giftCenter(index))
      await page.mouse.click(position.x, position.y)
      await card.waitFor({ timeout: 1500 }).catch(() => { throw new Error(`Gift ${index + 1} did not open at (${position.x}, ${position.y})`) })
      await checkPoem(index)
      await page.getByRole('button', { name: 'Close blessing' }).click()
      await card.waitFor({ state: 'hidden' })
      await page.waitForTimeout(90)
    }

    await setCameraView(page, 'Front')
    const dragStart = await screenPoint(page, giftCenter(0))
    await page.mouse.move(dragStart.x, dragStart.y)
    await page.mouse.down()
    await page.mouse.move(dragStart.x + 120, dragStart.y - 16, { steps: 5 })
    await page.mouse.move(dragStart.x, dragStart.y, { steps: 5 })
    await page.mouse.up()
    assert.equal(await card.count(), 0, 'returning to a gift after a drag does not open it')
    await page.getByRole('region', { name: 'Interactive view of the Christmas tree' }).press('g')
    await card.waitFor({ timeout: 1500 })
    assert.equal(await card.getAttribute('data-gift-id'), 'starlight')
    assert.equal(await card.locator('#blessing-message').textContent(), firstPoem)
    assert.equal(await page.getByRole('button', { name: 'Close blessing' }).evaluate((button) => document.activeElement === button), true)
  } finally {
    await browser.close()
  }
})

test('immersive viewing keeps the scene, sound, camera and object interactions live', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(recordOrnamentUploads)
    await page.addInitScript(probeBellAudio)
    await showScene(page)
    const scene = page.getByRole('region', { name: 'Interactive view of the Christmas tree' })
    const viewToggle = page.getByRole('button', { name: 'Immersive view' })
    const sound = page.getByRole('button', { name: 'Sound settings' })
    await sound.click()
    await page.getByRole('switch', { name: 'Background music' }).click()
    await page.getByRole('switch', { name: 'Winter wind' }).click()
    await page.waitForFunction(() => window.bellAudioProbe().playing.filter(({ loop }) => loop).length === 2)
    await sound.click()
    const canvas = await page.locator('canvas').elementHandle()
    const front = await page.evaluate(() => window.testCameraMatrix)
    await viewToggle.click()
    assert.equal(await viewToggle.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('.greeting,.view-tools,.prologue-replay').count(), 0)
    assert.deepEqual(await page.evaluate(() => window.testCameraMatrix), front)
    assert.ok(await canvas.evaluate((element) => element === document.querySelector('canvas')))
    await page.screenshot({ path: `${output}/v3.0b-1-immersive-desktop.png` })

    const beforeDrag = (await cameraAngles(page)).theta
    await drag(page, [990, 440], [850, 440])
    await page.waitForFunction((theta) => Math.abs(Math.atan2(window.testCameraMatrix[2], window.testCameraMatrix[10]) - theta) > 0.25, beforeDrag)
    const beforeZoom = await page.evaluate(() => window.testCameraMatrix[14])
    await page.mouse.wheel(0, -430)
    await page.waitForFunction((depth) => Math.abs(window.testCameraMatrix[14] - depth) > 0.25, beforeZoom)
    await scene.press('Home')
    await page.waitForFunction((matrix) => window.testCameraMatrix.every((value, index) => Math.abs(value - matrix[index]) < 0.0001), front)

    const gift = await screenPoint(page, giftCenter(0))
    await page.mouse.click(gift.x, gift.y)
    await page.getByRole('dialog', { name: 'Starlight' }).waitFor()
    await page.getByRole('button', { name: 'Close blessing' }).click()
    const bell = await frontBellPoint(page)
    await page.mouse.click(bell.x, bell.y)
    await page.waitForFunction(() => window.bellAudioProbe().pitches.length === 1)
    for (let tap = 0; tap < 3; tap++) await scene.press('Shift+s')
    const guardian = page.getByRole('dialog', { name: secretTitle })
    await guardian.waitFor()
    await page.getByRole('button', { name: 'Close blessing' }).click()
    await scene.press('Shift+d')
    await guardian.waitFor()
    await page.getByRole('button', { name: 'Close blessing' }).click()
    const audio = await page.evaluate(() => window.bellAudioProbe())
    assert.equal(audio.created, 1)
    for (const loop of ['music', 'wind']) assert.equal(audio.starts.filter(({ kind }) => kind === loop).length, 1)

    await page.getByRole('button', { name: '繁體中文' }).click()
    assert.equal(await page.locator('html').getAttribute('lang'), 'zh-HK')
    await page.reload()
    const translatedToggle = page.getByRole('button', { name: '沉浸觀賞模式' })
    await translatedToggle.waitFor()
    assert.equal(await translatedToggle.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('.greeting,.view-tools,.prologue-replay').count(), 0)
    await translatedToggle.press('Space')
    assert.equal(await translatedToggle.getAttribute('aria-pressed'), 'false')
    await page.getByRole('heading', { name: '聖誕快樂' }).waitFor()
    await page.getByRole('button', { name: '正面', exact: true }).waitFor()
    await page.getByRole('button', { name: '重播序幕' }).waitFor()
  } finally {
    await browser.close()
  }
})

test('narrow phones fit replay and immersive controls and keep touch orbit available', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const phone = await browser.newPage({ locale: 'en-US', viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    await phone.addInitScript(recordCameraMatrix)
    await showScene(phone)
    const replay = await phone.getByRole('button', { name: 'Replay prologue' }).boundingBox()
    const settings = await phone.locator('.scene-settings').boundingBox()
    assert.ok(replay.x + replay.width < settings.x && settings.x + settings.width <= 320)
    const toggle = phone.getByRole('button', { name: 'Immersive view' })
    const hit = await toggle.boundingBox()
    assert.ok(hit.width >= 44 && hit.height >= 44)
    const cdp = await phone.context().newCDPSession(phone)
    async function tap(control) {
      const box = await control.boundingBox()
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 13 }] })
      await phone.waitForTimeout(55)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await tap(toggle)
    await phone.waitForFunction(() => document.querySelector('.immersive-toggle')?.getAttribute('aria-pressed') === 'true')
    const before = await cameraAngles(phone)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 210, y: 310, id: 17 }] })
    for (const x of [190, 170, 150, 130]) {
      await phone.waitForTimeout(40)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: 313, id: 17 }] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await phone.waitForFunction((angle) => Math.abs(Math.atan2(window.testCameraMatrix[2], window.testCameraMatrix[10]) - angle) > 0.15, before.theta)
    await phone.screenshot({ path: `${output}/v3.0b-1-immersive-phone.png` })
    // Keep taps and the swipe on one simulated touchscreen, with time to lift between gestures.
    await phone.waitForTimeout(240)
    await tap(toggle)
    const front = phone.getByRole('button', { name: 'Front', exact: true })
    await front.waitFor({ timeout: 2500 })
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
    await tap(front)
    await cdp.detach()
    const scene = phone.getByRole('region', { name: 'Interactive view of the Christmas tree' })
    await scene.press('g')
    await phone.getByRole('dialog', { name: 'Starlight' }).waitFor()
    const card = phone.getByRole('dialog')
    await card.getByRole('button', { name: '繁體中文' }).tap()
    await card.getByRole('heading', { name: '星光', exact: true }).waitFor()
    const bounds = await card.boundingBox()
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 320 && bounds.y >= 0 && bounds.y + bounds.height <= 568)
    await phone.screenshot({ path: `${output}/v3.0b-1-poem-phone.png` })
  } finally {
    await browser.close()
  }
})

test('desktop renders, animates the snowfall, and supports orbit, zoom, and reset', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(watchMotionUploads)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    const origin = new URL(url).origin
    await page.route(/^https?:/, (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'))
    page.on('console', (message) => {
      const source = message.location().url
      if (message.type() === 'error' && (!source.startsWith('http') || new URL(source).origin === origin)) errors.push(message.text())
    })
    await showScene(page)

    const snowfallArea = { x: 30, y: 30, width: 610, height: 745 }
    await page.waitForTimeout(350)
    const snow = await page.screenshot({ clip: snowfallArea })
    await page.waitForTimeout(850)
    assert.ok(!(await page.screenshot({ clip: snowfallArea })).equals(snow), 'snowfall changes pixels away from the tree')
    await page.screenshot({ path: `${output}/v1.1-front.png` })

    const hardware = await page.locator('canvas').evaluate((canvas) => {
      const gl = canvas.getContext('webgl2')
      const info = gl?.getExtension('WEBGL_debug_renderer_info')
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER)
    })
    console.log(`WebGL: ${hardware}`)
    const frames = await page.evaluate(() => new Promise((resolve) => {
      const times = []
      function capture(time) {
        times.push(time)
        if (times.length < 30) requestAnimationFrame(capture)
        else {
          const deltas = times.slice(1).map((time, index) => time - times[index]).sort((a, b) => a - b)
          resolve({ medianMs: deltas[14], meanMs: (times.at(-1) - times[0]) / deltas.length })
        }
      }
      requestAnimationFrame(capture)
    }))
    console.log(`Desktop animation-frame intervals: ${JSON.stringify(frames)}`)

    const canvasArea = { x: 725, y: 105, width: 355, height: 590 }
    const initial = await page.screenshot({ clip: canvasArea })
    const initialCamera = await page.evaluate(() => window.testCameraMatrix)
    await page.mouse.move(1050, 430)
    await page.mouse.down()
    await page.mouse.move(830, 469, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(260)
    const orbited = await page.screenshot({ clip: canvasArea })
    assert.ok(await pixelDifference(page, orbited, initial) > 1.0, 'mouse drag changes the view')
    await page.mouse.wheel(0, -550)
    await page.waitForTimeout(160)
    assert.ok(await pixelDifference(page, await page.screenshot({ clip: canvasArea }), orbited) > 1.0, 'mouse wheel changes the view')
    await page.getByRole('button', { name: 'Front' }).click()
    await page.waitForFunction((expected) => window.testCameraMatrix?.every((value, index) => Math.abs(value - expected[index]) < 0.0001), initialCamera)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForFunction(() => new Promise((resolve) => {
      const before = { ...window.motionUploads }
      setTimeout(() => resolve(before.snow > 0 && before.lamps > 0 && before.snow === window.motionUploads.snow && before.lamps === window.motionUploads.lamps), 140)
    }))
    const frozen = await page.evaluate(() => ({ ...window.motionUploads }))
    const still = await page.screenshot({ clip: canvasArea })
    assert.ok(await pixelDifference(page, await page.screenshot({ clip: canvasArea }), still) < 0.06, 'reduced motion freezes the animated scene')
    assert.deepEqual(await page.evaluate(() => window.motionUploads), frozen, 'environment and lamp animation stop writing to WebGL')
    const view = page.getByRole('region', { name: 'Interactive view of the Christmas tree' })
    await view.press('ArrowLeft')
    assert.ok(await pixelDifference(page, await page.screenshot({ clip: canvasArea }), still) > 1.0, 'arrow key changes the view')
    await view.press('Home')
    assert.ok(await pixelDifference(page, await page.screenshot({ clip: canvasArea }), still) < 0.25, 'Home restores the initial view')
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})

test('the winter sky animates, a brief gust passes, and one meteor crosses after a quiet interval', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(watchMotionUploads)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
    await showScene(page)
    await page.waitForFunction(() => window.weatherUniforms.auroraSeconds > 0.5)
    await page.screenshot({ path: `${output}/v2.0.1-startup.png` })
    const upperSky = { x: 130, y: 24, width: 525, height: 190 }
    const first = await page.screenshot({ clip: upperSky })
    // The opening already advances the sky clock. Measure drift from the first capture.
    const capturedAt = await page.evaluate(() => window.weatherUniforms.auroraSeconds)
    await page.waitForFunction(start => window.weatherUniforms.auroraSeconds > start + 3.1, capturedAt)
    const weather = await page.evaluate(() => window.weatherUniforms)
    assert.equal(weather.auroraDetail, 1)
    for (const key of ['auroraSeconds', 'mistSeconds', 'orbitSeconds']) assert.ok(weather[key] > 3.5, key)
    assert.ok(await pixelDifference(page, first, await page.screenshot({ clip: upperSky })) > 1.0, 'the visible northern lights drift')
    assert.equal(weather.gust, 0)
    assert.equal(weather.meteorAlpha, undefined, 'the sky stays quiet at startup')

    await page.waitForFunction(() => window.weatherUniforms.orbitSeconds > 10.6)
    await page.screenshot({ path: `${output}/v2.0.1-motion.png` })

    await Promise.all([
      page.waitForFunction(() => window.weatherUniforms.gust > 0.45, null, { timeout: 26000 }),
      (async () => {
        await page.waitForFunction(() => window.weatherUniforms.meteorAlpha > 0.35, null, { timeout: 35000 })
        const onset = await page.evaluate(() => window.weatherUniforms.auroraSeconds)
        // The first attempt can be deferred until the full trail clears the tree and title.
        assert.ok(onset >= 13, `first meteor arrived too early at ${onset}s`)
        await page.screenshot({ path: `${output}/v2.0.1-meteor.png` })
        await page.waitForFunction((start) => window.weatherUniforms.auroraSeconds > start + 1.1, onset, { timeout: 5000 })
        const draws = await page.evaluate(() => window.motionUploads.meteor)
        await page.waitForTimeout(1250)
        assert.equal(await page.evaluate(() => window.motionUploads.meteor), draws, 'the streak stops drawing after its short pass')
      })(),
    ])
    await page.waitForFunction(() => window.weatherUniforms.gust === 0 && window.weatherUniforms.snowSeconds > 18.7)
    assert.deepEqual(errors, [])

    const phone = await browser.newPage({ locale: 'en-US', viewport: mobile, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    await phone.addInitScript(watchMotionUploads)
    await showScene(phone)
    await phone.waitForFunction(() => window.weatherUniforms.snowSeconds === 0)
    const quiet = await phone.evaluate(() => window.weatherUniforms)
    assert.equal(quiet.auroraDetail, 0)
    assert.equal(quiet.auroraSeconds, 0)
    assert.equal(quiet.orbitSeconds, 0)
    assert.equal(quiet.meteorAlpha, undefined)
  } finally {
    await browser.close()
  }
})

async function cameraAngles(page) {
  return page.evaluate(() => {
    const matrix = window.testCameraMatrix
    return { theta: Math.atan2(matrix[2], matrix[10]), phi: Math.acos(matrix[6]) }
  })
}

async function drag(page, from, to) {
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...to, { steps: 8 })
  await page.mouse.up()
}

test('the camera completes a full orbit and smoothly switches or interrupts all five presets', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(recordCameraMatrix)
    await showScene(page)
    const start = await cameraAngles(page)
    let azimuth = start.theta
    for (let swipe = 0; swipe < 6; swipe++) {
      await drag(page, [1100, 420], [590, 420])
      await page.waitForTimeout(190)
      azimuth = shortestAzimuth(azimuth, (await cameraAngles(page)).theta)
    }
    assert.ok(Math.abs(azimuth - start.theta) > Math.PI * 2, `continuous horizontal rotation reached ${azimuth - start.theta} radians`)
    assert.ok(Math.abs((await cameraAngles(page)).phi - start.phi) < 0.001)

    await drag(page, [990, 660], [990, 360])
    await page.waitForTimeout(430)
    const lowView = await cameraAngles(page)
    assert.ok(lowView.phi > Math.PI / 2 && lowView.phi <= polarLimit(cameraFraming(desktop.width, desktop.height).maxDistance) + 0.0001)

    for (const name of ['Left', 'Back', 'Right', 'Top', 'Front']) {
      const expected = presetAngles(name)
      const controlledView = page.getByRole('button', { name, exact: true })
      const result = await controlledView.evaluate((button, goal) => new Promise((resolve) => {
        const start = performance.now()
        button.click()
        function sample(now) {
          const matrix = window.testCameraMatrix
          const theta = Math.atan2(matrix[2], matrix[10]) - goal.theta
          const atGoal = Math.abs(Math.atan2(Math.sin(theta), Math.cos(theta))) < 0.0002 && Math.abs(Math.acos(matrix[6]) - goal.phi) < 0.0002
          if (atGoal || now - start > 2_500) resolve({ atGoal, elapsed: now - start })
          else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      }), expected)
      assert.ok(result.atGoal && result.elapsed >= 800 && result.elapsed <= 1_200, `${name} transition took ${result.elapsed.toFixed(1)} ms`)
      assert.equal(await controlledView.getAttribute('aria-pressed'), 'true')
      if (name !== 'Front') await page.screenshot({ path: `${output}/v1.1-${name.toLowerCase()}.png` })
    }

    const back = page.getByRole('button', { name: 'Back', exact: true })
    await back.click()
    await page.waitForTimeout(240)
    await drag(page, [730, 440], [930, 440])
    await page.waitForTimeout(850)
    assert.equal(await back.getAttribute('aria-pressed'), 'false')
    const interrupted = (await cameraAngles(page)).theta
    assert.ok(Math.abs(shortestAzimuth(interrupted, presetAngles('Back').theta) - interrupted) > 0.3)
  } finally {
    await browser.close()
  }
})

function recordOrnamentUploads() {
  const webgl = WebGL2RenderingContext.prototype
  const buffers = new Map()
  const emissionLocations = new WeakSet()
  const groups = { 944: 'baubles', 112: 'bells', 516: 'lamps', 12: 'stars' }
  let currentBuffer
  let starEmission = 0
  const bind = webgl.bindBuffer
  const write = webgl.bufferSubData
  const locate = webgl.getUniformLocation
  const setRGB = webgl.uniform3f

  webgl.bindBuffer = function (target, buffer) {
    if (target === this.ARRAY_BUFFER) currentBuffer = buffer
    return bind.call(this, target, buffer)
  }
  webgl.bufferSubData = function (target, offset, data, ...rest) {
    if (target === this.ARRAY_BUFFER && data instanceof Float32Array && groups[data.length]) {
      buffers.set(currentBuffer, data.slice())
    }
    return write.call(this, target, offset, data, ...rest)
  }
  webgl.getUniformLocation = function (program, name) {
    const location = locate.call(this, program, name)
    if (location && name === 'emissive') emissionLocations.add(location)
    return location
  }
  webgl.uniform3f = function (location, r, g, b) {
    // Only the topper uses this deep-gold emissive tint. Ignore the white studio lights.
    if (emissionLocations.has(location) && r > g * 2 && g > b * 6) starEmission = r
    return setRGB.call(this, location, r, g, b)
  }

  window.readOrnamentFrame = () => {
    const frame = { starEmission, baubles: [], bells: [], lamps: [], stars: [] }
    for (const value of buffers.values()) frame[groups[value.length]].push(Array.from(value))
    return frame
  }
}

// Only the projection shader has both an art sampler and a time uniform.
function watchOrbTime() {
  const gl = WebGL2RenderingContext.prototype
  const locate = gl.getUniformLocation
  const write = gl.uniform1f
  const times = new WeakSet()
  gl.getUniformLocation = function (program, name) {
    const location = locate.call(this, program, name)
    if (location && name === 'time' && locate.call(this, program, 'art')) times.add(location)
    return location
  }
  gl.uniform1f = function (location, value) {
    if (times.has(location)) window.orbTime = value
    return write.call(this, location, value)
  }
}

async function orbLuminance(page, center, phase) {
  await page.waitForFunction(sign => sign * Math.sin(window.orbTime * .94) > .97, phase, { timeout: 8500 })
  const pixels = await page.screenshot({ clip: { x: center.x - 15, y: center.y - 15, width: 30, height: 30 } })
  return page.evaluate(async png => {
    const bitmap = await createImageBitmap(await fetch('data:image/png;base64,' + png).then(r => r.blob()))
    const ctx = new OffscreenCanvas(30, 30).getContext('2d')
    ctx.drawImage(bitmap, 0, 0, 30, 30)
    bitmap.close()
    const data = ctx.getImageData(0, 0, 30, 30).data
    let sum = 0
    for (let i = 0; i < data.length; i += 4) {
      sum += .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]
    }
    return sum / (30 * 30 * 255)
  }, pixels.toString('base64'))
}

test('rendered ornaments move at their attachments and deliver staggered highlights', async () => {
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(recordOrnamentUploads)
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(watchOrbTime)
    await showScene(page)
    await page.waitForFunction(() => window.readOrnamentFrame().lamps.length > 0)
    const first = await page.evaluate(() => window.readOrnamentFrame())
    await page.waitForTimeout(525)
    const second = await page.evaluate(() => window.readOrnamentFrame())

    const [body, cap] = second.baubles
    const [previousBody, previousCap] = first.baubles
    assert.notDeepEqual(body, previousBody)
    for (let offset = 0; offset < cap.length; offset += 16) {
      for (let axis = 12; axis <= 14; axis++) {
        assert.ok(Math.abs(cap[offset + axis] - previousCap[offset + axis]) < 0.00001)
      }
    }
    const [shell, clapper] = second.bells
    assert.notDeepEqual(shell, first.bells[0])
    assert.deepEqual(shell, clapper)
    const ratios = second.lamps[0].filter((_, index) => index % 3 === 0)
      .map((value, index) => value / first.lamps[0][index * 3])
    assert.ok(Math.max(...ratios) - Math.min(...ratios) > 0.01)
    assert.ok(first.starEmission > 0 && second.starEmission > 0)
    const center = await screenPoint(page, starCenter)
    const bright = await orbLuminance(page, center, 1)
    const dim = await orbLuminance(page, center, -1)
    assert.ok(bright - dim > .0001, JSON.stringify({ bright, dim }))

    await page.waitForFunction(() => window.readOrnamentFrame().stars[0]?.some((brightness) => brightness > 1.2), null, { timeout: 8_000 })
    await page.waitForFunction(() => window.readOrnamentFrame().stars[0]?.every((brightness) => brightness <= 1.01), null, { timeout: 1_000 })
  } finally {
    await browser.close()
  }
})

function probeBellAudio() {
  const OriginalContext = window.AudioContext
  const connect = AudioNode.prototype.connect
  const probes = new WeakMap()
  const data = { created: 0, pitches: [], active: 0, maxActive: 0, starts: [], ends: [], maxEffects: 0 }
  const playing = new Map()
  const openingDurations = [[0.38, 'openingStart'], [0.74, 'openingFlight'], [0.88, 'openingArrival'], [0.50, 'openingLamp']]
  let analyser, master, audioContext
  let nextId = 0
  window.AudioContext = class extends OriginalContext {
    constructor(...args) {
      super(...args)
      audioContext = this
      data.created++
      analyser = this.createAnalyser()
      analyser.fftSize = 1024
      connect.call(analyser, this.destination)
      probes.set(this, analyser)
    }
    createBufferSource() {
      const source = super.createBufferSource()
      const start = source.start.bind(source)
      const wire = source.connect.bind(source)
      let gain
      source.connect = (target, ...args) => {
        if (target instanceof GainNode) gain = target.gain
        return wire(target, ...args)
      }
      source.start = (...args) => {
        start(...args)
        const duration = source.buffer.duration
        const opening = openingDurations.find(([seconds]) => Math.abs(duration - seconds) < 0.002)?.[1]
        const kind = source.loop ? (duration > 50 ? 'music' : 'wind') : opening ?? (duration > 1.4 ? 'bell' : duration > 1.15 ? 'arrival' : duration > 0.9 ? 'gift' : 'greeting')
        const event = { id: ++nextId, kind, duration, loop: source.loop, time: this.currentTime, wall: performance.now(), pitch: source.playbackRate.value }
        data.starts.push(event)
        playing.set(event.id, { event, gain })
        data.maxEffects = Math.max(data.maxEffects, [...playing.values()].filter((voice) => !voice.event.loop).length)
        if (kind === 'bell') {
          data.pitches.push(source.playbackRate.value)
          data.active++
          data.maxActive = Math.max(data.maxActive, data.active)
        }
        source.addEventListener('ended', () => {
          data.ends.push(kind)
          playing.delete(event.id)
          if (kind === 'bell') data.active--
        }, { once: true })
      }
      return source
    }
  }
  AudioNode.prototype.connect = function (destination, ...args) {
    const monitor = probes.get(this.context)
    if (monitor && destination === this.context.destination && this instanceof GainNode) master = this.gain
    return connect.call(this, monitor && destination === this.context.destination ? monitor : destination, ...args)
  }
  window.bellAudioProbe = () => {
    if (!analyser) return { ...data, rms: 0, playing: [], time: 0 }
    const samples = new Float32Array(analyser.fftSize)
    analyser.getFloatTimeDomainData(samples)
    return { ...data, playing: [...playing.values()].map(({ event, gain }) => ({ ...event, level: gain?.value })), time: audioContext.currentTime, volume: master?.value,
      rms: Math.sqrt(samples.reduce((sum, value) => sum + value ** 2, 0) / samples.length) }
  }
}

test('ambience is opt-in, channels fade independently, and preferences survive reload without autoplay', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(probeBellAudio)
    await showScene(page)
    const launcher = page.getByRole('button', { name: 'Sound settings' })
    await launcher.click()
    const music = page.getByRole('switch', { name: 'Background music' })
    const wind = page.getByRole('switch', { name: 'Winter wind' })
    const effects = page.getByRole('switch', { name: 'Interaction sounds' })
    assert.equal(await music.getAttribute('aria-checked'), 'false')
    assert.equal(await wind.getAttribute('aria-checked'), 'false')
    assert.equal(await effects.getAttribute('aria-checked'), 'true')
    const openingAudio = await page.evaluate(() => window.bellAudioProbe())
    assert.equal(openingAudio.created, 1)
    assert.ok(openingAudio.starts.length && openingAudio.starts.every(({ kind }) => kind.startsWith('opening')))
    await page.screenshot({ path: `${output}/v2.2-sound-desktop.png` })

    await music.click()
    await page.waitForFunction(() => window.bellAudioProbe().playing.some(({ kind, loop }) => kind === 'music' && loop) && window.bellAudioProbe().rms > 0.009)
    assert.equal(await page.evaluate(() => window.bellAudioProbe().starts.filter(({ kind }) => kind === 'wind').length), 0)
    await wind.click()
    await page.waitForFunction(() => window.bellAudioProbe().playing.filter(({ loop }) => loop).length === 2)
    await music.click()
    await page.waitForFunction(() => window.bellAudioProbe().playing.map(({ kind }) => kind).join() === 'wind' && window.bellAudioProbe().rms > 0.002)
    assert.ok(await page.evaluate(() => window.bellAudioProbe().ends.includes('music')))
    await music.click()
    await page.waitForFunction(() => window.bellAudioProbe().playing.filter(({ loop }) => loop).length === 2)

    const slider = page.getByRole('slider', { name: 'Master volume' })
    await slider.fill('36')
    await page.waitForFunction(() => Math.abs(window.bellAudioProbe().volume - 0.36) < 0.015)
    assert.equal(await slider.getAttribute('aria-valuetext'), '36 percent')
    await page.getByRole('button', { name: 'Mute all' }).click()
    await page.waitForFunction(() => window.bellAudioProbe().playing.length === 0 && window.bellAudioProbe().rms < 0.0005)
    await page.getByRole('button', { name: 'Unmute' }).click()
    await page.waitForFunction(() => window.bellAudioProbe().playing.length === 2)
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForFunction(() => window.bellAudioProbe().playing.length === 0)
    await page.evaluate(() => {
      Reflect.deleteProperty(document, 'hidden')
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForFunction(() => window.bellAudioProbe().playing.length === 2)
    assert.equal(await page.evaluate(() => window.bellAudioProbe().created), 1)
    await effects.click()
    await page.keyboard.press('Escape')
    assert.equal(await launcher.getAttribute('aria-expanded'), 'false')
    assert.ok(await launcher.evaluate((button) => button === document.activeElement))

    await showScene(page)
    assert.equal(await page.evaluate(() => window.bellAudioProbe().created), 0)
    await launcher.click()
    assert.equal(await music.getAttribute('aria-checked'), 'true')
    assert.equal(await wind.getAttribute('aria-checked'), 'true')
    assert.equal(await effects.getAttribute('aria-checked'), 'false')
    assert.equal(await slider.inputValue(), '36')
    assert.equal(await page.evaluate(() => window.bellAudioProbe().starts.length), 0)
    await page.getByRole('button', { name: 'Resume ambience' }).click()
    await page.waitForFunction(() => window.bellAudioProbe().playing.length === 2)
    assert.equal(await page.evaluate(() => window.bellAudioProbe().created), 1)
  } finally {
    await browser.close()
  }
})

test('phone taps play gift, arrival, greeting and bell sounds through one context', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: mobile, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(recordOrnamentUploads)
    await page.addInitScript(probeBellAudio)
    await showScene(page)
    const launcher = page.getByRole('button', { name: 'Sound settings' })
    await launcher.tap()
    const panel = page.getByRole('region', { name: 'Winter soundscape' })
    const bounds = await panel.boundingBox()
    assert.ok(bounds.x > 0 && bounds.x + bounds.width <= mobile.width && bounds.y + bounds.height < mobile.height)
    await page.screenshot({ path: `${output}/v2.2-sound-phone.png`, scale: 'css' })
    await page.touchscreen.tap(170, 501)
    assert.equal(await launcher.getAttribute('aria-expanded'), 'false')
    assert.equal(await page.evaluate(() => window.bellAudioProbe().created), 1)

    const gift = await screenPoint(page, giftCenter(4))
    await page.touchscreen.tap(gift.x, gift.y)
    await page.waitForFunction(() => window.bellAudioProbe().starts.some(({ kind }) => kind === 'gift'))
    const card = page.getByRole('dialog', { name: 'Dreams', exact: true })
    await card.waitFor()
    await page.getByRole('button', { name: 'Close blessing' }).tap()
    const star = await screenPoint(page, starCenter)
    for (let count = 0; count < 3; count++) await page.touchscreen.tap(star.x, star.y)
    await page.waitForFunction(() => window.bellAudioProbe().starts.some(({ kind }) => kind === 'arrival'))
    const secret = page.getByRole('dialog', { name: secretTitle })
    await secret.waitFor()
    await page.getByRole('button', { name: 'Close blessing' }).tap()
    const guardian = await screenPoint(page, guardianPickPoint())
    await page.touchscreen.tap(guardian.x, guardian.y)
    await page.waitForFunction(() => window.bellAudioProbe().starts.some(({ kind }) => kind === 'greeting'))
    await secret.waitFor()
    await page.getByRole('button', { name: 'Close blessing' }).tap()

    const bell = await frontBellPoint(page)
    await page.touchscreen.tap(bell.x, bell.y)
    await page.waitForFunction(() => window.bellAudioProbe().pitches.length === 1)
    const heard = await page.evaluate(() => window.bellAudioProbe())
    assert.deepEqual(heard.starts.map(({ kind }) => kind).filter((kind) => !kind.startsWith('opening')), ['gift', 'arrival', 'greeting', 'bell'])
    assert.equal(heard.created, 1)
    assert.ok(heard.maxEffects <= 3)
    await launcher.tap()
    await page.getByRole('switch', { name: 'Interaction sounds' }).tap()
    await launcher.tap()
    await page.touchscreen.tap(guardian.x, guardian.y)
    await secret.waitFor()
    assert.equal(await page.evaluate(() => window.bellAudioProbe().starts.length), heard.starts.length)
  } finally {
    await browser.close()
  }
})

async function setCameraView(page, name) {
  await page.getByRole('button', { name, exact: true }).click()
  const { width, height } = page.viewportSize()
  const angles = presetAngles(name)
  const depth = -cameraFraming(width, height).distance - LOOK_HEIGHT * Math.cos(angles.phi)
  await page.waitForFunction(({ theta, phi, depth }) => {
    const matrix = window.testCameraMatrix
    const yaw = Math.atan2(matrix[2], matrix[10]) - theta
    return Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))) < 0.001 && Math.abs(Math.acos(matrix[6]) - phi) < 0.001 && Math.abs(matrix[14] - depth) < 0.002
  }, { ...angles, depth })
}

async function bellCenters(page) {
  await page.waitForFunction(() => window.readOrnamentFrame().bells.length === 2)
  const shells = await page.evaluate(() => window.readOrnamentFrame().bells[0])
  return Array.from({ length: shells.length / 16 }, (_, index) => shells.slice(index * 16 + 12, index * 16 + 15))
}

function bellView([x, , z]) {
  const azimuth = Math.atan2(x, z)
  return ['Front', 'Left', 'Back', 'Right'].reduce((best, name) => {
    function distance(view) { return Math.abs(shortestAzimuth(azimuth, presetAngles(view).theta) - azimuth) }
    return distance(name) < distance(best) ? name : best
  })
}

async function frontBellPoint(page) {
  const centers = await bellCenters(page)
  const front = centers.filter((center) => bellView(center) === 'Front').sort((a, b) => b[0] - a[0])[0]
  assert.ok(front, 'the front view has a visible bell')
  return screenPoint(page, front)
}

test('a sounded bell surprises the revealed guardian and a successful gift makes her lean and hop', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(recordOrnamentUploads)
    await page.addInitScript(watchGuardianUploads)
    await page.addInitScript(probeBellAudio)
    await showScene(page)
    const bell = await frontBellPoint(page)
    const star = await screenPoint(page, starCenter)
    await page.mouse.click(star.x, star.y, { clickCount: 3, delay: 45 })
    const secret = page.getByRole('dialog', { name: secretTitle })
    await secret.waitFor({ timeout: 5000 })
    await page.getByRole('button', { name: 'Close blessing' }).click()
    await secret.waitFor({ state: 'hidden' })

    await page.mouse.click(bell.x, bell.y)
    await page.waitForFunction(() => window.bellAudioProbe().pitches.length === 1 &&
      window.guardianFrames.reactionGlow < -0.37 && window.guardianFrames.pose[2] > 0.044, null, { timeout: 2200 })
    await page.screenshot({ path: `${output}/v2.1b-surprised-desktop.png` })
    await page.mouse.click(bell.x, bell.y, { clickCount: 3, delay: 30 })
    await page.waitForFunction(() => window.guardianFrames.reactionGlow === 0, null, { timeout: 1200 })
    assert.equal(await page.getByRole('dialog').count(), 0)

    const gift = await screenPoint(page, giftCenter(4))
    await page.mouse.click(gift.x, gift.y)
    assert.equal(await page.evaluate(() => window.guardianFrames.reactionGlow), 0, 'the guardian waits for the lid to open')
    await page.waitForFunction(() => window.guardianFrames.reactionGlow > 0.4 && window.guardianFrames.pose[2] < -0.044, null, { timeout: 2000 })
    await page.screenshot({ path: `${output}/v2.1b-happy-desktop.png` })
    const giftCard = page.getByRole('dialog', { name: 'Dreams', exact: true })
    await giftCard.waitFor({ timeout: 2000 })
    await page.waitForFunction(() => window.guardianFrames.reactionGlow === 0, null, { timeout: 1200 })
    await page.getByRole('button', { name: 'Close blessing' }).click()
    await giftCard.waitFor({ state: 'hidden' })
  } finally {
    await browser.close()
  }
})

test('all seven bells ring from their visible side, with a real audio signal and bounded retriggering', async () => {
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(recordOrnamentUploads)
    await page.addInitScript(probeBellAudio)
    await showScene(page)
    const centers = await bellCenters(page)
    const initialAudio = await page.evaluate(() => window.bellAudioProbe())
    assert.equal(initialAudio.pitches.length, 0)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    let point
    for (const [index, center] of centers.entries()) {
      await setCameraView(page, bellView(center))
      point = await screenPoint(page, center)
      const startingView = await page.evaluate(() => window.testCameraMatrix)
      await page.mouse.move(point.x, point.y)
      assert.equal(await page.locator('canvas').evaluate((canvas) => canvas.style.cursor), 'pointer', `bell ${index + 1} is pickable at (${point.x}, ${point.y})`)
      await page.mouse.click(point.x, point.y)
      await page.waitForFunction((count) => window.bellAudioProbe().pitches.length === count, index + 1, { timeout: 2000 })
      assert.deepEqual(await page.evaluate(() => window.testCameraMatrix), startingView)
      await page.waitForTimeout(130)
    }

    const seven = await page.evaluate(() => window.bellAudioProbe())
    assert.equal(seven.created, 1)
    assert.equal(new Set(seven.pitches).size, 7)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const before = await page.evaluate(() => window.readOrnamentFrame().bells[0].slice(96, 112))
    for (let click = 0; click < 10; click++) await page.mouse.click(point.x, point.y)
    await page.waitForFunction(() => window.bellAudioProbe().rms > 0.008, null, { timeout: 1000 })
    const after = await page.evaluate(() => window.readOrnamentFrame().bells[0].slice(96, 112))
    assert.notDeepEqual(after, before)
    const burst = await page.evaluate(() => window.bellAudioProbe())
    assert.ok(burst.pitches.length > 7 && burst.pitches.length < 17)
    assert.ok(burst.maxActive <= 2)
    assert.equal(await page.getByRole('dialog').count(), 0)
    await page.waitForFunction(() => window.bellAudioProbe().active === 0 && window.bellAudioProbe().rms < 0.002, null, { timeout: 2200 })
    await page.waitForTimeout(1850)
    const rest = await page.evaluate(() => window.readOrnamentFrame().bells[0].slice(96, 112))
    await page.waitForTimeout(180)
    assert.deepEqual(await page.evaluate(() => window.readOrnamentFrame().bells[0].slice(96, 112)), rest)
  } finally {
    await browser.close()
  }
})

test('phone taps open gifts and ring bells while a pinch over a gift stays a camera gesture', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: mobile, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(recordOrnamentUploads)
    await page.addInitScript(probeBellAudio)
    await showScene(page)
    const centers = await bellCenters(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const gift = await screenPoint(page, giftCenter(0))
    const card = page.getByRole('dialog')
    const beforePinch = await page.evaluate(() => window.testCameraMatrix)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gift] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gift, { x: gift.x + 40, y: gift.y }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: gift.x - 20, y: gift.y }, { x: gift.x + 55, y: gift.y }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForFunction((matrix) => Math.abs(window.testCameraMatrix[14] - matrix[14]) > 0.04, beforePinch, { timeout: 1700 })
    assert.equal(await card.count(), 0)
    await setCameraView(page, 'Front')
    const beforeTap = await page.evaluate(() => window.testCameraMatrix)
    await page.touchscreen.tap(gift.x, gift.y)
    await card.waitFor({ timeout: 2400 })
    const bounds = await card.boundingBox()
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= mobile.width && bounds.y > mobile.height * 0.5)
    const afterTap = await page.evaluate(() => window.testCameraMatrix)
    assert.ok(afterTap.every((value, index) => Math.abs(value - beforeTap[index]) < 0.0001), 'tapping the gift keeps the same camera')
    await page.screenshot({ path: `${output}/v1.2-mobile-card.png`, scale: 'css' })
    await page.getByRole('button', { name: 'Close blessing' }).tap()
    const center = centers[2]
    await setCameraView(page, bellView(center))
    const bell = await screenPoint(page, center)
    await page.touchscreen.tap(bell.x, bell.y)
    await page.waitForFunction(() => window.bellAudioProbe().pitches.length === 1, null, { timeout: 2300 })
  } finally {
    await browser.close()
  }
})

test('phone and tablet layouts render, and touch orbit changes the view', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: mobile, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' })
    await showScene(page)
    assert.ok(await page.getByText('Pinch to zoom', { exact: false }).isVisible())
    const tree = { x: 70, y: 205, width: 250, height: 455 }
    const initial = await page.screenshot({ clip: tree })
    await page.screenshot({ path: `${output}/v1.1-mobile.png`, scale: 'css' })
    await page.getByRole('button', { name: 'Top', exact: true }).tap()
    assert.ok(await pixelDifference(page, await page.screenshot({ clip: tree }), initial) > 1.0)
    await page.screenshot({ path: `${output}/v1.1-mobile-top.png`, scale: 'css' })
    await page.getByRole('button', { name: 'Front' }).tap()
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 240, y: 440 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 152, y: 459 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    const orbited = await page.screenshot({ clip: tree })
    assert.ok(await pixelDifference(page, orbited, initial) > 1.0, 'touch drag changes the view')
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 160, y: 435 }, { x: 233, y: 435 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 130, y: 435 }, { x: 263, y: 435 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    assert.ok(await pixelDifference(page, await page.screenshot({ clip: tree }), orbited) > 1.0, 'touch pinch changes the view')
    await page.getByRole('button', { name: 'Front' }).tap()
    const resetDifference = await pixelDifference(page, await page.screenshot({ clip: tree }), initial)
    assert.ok(resetDifference < 0.25, `touch reset restores the initial view (mean pixel change ${resetDifference})`)

    for (const viewport of [{ width: 320, height: 568 }, { width: 768, height: 1024 }, { width: 844, height: 390 }, { width: 1024, height: 768 }]) {
      await page.setViewportSize(viewport)
      await showScene(page)
      for (const button of await page.getByRole('group', { name: 'Camera views' }).getByRole('button').all()) {
        const bounds = await button.boundingBox()
        assert.ok(bounds && bounds.width >= 44 && bounds.height >= 44)
        assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width)
        assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= viewport.height)
      }
      if (viewport.width === 320) await page.screenshot({ path: `${output}/v1.1-small-phone.png`, scale: 'css' })
    }
  } finally {
    await browser.close()
  }
})

test('language selection translates controls and blessings, persists, and keeps the live scene intact', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'zh-HK', viewport: desktop, reducedMotion: 'reduce' })
    const errors = []
    const remote = []
    const origin = new URL(url).origin
    await page.route('**/*', async (route) => {
      const target = route.request().url()
      // Let the browser parse the preview's original HTML on navigation and
      // reload. Local HTTP filters can inject unrelated third-party scripts.
      // Keep redirects and every subresource visible to the origin check.
      if (target === new URL(url).href && route.request().resourceType() === 'document') {
        const response = await route.fetch({maxRedirects: 0})
        return route.fulfill({response})
      }
      if (target.startsWith(origin + '/')) return route.continue()
      remote.push(target)
      return route.abort()
    })
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => { if (message.type() === 'error' && /GLSL|Shader|WebGL/.test(message.text())) errors.push(message.text()) })
    await page.goto(url)
    await enterThroughPrologue(page)
    await page.getByRole('button', { name: '正面' }).waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'), 'zh-HK')
    assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), '聖誕快樂')
    assert.ok(await page.getByText('一個由微光與奇蹟交織而成的夜晚。', { exact: true }).isVisible())
    assert.ok(await page.getByText('拆開禮物，或敲響鈴鐺', { exact: true }).isVisible())
    assert.equal(await page.getByRole('button', { name: '正面' }).getAttribute('aria-description'), '重設視角')
    const canvas = await page.locator('canvas').elementHandle()
    await page.getByRole('button', { name: '背面' }).click()
    await page.getByRole('button', { name: '聲音設定' }).click()
    assert.ok(await page.getByRole('switch', { name: '冬夜風聲' }).isVisible())
    await page.getByRole('button', { name: '简体中文' }).click()
    assert.ok(await page.getByRole('switch', { name: '交互音效' }).isVisible())
    assert.equal(await page.getByRole('button', { name: '背面' }).getAttribute('aria-pressed'), 'true')
    assert.ok(await canvas.evaluate((element) => element === document.querySelector('canvas')))
    assert.ok(await page.getByText('一个由光与奇迹织成的夜晚。', { exact: true }).isVisible())
    assert.ok(await page.getByText('打开礼物，或敲响铃铛', { exact: true }).isVisible())
    await page.getByRole('button', { name: '正面' }).click()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `${output}/v2.2.2-desktop-zh-CN.png` })
    const scene = page.getByRole('region', { name: '可交互的圣诞树场景' })
    await scene.press('g')
    await page.getByRole('dialog').waitFor()
    assert.equal(await page.locator('#blessing-message').textContent(), '再漫长的夜\n也无法熄灭一颗星')
    await page.getByRole('button', { name: '关闭祝福' }).click()
    await page.reload()
    await page.getByRole('button', { name: '正面' }).waitFor()
    assert.equal(await page.getByRole('button', { name: '简体中文' }).getAttribute('aria-pressed'), 'true')
    await page.getByRole('button', { name: 'English' }).click()
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), christmasTitle)
    assert.ok(await page.getByText('A night woven from wonder and light.', { exact: true }).isVisible())
    await page.screenshot({ path: `${output}/v2.2.2-desktop-en.png` })
    await page.getByRole('button', { name: '繁體中文' }).click()
    const traditionalScene = page.getByRole('region', { name: '可互動的聖誕樹場景' })
    for (let tap = 0; tap < 3; tap++) await traditionalScene.press('Shift+s')
    await page.getByRole('dialog', { name: '聖誕密語' }).waitFor()
    assert.equal(await page.locator('#blessing-message').textContent(), '雪與星光相遇之處，\n有一隻小龍，靜靜守候')
    assert.ok(await page.getByText('一點小小的魔法，送給今夜的你', { exact: true }).isVisible())
    await page.getByRole('button', { name: '關閉祝福' }).click()
    await traditionalScene.press('Shift+d')
    await page.getByRole('dialog', { name: '聖誕密語' }).waitFor()
    assert.ok(translations['zh-HK'].blessing.greetings.includes(await page.locator('#blessing-message').textContent()))
    await page.getByRole('button', { name: '關閉祝福' }).click()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `${output}/v2.2.2-desktop-zh-HK-guardian.png` })
    assert.deepEqual(errors, [])
    assert.deepEqual(remote, [])

    const phone = await browser.newPage({ locale: 'en-US', viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    await showScene(phone)
    for (const [language, locale, settings, title] of [
      ['简体中文', 'zh-CN', '声音设置', '冬夜声景'],
      ['繁體中文', 'zh-HK', '聲音設定', '冬夜聲景'],
      ['English', 'en', 'Sound settings', 'Winter soundscape'],
    ]) {
      await phone.getByRole('button', { name: language }).tap()
      assert.equal(await phone.locator('html').getAttribute('lang'), locale)
      const controls = await phone.locator('.scene-settings').boundingBox()
      const heading = await phone.locator('.greeting h1').boundingBox()
      assert.ok(controls.y + controls.height <= heading.y && controls.x + controls.width <= 320)
      await phone.getByRole('button', { name: settings }).tap()
      await phone.getByRole('heading', { name: title }).waitFor()
      const panel = await phone.locator('.audio-panel').boundingBox()
      assert.ok(panel.x >= 0 && panel.x + panel.width <= 320 && panel.y + panel.height <= 568)
      await phone.evaluate(() => document.fonts.ready)
      await phone.screenshot({ path: `${output}/v2.2.2-phone-${locale}-audio.png` })
      await phone.getByRole('button', { name: settings }).tap()
    }
  } finally {
    await browser.close()
  }
})

test('the page presents readable recovery guidance with WebGL disabled', async () => {
  const browser = await chromium.launch({ ...launch, args: ['--disable-webgl'] })
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: mobile })
    await page.goto(url)
    await enterThroughPrologue(page)
    await page.getByText('The 3D scene is unavailable').waitFor()
    assert.ok(await page.getByText(/WebGL 2 and hardware acceleration/).isVisible())
    assert.equal(await page.getByRole('group', { name: 'Camera views' }).count(), 0)
  } finally {
    await browser.close()
  }
})

test('the prologue waits for a gesture, translates, and stays visible while a skipped scene loads', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  const loadScene = Promise.withResolvers()
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(probeBellAudio)
    await page.route(/\/(?:assets\/WinterCanvas-|src\/scene\/WinterCanvas\.tsx)/, async (route) => {
      await loadScene.promise
      await route.continue()
    })
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    const prologue = page.locator('.prologue')
    await prologue.getByRole('heading', { name: 'Christmas Wonderland', exact: true }).waitFor()
    assert.equal(await prologue.getAttribute('data-phase'), 'waiting')
    assert.equal(await page.getByRole('group', { name: 'Camera views' }).count(), 0)
    assert.equal(await page.getByRole('heading', { name: christmasTitle, exact: true }).count(), 0)
    assert.equal(await page.evaluate(() => window.bellAudioProbe().created), 0)
    assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), prologueKey), null)
    await page.evaluate(async () => { await document.fonts.ready })
    await page.screenshot({ path: `${output}/v3.0a-1.1-prologue-en.png` })
    for (const selector of ['.prologue__glimmer', '.prologue__snow i', '.prologue__mist']) {
      const transform = await prologue.locator(selector).first().evaluate((element) => getComputedStyle(element).transform)
      await page.waitForFunction(({ selector, transform }) => getComputedStyle(document.querySelector(selector)).transform !== transform, { selector, transform })
    }
    assert.equal(await prologue.getAttribute('data-phase'), 'waiting')

    for (const [name, locale] of [['简体中文', 'zh-CN'], ['繁體中文', 'zh-HK'], ['English', 'en']]) {
      await page.getByRole('button', { name, exact: true }).click()
      const copy = translations[locale].prologue
      assert.equal(await page.locator('html').getAttribute('lang'), locale)
      assert.equal(await prologue.locator('h1').textContent(), copy.title)
      assert.ok(await prologue.getByText(copy.line, { exact: true }).isVisible())
      assert.ok(await prologue.getByRole('button', { name: copy.start, exact: true }).isVisible())
      const hint = { en: 'A little wonder awaits you.', 'zh-CN': '一场小小的奇遇，正等着你。', 'zh-HK': '有一場小小的奇遇，等緊你。' }[locale]
      assert.ok(await prologue.getByText(hint, { exact: true }).isVisible())
      if (locale !== 'en') {
        await page.evaluate(async () => { await document.fonts.ready })
        await page.screenshot({ path: `${output}/v3.0a-1.1-prologue-${locale}.png` })
      }
    }

    const sound = page.getByRole('button', { name: 'Sound settings' })
    await sound.click()
    assert.ok(await page.getByRole('slider', { name: 'Master volume' }).isVisible())
    await page.keyboard.press('Escape')
    const start = page.getByRole('button', { name: 'Light the Night', exact: true })
    await start.hover()
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.prologue__start')).boxShadow !== 'none')
    await page.mouse.down()
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.prologue__start')).transform !== 'none')
    await page.mouse.up()
    assert.equal(await prologue.getAttribute('data-phase'), 'preparing')
    assert.ok(await prologue.getByRole('status').isVisible())
    await page.getByRole('button', { name: 'Skip animation' }).click()
    assert.equal(await prologue.getAttribute('data-phase'), 'skipping')
    assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), prologueKey), null)
    loadScene.resolve()
    await page.getByRole('button', { name: 'Front', exact: true }).waitFor()
    assert.equal(await prologue.count(), 0)
    assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), prologueKey), 'complete')
    assert.ok(await page.getByRole('region', { name: 'Interactive view of the Christmas tree' }).evaluate((element) => document.activeElement === element))
    await page.reload()
    await page.getByRole('button', { name: 'Front', exact: true }).waitFor()
    assert.equal(await prologue.count(), 0)
    const newSession = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await newSession.goto(url)
    await newSession.getByRole('button', { name: 'Light the Night', exact: true }).waitFor()
    await newSession.close()
  } finally {
    loadScene.resolve()
    await browser.close()
  }
})

async function arrivalPoint(page) {
  await page.waitForFunction(() => document.querySelector('.journey-arrival')?.getAttribute('opacity') === '1')
  return page.locator('.journey-arrival').evaluate((light) => {
    const matrix = light.getScreenCTM()
    return { x: matrix.e, y: matrix.f }
  })
}

test('the starlight flies to the real topper, awakens the spiral and restores the scene after replay', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(probeBellAudio)
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(recordOrnamentUploads)
    await page.addInitScript(watchMotionUploads)
    await page.addInitScript(() => {
      localStorage.setItem('wonderland.sound.v1', JSON.stringify({ music: true, wind: false, effects: true, volume: 0.42, muted: false }))
    })
    await page.goto(url)
    const prologue = page.locator('.prologue')
    const start = prologue.getByRole('button', { name: 'Light the Night' })
    await start.waitFor()
    await page.waitForFunction(() => Array.isArray(window.testCameraMatrix))
    const topper = await screenPoint(page, [0, 5.86, 0])
    const frontCamera = await page.evaluate(() => window.testCameraMatrix)
    assert.equal(await page.evaluate(() => window.bellAudioProbe().created), 0)
    const canvas = await page.locator('canvas').elementHandle()
    await start.evaluate((button) => {
      button.addEventListener('click', () => { window.prologueStart = performance.now() }, { once: true })
    })
    await start.click()
    await page.locator('.prologue[data-phase="revealing"]').waitFor()
    assert.ok(await page.getByRole('button', { name: 'Skip animation' }).isVisible())
    const footer = page.locator('.view-tools')
    assert.equal(await footer.count(), 1, 'view controls already exist during the crossfade')
    const originalFooter = await footer.elementHandle()
    assert.equal(await footer.evaluate((element) => element.inert), true)
    assert.equal(await footer.getAttribute('aria-hidden'), 'true')
    assert.ok(await page.locator('.scene').evaluate((element) => element.inert))
    assert.equal(await page.getByRole('button', { name: 'Replay prologue' }).count(), 0)
    assert.equal(await page.locator('.camera-presets').evaluate((element) => getComputedStyle(element).opacity), '0')
    await page.waitForFunction(() => {
      const star = document.querySelector('.prologue__star-light')
      const brightness = Number(star && getComputedStyle(star).filter.match(/brightness\(([\d.]+)\)/)?.[1])
      return brightness > 1.03 && brightness < 1.39
    })
    await page.waitForFunction(() => {
      const head = document.querySelector('.journey-core')
      const tail = document.querySelector('#journey-tail-line')
      const veil = document.querySelector('.prologue__night')
      return veil && Number(getComputedStyle(veil).opacity) < 0.78 &&
        Number(head?.getAttribute('opacity')) > 0.7 && tail?.getAttribute('d')?.includes(' L')
    })
    assert.equal(await page.locator('.greeting h1').evaluate((element) => getComputedStyle(element).opacity), '0')
    const dormant = await page.evaluate(() => ({
      ...window.weatherUniforms,
      ...window.readOrnamentFrame(),
    }))
    assert.ok(dormant.lamps[0].every((value) => value < 0.04))
    assert.ok(dormant.starEmission < 0.08)
    assert.equal(dormant.auroraAwake, 0)
    assert.equal(dormant.lanternAwake, 0)
    assert.equal(dormant.motesAwake, 0)
    await page.screenshot({ path: `${output}/v3.0a-2.2-flight.png` })
    const landing = await arrivalPoint(page)
    assert.ok(Math.hypot(landing.x - topper.x, landing.y - topper.y) < 2, JSON.stringify({ topper, landing }))
    assert.equal(await page.locator('.journey-core').getAttribute('opacity'), '0')
    await page.waitForFunction(() => window.readOrnamentFrame().starEmission > 0.42)
    await page.screenshot({ path: `${output}/v3.0a-2.2-arrival.png` })
    await page.waitForFunction((front) => {
      const [lamps] = window.readOrnamentFrame().lamps
      return lamps?.[171 * 3] > 0.5 && lamps[85 * 3] < 0.07 && lamps[0] < 0.07 &&
        Math.abs(window.testCameraMatrix[14] - front[14]) > 0.7
    }, frontCamera)
    await page.screenshot({ path: `${output}/v3.0a-2.2-upper-lights.png` })
    await page.waitForFunction(() => {
      const [lamps] = window.readOrnamentFrame().lamps
      return lamps?.[171 * 3] > 0.5 && lamps[85 * 3] > 0.5 && lamps[0] < 0.07
    })
    await page.screenshot({ path: `${output}/v3.0a-2.2-mid-spiral.png` })
    await page.waitForFunction(() => {
      const { lanternAwake, auroraAwake, motesAwake } = window.weatherUniforms
      return lanternAwake > 0 && lanternAwake < 1 && auroraAwake > 0 && auroraAwake < lanternAwake && motesAwake < auroraAwake
    })
    await page.waitForFunction(() => window.bellAudioProbe().playing.some(({ kind, level }) => kind === 'music' && level > 0.03 && level < 0.58))
    await page.waitForFunction(() => {
      const presets = document.querySelector('.camera-presets')
      if (!presets || !presets.closest('footer').inert) return false
      const opacity = Number(getComputedStyle(presets).opacity)
      return opacity > 0.12 && opacity < 0.94
    })
    await page.screenshot({ path: `${output}/v3.0a-2.2-controls-reveal.png` })
    await prologue.waitFor({ state: 'detached' })
    assert.ok(await originalFooter.evaluate((element) => element === document.querySelector('.view-tools') && !element.inert))
    const replayButton = page.getByRole('button', { name: 'Replay prologue' })
    assert.equal(await replayButton.getAttribute('data-entry-animation'), 'true')
    assert.ok(await replayButton.evaluate((button) => button.getAnimations().some(({ animationName }) => animationName === 'prologue-soft-in')))
    const duration = await page.evaluate(() => performance.now() - window.prologueStart)
    assert.ok(duration >= 4700 && duration < 6100, `prologue took ${duration}ms`)
    assert.ok(await page.evaluate(() => window.readOrnamentFrame().starEmission < 0.25))
    await page.waitForFunction((front) => window.testCameraMatrix.every((value, index) => Math.abs(value - front[index]) < 0.0001), frontCamera)
    await page.waitForFunction(() => ['lanternAwake', 'auroraAwake', 'motesAwake'].every((key) => window.weatherUniforms[key] === 1))
    await page.waitForFunction(() => window.bellAudioProbe().playing.some(({ kind }) => kind === 'music'))
    const firstAudio = await page.evaluate(() => ({ ...window.bellAudioProbe(), click: window.prologueStart }))
    assert.equal(firstAudio.created, 1)
    assert.ok(Math.abs(firstAudio.volume - 0.42) < 0.015)
    const openingNotes = firstAudio.starts.filter(({ kind }) => kind === 'openingLamp')
    assert.equal(openingNotes.length, 4)
    assert.ok(openingNotes.every(({ pitch }, index) => index === 0 || pitch > openingNotes[index - 1].pitch))
    assert.ok(firstAudio.starts.every(({ kind }) => kind !== 'wind'))
    for (const [kind, expected] of Object.entries({ openingStart: 0, openingFlight: openingTimeline.launch,
      openingArrival: openingTimeline.arrival, music: openingTimeline.auroraStart })) {
      const actual = firstAudio.starts.find((sound) => sound.kind === kind)?.wall - firstAudio.click
      assert.ok(Math.abs(actual - expected) < 200, `${kind}: ${actual}ms; expected ${expected}ms`)
    }
    assert.ok(openingNotes.every(({ wall }) => wall - firstAudio.click > openingTimeline.lampsStart && wall - firstAudio.click < openingTimeline.lampsEnd + 160))

    const scene = page.getByRole('region', { name: 'Interactive view of the Christmas tree' })
    for (let tap = 0; tap < 3; tap++) await scene.press('Shift+s')
    const secret = page.getByRole('dialog', { name: secretTitle })
    await secret.waitFor()
    await page.getByRole('button', { name: 'Close blessing' }).click()
    await setCameraView(page, 'Left')
    await page.getByRole('button', { name: '繁體中文', exact: true }).click()
    const traditionalScene = page.getByRole('region', { name: '可互動的聖誕樹場景' })
    await traditionalScene.press('g')
    await page.getByRole('button', { name: '重播序幕' }).click()
    const replayStart = prologue.getByRole('button', { name: '點亮冬夜' })
    await replayStart.waitFor()
    await page.waitForFunction(() => window.bellAudioProbe().playing.some(({ id, kind, level }) => kind === 'music' && level < 0.006 && id > 0))
    assert.ok(await replayStart.evaluate((element) => element === document.activeElement))
    assert.equal(await page.locator('html').getAttribute('lang'), 'zh-HK')
    assert.equal(await page.getByRole('dialog').count(), 0)
    assert.equal(await page.getByRole('button', { name: '左側', exact: true }).count(), 0)
    await replayStart.click()
    await page.waitForFunction(() => {
      const [lamps] = window.readOrnamentFrame().lamps
      return lamps?.[171 * 3] > 0.5 && lamps[85 * 3] < 0.07
    })
    await page.getByRole('button', { name: '略過動畫' }).click()
    const soundsAtSkip = await page.evaluate(() => window.bellAudioProbe().starts.filter(({ kind }) => kind.startsWith('opening')).length)
    await page.waitForFunction(() => window.bellAudioProbe().playing.every(({ kind }) => !kind.startsWith('opening')))
    await page.waitForFunction(() => ['lanternAwake', 'auroraAwake', 'motesAwake'].every((key) => window.weatherUniforms[key] === 1))
    await page.waitForFunction(() => window.readOrnamentFrame().lamps[0]?.[0] > 0.5)
    assert.ok(await canvas.evaluate((element) => element === document.querySelector('canvas')))
    const gift = page.getByRole('dialog', { name: '星光' })
    await gift.waitFor()
    assert.equal(await gift.getAttribute('data-gift-id'), 'starlight')
    await page.getByRole('button', { name: '關閉祝福' }).click()
    assert.equal(await page.getByRole('button', { name: '正面', exact: true }).getAttribute('aria-pressed'), 'true')
    await page.waitForFunction((front) => window.testCameraMatrix.every((value, index) => Math.abs(value - front[index]) < 0.0001), frontCamera)
    await traditionalScene.press('Shift+d')
    const traditionalSecret = page.getByRole('dialog', { name: '聖誕密語' })
    await traditionalSecret.waitFor()
    assert.ok(translations['zh-HK'].blessing.greetings.includes(await traditionalSecret.locator('#blessing-message').textContent()))
    const music = await page.evaluate(() => window.bellAudioProbe().starts.filter(({ kind }) => kind === 'music'))
    assert.equal(music.length, 1)
    assert.equal(await page.evaluate(() => window.bellAudioProbe().starts.filter(({ kind }) => kind.startsWith('opening')).length), soundsAtSkip)
  } finally {
    await browser.close()
  }
})

test('the opening obeys muted playback and allows winter wind without any opening cues', async () => {
  const browser = await chromium.launch(launch)
  try {
    for (const settings of [
      { music: true, wind: true, effects: true, volume: 0.58, muted: true },
      { music: false, wind: true, effects: false, volume: 0.58, muted: false },
    ]) {
      const page = await browser.newPage({ locale: 'en-US', viewport: mobile, isMobile: true, hasTouch: true })
      await page.addInitScript(probeBellAudio)
      await page.addInitScript(recordCameraMatrix)
      await page.addInitScript((saved) => localStorage.setItem('wonderland.sound.v1', JSON.stringify(saved)), settings)
      await page.goto(url)
      await continueInPortrait(page)
      await page.waitForFunction(() => Array.isArray(window.testCameraMatrix))
      assert.equal(await page.evaluate(() => window.bellAudioProbe().created), 0)
      await page.getByRole('button', { name: 'Light the Night' }).tap()
      await arrivalPoint(page)
      assert.equal(await page.evaluate(() => window.bellAudioProbe().starts.length), 0)
      await page.getByRole('button', { name: 'Front', exact: true }).waitFor()
      if (!settings.muted) await page.waitForFunction(() => window.bellAudioProbe().rms > 0.001)
      const audio = await page.evaluate(() => window.bellAudioProbe())
      assert.deepEqual(audio.starts.map(({ kind }) => kind), settings.muted ? [] : ['wind'])
      assert.equal(audio.created, settings.muted ? 0 : 1)
      await page.close()
    }
  } finally {
    await browser.close()
  }
})

test('starlight landing follows the responsive projection and replay frames the default front', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    for (const viewport of [mobile, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
      const page = await browser.newPage({ locale: 'en-US', viewport, isMobile: true, hasTouch: true })
      await page.addInitScript(recordCameraMatrix)
      await page.goto(url)
      await continueInPortrait(page)
      await page.waitForFunction(() => Array.isArray(window.testCameraMatrix))
      const expected = await screenPoint(page, [0, 5.86, 0])
      await page.getByRole('button', { name: 'Light the Night' }).tap()
      await page.waitForFunction(() => {
        const veil = document.querySelector('.prologue__night')
        return veil && Number(getComputedStyle(veil).opacity) < 0.51 &&
          Number(document.querySelector('.journey-core')?.getAttribute('opacity')) > 0.8
      })
      await page.screenshot({ path: `${output}/v3.0a-2.2-flight-${viewport.width}.png` })
      const actual = await arrivalPoint(page)
      assert.ok(Math.hypot(actual.x - expected.x, actual.y - expected.y) < 2, JSON.stringify({ viewport, actual, expected }))
      await page.waitForFunction(() => Number(document.querySelector('.journey-arrival circle[stroke]')?.getAttribute('r')) > 29)
      await page.screenshot({ path: `${output}/v3.0a-2.2-arrival-${viewport.width}.png` })
      await page.getByRole('button', { name: 'Front', exact: true }).waitFor()
      await page.close()
    }

    const page = await browser.newPage({ locale: 'en-US', viewport: desktop })
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(recordOrnamentUploads)
    await showScene(page)
    await page.getByRole('button', { name: 'Replay prologue' }).click()
    await page.getByRole('button', { name: 'Light the Night' }).click()
    await page.waitForFunction(() => Number(document.querySelector('.journey-core')?.getAttribute('opacity')) > 0.8)
    await page.setViewportSize({ width: 1040, height: 700 })
    const resizedLanding = await arrivalPoint(page)
    await page.getByRole('button', { name: 'Front', exact: true }).waitFor()
    const resizedTarget = await screenPoint(page, [0, 5.86, 0])
    assert.ok(Math.hypot(resizedLanding.x - resizedTarget.x, resizedLanding.y - resizedTarget.y) < 2)

    await setCameraView(page, 'Top')
    const topTarget = await screenPoint(page, [0, 5.86, 0])
    assert.ok(Math.hypot(topTarget.x - resizedTarget.x, topTarget.y - resizedTarget.y) > 60)
    await page.getByRole('button', { name: 'Replay prologue' }).click()
    await page.getByRole('button', { name: 'Light the Night' }).click()
    const replayLanding = await arrivalPoint(page)
    assert.ok(Math.hypot(replayLanding.x - resizedTarget.x, replayLanding.y - resizedTarget.y) < 2)
    await page.waitForFunction(() => window.readOrnamentFrame().starEmission > 0.42)
    await page.getByRole('button', { name: 'Skip animation' }).click()
    assert.equal(await page.locator('.prologue__journey').count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Front', exact: true }).getAttribute('aria-pressed'), 'true')
    await page.waitForFunction(() => window.readOrnamentFrame().starEmission < 0.25)

    await setCameraView(page, 'Front')
    const scene = page.getByRole('region', { name: 'Interactive view of the Christmas tree' })
    for (let zoom = 0; zoom < 5; zoom++) await scene.press('=')
    await scene.press('ArrowUp')
    await page.waitForTimeout(260)
    assert.ok((await screenPoint(page, [0, 5.86, 0])).y < 0)
    await page.getByRole('button', { name: 'Replay prologue' }).click()
    await page.getByRole('button', { name: 'Light the Night' }).click()
    await page.getByRole('button', { name: 'Skip animation' }).click()
    await page.getByRole('button', { name: 'Front', exact: true }).waitFor()
    const restoredTarget = await screenPoint(page, [0, 5.86, 0])
    assert.ok(Math.hypot(restoredTarget.x - resizedTarget.x, restoredTarget.y - resizedTarget.y) < 2)
  } finally {
    await browser.close()
  }
})

test('reduced-motion visitors still tap to enter from the narrow prologue', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const phone = await browser.newPage({ locale: 'zh-HK', viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    await phone.addInitScript(recordCameraMatrix)
    await phone.addInitScript(probeBellAudio)
    await phone.addInitScript(watchMotionUploads)
    await phone.addInitScript(() => {
      localStorage.setItem('wonderland.sound.v1', JSON.stringify({ music: true, wind: false, effects: true, volume: 0.55, muted: true }))
    })
    await phone.goto(url)
    await phone.locator('.turn-guide').waitFor()
    assert.equal(await phone.locator('.turn-guide').evaluate(el=>el.getAnimations({subtree:true}).length),0)
    await phone.screenshot({path:`${output}/guide-reduced.png`})
    await continueInPortrait(phone)
    const prologue = phone.locator('.prologue')
    const start = phone.getByRole('button', { name: '點亮冬夜' })
    await start.waitFor()
    assert.equal(await prologue.evaluate((element) => element.getAnimations({ subtree: true }).length), 0)
    assert.equal(await prologue.getAttribute('data-phase'), 'waiting')
    await phone.evaluate(async () => { await document.fonts.ready })
    await phone.waitForFunction(() => Array.isArray(window.testCameraMatrix))
    const button = await start.boundingBox()
    assert.ok(button.x >= 0 && button.y >= 52 && button.x + button.width <= 320 && button.y + button.height <= 568)
    await phone.screenshot({ path: `${output}/v3.0a-1.1-prologue-phone.png` })
    await prologue.evaluate((element) => {
      window.animatedEntry = false
      new MutationObserver(() => { if (element.dataset.phase === 'revealing') window.animatedEntry = true })
        .observe(element, { attributes: true, attributeFilter: ['data-phase'] })
    })
    await start.tap()
    await phone.getByRole('button', { name: '正面', exact: true }).waitFor()
    assert.equal(await phone.evaluate(() => window.animatedEntry), false)
    assert.equal(await phone.evaluate(() => window.bellAudioProbe().created), 0)
    await phone.waitForFunction(() => ['lanternAwake', 'auroraAwake', 'motesAwake'].every((key) => window.weatherUniforms[key] === 1))
  } finally {
    await browser.close()
  }
})

test('portrait invitation localizes, waits without WebGL and fades into the prologue on rotation', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({ viewport: mobile, locale: 'zh-CN', isMobile: true, hasTouch: true })
    await page.addInitScript(probeBellAudio)
    const heavy = []
    page.on('request', request => {
      if (/WinterCanvas|\.flac|guardian.*\.(svg|webp|png)/.test(request.url()) && !orbSticker.test(request.url())) heavy.push(request.url())
    })
    await page.goto(url)
    const guide = page.locator('.turn-guide')
    await guide.waitFor()
    await guide.locator('img').evaluate(img => img.decode())
    for (const [locale,name,title,line] of [
      ['zh-CN','简体中文','横过屏幕','发现更完整的冬日奇境'],
      ['zh-HK','繁體中文','打橫部手機','一齊探索冬日奇境'],
      ['en','English','Turn your screen','Discover a wider world of wonder'],
    ]) {
      await guide.getByRole('button',{name}).tap()
      assert.equal(await guide.locator('h1').textContent(),title)
      assert.equal(await guide.locator('p').textContent(),line)
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({path: `${output}/guide-${locale}.png`})
    }
    assert.equal(await guide.locator('.turn-cue g').evaluate(g => g.getAnimations().length),1)
    assert.equal(await page.locator('canvas, .prologue').count(),0)
    assert.deepEqual(heavy,[])
    assert.equal(await page.evaluate(() => window.bellAudioProbe().created),0)
    await page.setViewportSize({width:844,height:390})
    await page.locator('.turn-guide[data-leaving]').waitFor()
    await page.getByRole('button',{name:'Light the Night'}).waitFor()
    assert.equal(await page.evaluate(() => window.bellAudioProbe().created),0)
    await page.setViewportSize(mobile)
    await page.reload()
    await page.locator('.prologue').waitFor()
    assert.equal(await guide.count(),0)
  } finally { await browser.close() }
})

test('landscape touch layouts keep the live world, controls and poem through viewport changes', async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch(launch)
  try {
    const page = await browser.newPage({locale:'en-US', viewport:{width:844,height:390}, isMobile:true, hasTouch:true, reducedMotion:'reduce'})
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(probeBellAudio)
    await page.goto(url)
    await page.locator('.prologue__start').waitFor()
    assert.equal(await page.locator('.turn-guide').count(),0)
    await page.screenshot({path:`${output}/landscape-prologue.png`})
    await page.locator('.prologue__start').tap()
    await page.locator('.camera-presets').waitFor()
    const canvas = await page.locator('canvas').elementHandle()
    const scene = page.locator('.scene')
    const card = page.getByRole('dialog')
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    const initial = await page.evaluate(() => window.testCameraMatrix)
    await touch('touchStart',[{x:400,y:170}])
    await touch('touchMove',[{x:310,y:165}])
    await touch('touchEnd',[])
    await page.waitForFunction(m => Math.abs(window.testCameraMatrix[2]-m[2])>.02,initial)
    await page.getByRole('button',{name:'Front',exact:true}).tap()
    await touch('touchStart',[{x:345,y:185},{x:461,y:185}])
    await touch('touchMove',[{x:300,y:185},{x:490,y:185}])
    await touch('touchEnd',[])
    await page.waitForFunction(m => Math.abs(window.testCameraMatrix[14]-m[14])>.1,initial)
    await page.getByRole('button',{name:'Front',exact:true}).tap()
    const gift = await screenPoint(page,giftCenter(0))
    await page.touchscreen.tap(gift.x,gift.y)
    await card.waitFor({timeout:3500})
    const poem = await page.locator('#blessing-message').textContent()
    await page.setViewportSize(mobile)
    await page.setViewportSize({width:844,height:390})
    assert.equal(await page.locator('#blessing-message').textContent(),poem)
    await card.locator('.blessing-card__close').tap()
    for (const [width,height,inset=0] of [[568,320],[667,375],[844,316],[844,390,44],[932,430,59],[1024,768]]) {
      await page.setViewportSize({width,height})
      await page.locator('.wonderland').evaluate((world,inset) => {
        world.style.setProperty('--safe-l',inset+'px')
        world.style.setProperty('--safe-r',inset+'px')
        world.style.setProperty('--safe-b',inset ? '21px' : '0px')
      },inset)
      await page.waitForFunction(h => document.querySelector('canvas').clientHeight===h,height)
      await page.evaluate(() => document.fonts.ready)
      const overflow = await page.evaluate(() => {
        const root = document.documentElement
        return root.scrollWidth>innerWidth || root.scrollHeight>innerHeight
      })
      assert.equal(overflow,false)
      for (const button of await page.locator('.camera-presets button, .scene-settings .language-control button, .audio-launch, .immersive-toggle, .prologue-replay').all()) {
        const b = await button.boundingBox()
        assert.ok(b && b.x>=inset && b.y>=0 && b.x+b.width<=width-inset && b.y+b.height<=height-(inset?21:0), JSON.stringify(b))
      }
      for (const center of [starCenter, ...gifts.map((_,i) => giftCenter(i))]) {
        const point = await screenPoint(page,center)
        const hit = await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.tagName,point)
        assert.equal(hit,'CANVAS',JSON.stringify({width,height,point,hit}))
      }
      await page.screenshot({path:`${output}/world-${width}x${height}.png`})
      await page.locator('.audio-launch').tap()
      const panel = await page.locator('.audio-panel').boundingBox()
      assert.ok(panel && panel.x>=0 && panel.y>=0 && panel.x+panel.width<=width && panel.y+panel.height<=height)
      await page.locator('.audio-launch').tap()
      await scene.press('g')
      await card.waitFor()
      assert.ok(await card.evaluate(el=>el.scrollHeight<=el.clientHeight+1), `poem overflow at ${width}x${height}`)
      await page.screenshot({path:`${output}/poem-${width}x${height}.png`})
      await card.locator('.blessing-card__close').tap()
    }
    await page.setViewportSize({width:844,height:390})
    await page.locator('.audio-launch').tap()
    await page.getByRole('switch',{name:'Background music'}).tap()
    await page.waitForFunction(()=>window.bellAudioProbe().playing.some(s=>s.kind==='music'))
    await page.locator('.audio-launch').tap()
    await page.getByRole('button',{name:'繁體中文'}).tap()
    for(let i=0;i<3;i++) await scene.press('Shift+s')
    await card.waitFor()
    await card.locator('.blessing-card__close').tap()
    await page.setViewportSize(mobile)
    await page.waitForFunction(()=>document.querySelector('canvas').clientWidth===390)
    await page.setViewportSize({width:844,height:390})
    await page.waitForFunction(()=>document.querySelector('canvas').clientWidth===844)
    assert.equal(await page.locator('.turn-guide, .prologue').count(),0)
    assert.ok(await canvas.evaluate(el=>el===document.querySelector('canvas')))
    assert.equal(await page.locator('html').getAttribute('lang'),'zh-HK')
    assert.ok(await page.evaluate(()=>window.bellAudioProbe().playing.some(s=>s.kind==='music')))
    await scene.press('Shift+d')
    await page.getByRole('dialog',{name:'聖誕密語'}).waitFor({timeout:3000})
    await page.screenshot({path:`${output}/guardian-rotated.png`})
  } finally { await browser.close() }
})

test('free exploration translates the orbit, stops on blur and restores presets on desktop and touch', async () => {
  const browser = await chromium.launch(launch)
  try {
    for (const touch of [false, true]) {
      const page = await browser.newPage({ locale: 'en-US', viewport: {width:844,height:390},
        isMobile:touch, hasTouch:touch, reducedMotion:'reduce' })
      await page.addInitScript(recordCameraMatrix)
      await showScene(page)
      const hint = page.locator('.walk-hint')
      assert.match(await hint.innerText(), touch ? /joystick/ : /WASD/)
      const matrix = () => page.evaluate(() => window.testCameraMatrix)
      const home = await matrix()
      const moved = () => page.waitForFunction(m => Math.abs(window.testCameraMatrix[14]-m[14])>.2,home,{timeout:3500})
      if (touch) {
        const cdp = await page.context().newCDPSession(page)
        const zone = await page.locator('.walk-zone').boundingBox()
        const x=zone.x+zone.width/2, y=zone.y+zone.height/2
        const send = (type,touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
        await send('touchStart',[{x,y}])
        await send('touchMove',[{x,y:y-54}])
        await moved()
        await send('touchCancel',[])
      } else {
        await page.locator('.scene').focus()
        for (const key of ['s','s','s','d']) await page.keyboard.press(key)
        assert.equal(await page.locator('dialog[open]').count(),0)
        await page.keyboard.down('w')
        await moved()
        await page.evaluate(() => window.dispatchEvent(new Event('blur')))
        await page.keyboard.up('w')
      }
      await page.waitForTimeout(150)
      const stopped = await matrix()
      assert.ok(stopped.slice(0,12).every((v,i)=>Math.abs(v-home[i])<1e-7))
      await page.waitForTimeout(250)
      assert.deepEqual(await matrix(), stopped)
      await page.getByRole('button',{name:'Front',exact:true}).click()
      await page.waitForFunction(m => window.testCameraMatrix.every((v,i)=>Math.abs(v-m[i])<1e-5),home,{timeout:3000})
      await page.locator('.scene').press('g')
      await page.locator('dialog[open]').waitFor({timeout:4000})
      const cardPose = await matrix()
      await page.keyboard.down('a')
      await page.waitForTimeout(250)
      await page.keyboard.up('a')
      assert.deepEqual(await matrix(),cardPose)
      await page.close()
    }
  } finally { await browser.close() }
})

test('the hidden ninth gift follows the guardian, opens twice, and shows the localized greeting', async () => {
  const browser = await chromium.launch(launch)
  try {
    const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1360, height: 768 } })
    const page = await context.newPage()
    await page.addInitScript(recordCameraMatrix)
    await page.addInitScript(key => sessionStorage.setItem(key, 'complete'), prologueKey)
    const { secretGift, withinSecretReach } = await import('../src/scene/secretGiftLayout.ts')
    const { snowHeight } = await import('../src/scene/environment/snowTerrain.ts')
    const center = [secretGift.x, snowHeight(secretGift.x, secretGift.z) + .15, secretGift.z]
    const out = output + '/secret-gift'
    await mkdir(out, { recursive: true })
    await showScene(page)
    await page.locator('.scene').focus()
    for (let i=0;i<3;i++) await page.keyboard.press('Shift+s')
    await page.getByRole('dialog', { name: secretTitle }).waitFor({ timeout: 7000 })
    await page.keyboard.press('Escape')
    await page.keyboard.down('w')
    await page.keyboard.down('a')
    await page.waitForTimeout(2050)
    await page.keyboard.up('w')
    await page.keyboard.up('a')
    await page.mouse.move(690,410)
    await page.mouse.wheel(0,-880)
    await page.locator('.scene').focus()
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    await page.waitForTimeout(640)
    const point = await screenPoint(page, center)
    await page.screenshot({ path: out + '/claw-trail.png' })
    assert.ok(point.x > 0 && point.x < 1360 && point.y > 0 && point.y < 768, JSON.stringify(point))
    const eye = await page.evaluate(() => window.testCameraMatrix)
    const position = new Vector3().setFromMatrixPosition(new Matrix4().fromArray(eye).invert())
    assert.ok(withinSecretReach(position, center[1] - .15), JSON.stringify(position))
    const hiddenCard = page.locator('.blessing-card--invitation')
    await page.mouse.click(point.x,point.y)
    await page.waitForTimeout(780)
    await page.screenshot({ path: out + '/opening.png' })
    await hiddenCard.waitFor({ timeout: 3200 })
    assert.equal(await hiddenCard.getAttribute('data-gift-id'), null)
    const lang = hiddenCard.locator('.language-control button')
    const startSignature = await signaturePosition(hiddenCard)
    assert.ok(startSignature.centered && startSignature.inOrder && startSignature.overflow <= 1)
    await page.screenshot({ path: out + '/card-en.png' })
    await lang.nth(1).click()
    assert.match(await hiddenCard.innerText(), /第九份礼物/)
    assert.ok((await signaturePosition(hiddenCard)).inOrder)
    await page.screenshot({ path: out + '/card.png' })
    assert.equal(await hiddenCard.locator('code, a, .invitation-copy').count(), 0)
    await lang.nth(2).click()
    assert.match(await hiddenCard.innerText(), /畀你搵到/)
    assert.ok((await signaturePosition(hiddenCard)).inOrder)
    await page.screenshot({ path: out + '/card-zh-HK.png' })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(670)
    assert.ok((await page.evaluate(() => window.testCameraMatrix)).every((v,i) => Math.abs(v-eye[i]) < 1e-4))
    await page.mouse.click(point.x,point.y)
    await hiddenCard.waitFor({ timeout: 3200 })
    assert.equal(await hiddenCard.locator('a').count(), 0)
    await page.keyboard.press('Escape')
    await page.locator('.scene').press('g')
    await page.locator('dialog[data-gift-id="starlight"]').waitFor({ timeout: 3200 })
    await context.close()
  } finally { await browser.close() }
})

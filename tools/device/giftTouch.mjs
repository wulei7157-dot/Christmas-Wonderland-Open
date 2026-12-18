import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { gifts } from '../../src/scene/giftLayout.ts'
import { bind } from './bind.mjs'
import { check, ev, send, stop, wait } from './cdp.mjs'

// Separate from timing. Touch the real projected paper meshes in a fresh scene.
async function ready(expression) {
  for (let i = 0; i < 80; i++) {
    if (await ev(expression)) return
    await wait(120)
  }
  throw Error('Not ready: ' + expression)
}

async function tap(x, y) {
  await check()
  await send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x, y, id:1}]})
  await wait(65)
  await send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]})
}

async function preset(index) {
  await check()
  const selector = '.camera-presets button:nth-child(' + (index + 1) + ')'
  const [x,y] = await ev(`(() => {
    const rect = document.querySelector('${selector}').getBoundingClientRect()
    return [rect.left + rect.width/2, rect.top + rect.height/2]
  })()`)
  await tap(x,y)
  await wait(1500)
  assert(await ev(`document.querySelector('${selector}').ariaPressed === 'true'`))
}

function probe() {
  const gl = R.getContext()
  const matrices = new Set(['Gift ribbons','Gift bows','Gift knots']
    .map(name => S.getObjectByName(name).instanceMatrix.array))
  const original = gl.bufferSubData
  const results = { touches: 0, bytes: {}, calls: 0, slowestMs: 0, totalMs: 0, frames: [] }
  const render = R.render
  let first = null
  R.render = function(...args) {
    const start = performance.now()
    const refresh = R.shadowMap.needsUpdate
    const result = render.apply(this, args)
    if (first !== null && start-first < 1850) {
      results.frames.push({ t:start-first, duration:performance.now()-start, refresh,
        frame:R.info.render.frame, triangles:R.info.render.triangles, card:!!document.querySelector('dialog[open]') })
    }
    return result
  }
  const countTouch = e => {
    if (e.isTrusted && e.pointerType === 'touch') {
      results.touches++
      first ??= performance.now()
    }
  }
  R.domElement.addEventListener('pointerdown', countTouch, true)
  gl.bufferSubData = function(target, offset, data, ...args) {
    if (!matrices.has(data)) return original.call(this, target, offset, data, ...args)
    const start = performance.now()
    const result = original.call(this, target, offset, data, ...args)
    const duration = performance.now() - start
    const frame = R.info.render.frame
    const size = (args[1] || data.length) * data.BYTES_PER_ELEMENT
    results.bytes[frame] = (results.bytes[frame] || 0) + size
    results.calls++
    results.slowestMs = Math.max(results.slowestMs, duration)
    results.totalMs += duration
    return result
  }
  window.giftProbe = results
  window.finishProbe = () => {
    gl.bufferSubData = original
    R.render = render
    R.domElement.removeEventListener('pointerdown', countTouch, true)
    delete window.finishProbe
    delete window.giftProbe
    delete window.R
    delete window.S
    delete window.C
  }
}

try {
  await send('Page.reload')
  await wait(1200)
  await ready("!!document.querySelector('.camera-presets')")
  assert(await bind())
  await wait(1000)
  await ev('('+probe+')()')
  const frame = await ev('R.info.render.frame')
  await wait(2200)
  const idle = await ev('({frames:R.info.render.frame-'+frame+',calls:giftProbe.calls})')
  assert(idle.frames > 0 && idle.calls === 0)
  const hits = []
  for (const [index, gift] of gifts.entries()) {
    if (index === 5) await preset(2)
    const point = await ev(`(() => {
      const box = S.getObjectByName('Gift ${index+1}').children[0]
      const p = box.localToWorld(C.position.clone().set(0,0.08,0)).project(C)
      const rect = R.domElement.getBoundingClientRect()
      return [rect.left+(p.x+1)*rect.width/2, rect.top+(1-p.y)*rect.height/2]
    })()`)
    const before = await ev('giftProbe.touches')
    await tap(...point)
    await ready("!!document.querySelector('dialog[open]')")
    const id = await ev("document.querySelector('dialog[open]').dataset.giftId")
    assert.equal(id,gift.giftId)
    assert.equal(await ev('giftProbe.touches'),before+1)
    hits.push(id)
    console.log('touch',index+1,id)
    await wait(600)
    await ev("document.querySelector('.blessing-card__close').click()")
    await wait(960)
  }
  await preset(0)
  const {bytes,calls,slowestMs,totalMs,frames} = await ev('giftProbe')
  const values = Object.values(bytes)
  const result = {idle,hits,calls,dirtyFrames:values.length,bytes:[...new Set(values)],slowestMs,totalMs}
  assert(values.length > 0 && Math.max(...values) <= 512)
  console.log(result)
  writeFileSync('test-results/g2b/touch.json', JSON.stringify({
    ...result,frames:frames.map(f=>({...f,bytes:bytes[f.frame]??0})),
  },null,2))
} finally {
  await ev('window.finishProbe?.()')
  stop()
}

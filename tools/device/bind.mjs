import { send } from './cdp.mjs'

// Test-only adapter for React 19 / R3F 9. No production globals or source rewriting.
// Resolve the canvas render closure and read its store via the inspector. Upgrades
// may change this structure, so reject any store that owns a different canvas.
export async function bind() {
  const objectGroup = 'wonderland-renderer'
  const props = obj => send('Runtime.getProperties', { objectId: obj.objectId, ownProperties: true })
  try {
    const {result} = await send('Runtime.evaluate', {objectGroup, expression: `(() => {
      const el = document.querySelector('canvas')
      const key = Object.keys(el).find(k => k.startsWith('__reactFiber$'))
      for (let fiber = el[key]; fiber; fiber = fiber.return) {
        for (let hook = fiber.memoizedState; hook; hook = hook.next) {
          const root = hook.memoizedState?.current
          if (root?.configure && root?.render) return root.render
        }
      }
    })()`})
    if (!result.objectId) return
    const scopes = (await props(result)).internalProperties.find(x => x.name === '[[Scopes]]').value
    const closure = (await props(scopes)).result[0].value
    for (const {value} of (await props(closure)).result) {
      if (!value?.objectId || !['function','object'].includes(value.type)) continue
      const r = await send('Runtime.callFunctionOn', {
        objectId: value.objectId, returnByValue: true,
        functionDeclaration: `function() {
          if (typeof this.getState !== 'function') return
          const state = this.getState()
          if (state?.gl?.domElement !== document.querySelector('canvas')) return
          window.R = state.gl
          window.C = state.camera
          window.S = state.scene
          return [R.info.render, R.getPixelRatio(), R.domElement.width, R.domElement.height]
        }`,
      })
      if (r.result.value) return r.result.value
    }
  } finally {
    await send('Runtime.releaseObjectGroup', {objectGroup})
  }
}

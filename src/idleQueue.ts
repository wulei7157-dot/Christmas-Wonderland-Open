// One task at a time. A click can still use the same pending resource immediately.
export function idleQueue(tasks: (() => unknown)[]) {
  let stopped = false
  let cancel: (() => void) | undefined
  function next() {
    if (stopped || !tasks.length) return
    if (document.hidden) {
      document.addEventListener('visibilitychange', next, { once: true })
      cancel = () => document.removeEventListener('visibilitychange', next)
      return
    }
    async function run() {
      if (stopped) return
      if (!document.hidden) {
        try { await tasks.shift()!() } catch { /* Demand loading can retry. */ }
      }
      next()
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 1200 })
      cancel = () => window.cancelIdleCallback(id)
    } else {
      const id = window.setTimeout(run, 150)
      cancel = () => window.clearTimeout(id)
    }
  }
  next()
  return () => { stopped = true; cancel?.() }
}

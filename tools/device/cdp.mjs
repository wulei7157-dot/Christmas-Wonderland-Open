import { once } from 'node:events'
import assert from 'node:assert/strict'

const port = Number(process.env.CDP_PORT)
assert(Number.isInteger(port) && port > 0 && port <= 65535)
const loopback = '127.0.0.1'
const endpoint = loopback + ':' + port
export const page = 'http://' + loopback + ':' + (Number(process.env.PREVIEW_PORT) || 4191) + '/?audit=v31g1'
const targets = (await (await fetch('http://' + endpoint + '/json/list')).json())
  .filter(t => t.url === page && t.type === 'page')
assert.equal(targets.length, 1, 'Open exactly one project audit page')
const url = new URL(targets[0].webSocketDebuggerUrl)
assert(url.protocol === 'ws:' && url.host === endpoint && url.pathname.startsWith('/devtools/page/'))
const ws = new WebSocket(url)
await once(ws, 'open')
const pending = new Map()
let id = 0
export const events = {}
ws.onmessage = ({data}) => {
  const msg = JSON.parse(data)
  if (msg.id) {
    pending.get(msg.id)?.(msg)
    pending.delete(msg.id)
  } else events[msg.method]?.(msg.params)
}
export function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const num = ++id
    const timeout = setTimeout(() => reject(Error('timeout ' + method)), 25000)
    pending.set(num, msg => {
      clearTimeout(timeout)
      if (msg.error) reject(Error(msg.error.message))
      else resolve(msg.result)
    })
    ws.send(JSON.stringify({method, params, id:num}))
  })
}
export async function ev(expression, userGesture = false) {
  const v = await send('Runtime.evaluate', {expression, userGesture, returnByValue:true, awaitPromise:true})
  if (v.exceptionDetails) throw Error(v.exceptionDetails.exception?.description)
  return v.result.value
}
export const state = () => ev('({width:innerWidth,height:innerHeight,dpr:devicePixelRatio})')
export const metrics = async () => Object.fromEntries((await send('Performance.getMetrics')).metrics.map(m => [m.name,m.value]))
export const wait = ms => new Promise(r => setTimeout(r,ms))
export const stop = () => ws.close()
export const check = async () => assert(await ev(`location.href===${JSON.stringify(page)} && !document.hidden && document.hasFocus() && innerWidth>innerHeight`), 'Keep project in foreground landscape')
await check()

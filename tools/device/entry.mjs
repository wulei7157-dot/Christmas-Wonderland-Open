// Paired load check. Serve only the selected built HTML in the project tab.
// Both sets of content-hashed JS must already be available on the preview origin.
import { check, ev, events, page, send, stop, wait } from './cdp.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const builds = ['test-results/g2/reference', 'dist'].map(dir =>
  readFileSync(dir+'/index.html').toString('base64'))
let version
events['Fetch.requestPaused'] = ({requestId, request}) => request.url === page
  ? send('Fetch.fulfillRequest', {requestId, responseCode:200, body:builds[version],
    responseHeaders:[{name:'Content-Type',value:'text/html;charset=utf-8'}, {name:'Cache-Control',value:'no-store'}]})
  : send('Fetch.continueRequest',{requestId})

function observe() {
  const record = window.entryStats = { tasks:[] }
  new PerformanceObserver(list=>{
    for (const task of list.getEntries()) record.tasks.push([task.startTime, task.duration])
  }).observe({type:'longtask'})
  function findButton() {
    if (document.querySelector('.prologue__start')) record.button=performance.now()
    else requestAnimationFrame(findButton)
  }
  requestAnimationFrame(findButton)
  const proto = WebGL2RenderingContext.prototype
  for (const key of ['drawElementsInstanced','drawArraysInstanced']) {
    const original = proto[key]
    proto[key] = function(...args) {
      const result = original.apply(this,args)
      if (args.at(-1) > 1000 && !record.tree) {
        proto[key] = original
        record.tree = performance.now()
        requestAnimationFrame(()=>record.frame=performance.now())
      }
      return result
    }
  }
}

const rows = []
try {
  await send('Page.enable')
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.href===${JSON.stringify(page)}) (${observe})()`})
  await send('Fetch.enable',{patterns:[{urlPattern:page,resourceType:'Document'}]})
  await ev("sessionStorage.removeItem('wonderland.prologue.v1')")
  for (version of [0,1,1,0,0,1,1,0,0,1]) {
    await check()
    await send('Page.reload')
    await wait(3700)
    await check()
    const data = await ev(`({...window.entryStats,chunk:performance.getEntriesByType('resource').find(r=>r.name.includes('WinterCanvas-'))?.name.split('/').pop()})`)
    if (!data.frame) console.log(data)
    assert(data.frame && data.button && data.chunk)
    console.log(version,data.button,data.frame,data.tasks.filter(t=>t[0]>data.frame))
    rows.push({version,...data})
    writeFileSync('test-results/g2/entry.json',JSON.stringify(rows))
  }
} finally {
  await send('Fetch.disable')
  stop()
}

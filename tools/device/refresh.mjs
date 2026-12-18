import {send, ev, events, page, stop, wait, check} from './cdp.mjs'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

try {
  const html = '<!doctype html><meta name="viewport" content="width=device-width"><body style="background:#102040;color:white">Christmas Wonderland · rAF <span style="display:inline-block">★</span>'
  events['Fetch.requestPaused'] = ({requestId,request}) => request.url === page
    ? send('Fetch.fulfillRequest',{requestId,responseCode:200,body:Buffer.from(html).toString('base64'),responseHeaders:[{name:'Content-Type',value:'text/html;charset=utf-8'},{name:'Cache-Control',value:'no-store'}]})
    : send('Fetch.continueRequest',{requestId})
  await send('Fetch.enable',{patterns:[{urlPattern:page,resourceType:'Document'}]})
  await send('Page.reload')
  await wait(1100)
  await send('Fetch.disable')
  await check()
  assert(await ev("!!document.querySelector('span') && !document.querySelector('canvas,#root')"))
  const sample = ev(`new Promise(resolve=>{
    const steps=[],star=document.querySelector('span')
    let prev
    function tick(t){
      if(prev) steps.push(t-prev)
      prev=t
      star.style.transform='translateX('+Math.sin(t/500)*40+'px)'
      if(steps.length===300)resolve(steps)
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })`)
  await wait(900)
  const hz = Number(execFileSync(process.env.ADB || 'adb',['-d','shell','dumpsys display | grep mActiveSfDisplayMode | head -1'],{encoding:'utf8'}).match(/refreshRate=([\d.]+)/)?.[1])
  const steps = await sample
  await check()
  const fps = 1000*steps.length/steps.reduce((a,b)=>a+b)
  const budget = [...steps].sort((a,b)=>a-b)[149]
  console.log({hz,fps,budget})
  writeFileSync('test-results/g2/refresh.json',JSON.stringify({steps,hz,fps,budget}))
} finally {
  await send('Fetch.disable')
  await check()
  await send('Page.reload')
  stop()
}

import { page, events, check, ev, metrics, send, state, stop, wait } from './cdp.mjs'
import { bind } from './bind.mjs'
import { installTrace } from './trace.mjs'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const [, , label, count='1'] = process.argv
const diagnostic = label?.startsWith('trace')
const giftAudit = process.argv.includes('--gifts')
const output = giftAudit ? 'test-results/g2b/' : 'test-results/g2/'
const {budget} = JSON.parse(readFileSync(output+'refresh.json'))
const shell = cmd => execFileSync(process.env.ADB || 'adb',['-d','shell',cmd],{encoding:'utf8'})
const ready = async expr => {
  for (let i=0;i<100;i++) {
    if (await ev(expr)) return
    await wait(150)
  }
  throw Error('Missing '+expr)
}

// This function executes in the inspected project page.
function sample(name) {
  let start = performance.now()
  const opening = name.startsWith('opening')
  const duration = {idle:2600,orbit:3000,zoom:3000,close:900,guardian:2300}[name]
    ?? (name.startsWith('gift') ? 1800 : name==='summon' ? 3850 : 1600)
  let frames = R.info.render.frame
  const steps = [], tasks = [], calls = [], triangles = [], positions = []
  const observer = new PerformanceObserver(list=>tasks.push(...list.getEntries()))
  observer.observe({type:'longtask'})
  const key = k => document.querySelector('.scene').dispatchEvent(new KeyboardEvent('keydown',{key:k,shiftKey:k==='s'||k==='d',bubbles:true}))
  let entry, prev, reveal
  return new Promise(resolve=>{
    function tick(t) {
      if (prev === undefined) {
        start=performance.now()
        frames=R.info.render.frame
        if (opening) document.querySelector('.prologue__start').click()
        else if (name==='summon') {key('s'); key('s'); key('s')}
        else if (name==='close') document.querySelector('.blessing-card__close').click()
        else if (name==='greeting') key('d')
        else if (name.startsWith('gift')) key('g')
      } else {
        steps.push(t-prev)
        calls.push(R.info.render.calls)
        triangles.push(R.info.render.triangles)
        if (name==='orbit' || name==='zoom') positions.push(name==='orbit'?C.position.x:C.position.length())
      }
      prev=t
      const elapsed = performance.now()-start
      if (opening && !reveal && document.querySelector('[data-prologue-reveal]')) reveal=elapsed
      if (opening && !entry && !document.querySelector('.prologue')) entry=elapsed
      if (!document.hidden && (opening ? !entry && elapsed<9000 : elapsed<duration)) {
        requestAnimationFrame(tick)
        return
      }
      const rendered=R.info.render.frame-frames
      setTimeout(()=>{
        tasks.push(...observer.takeRecords())
        observer.disconnect()
        resolve({start,entry,reveal,elapsed,rendered,steps,calls,triangles,positions,programs:R.info.programs.length,
          textures:R.info.memory.textures,hidden:document.hidden,
          tasks:tasks.filter(e=>e.startTime>=start && e.startTime<start+elapsed && e.duration>50).map(e=>[e.startTime-start,e.duration]),
          trace:window.timings?.filter(a=>a[0]>=start)})
      },0)
    }
    requestAnimationFrame(tick)
  })
}

async function gesture(pinch) {
  const {width:w,height:h} = await state()
  const points = t => pinch
    ? [[w*(0.38-0.055*Math.sin(t)),h/2],[w*(0.62+0.055*Math.sin(t)),h/2]]
    : [[w*(0.46+0.22*Math.sin(t)),h*(0.5+0.05*Math.sin(t/2))]]
  const touch = (type,coords=[]) => send('Input.dispatchTouchEvent',{
    type, touchPoints:coords.map(([x,y],id)=>({x,y,id:id+1}))
  })
  await wait(100)
  await touch('touchStart',points(0))
  const start=performance.now()
  try {
    for(let i=1;i<=36;i++){
      await wait(Math.max(0,start+i*62-performance.now()))
      await touch('touchMove',points(i*Math.PI/18))
    }
  } finally { await touch('touchEnd') }
  return performance.now()-start
}

async function run(name) {
  await check()
  const a=await metrics()
  const motion = name==='orbit'||name==='zoom'
  const [raw,gestureMs] = await Promise.all([
    ev('('+sample+')('+JSON.stringify(name)+')', true),
    motion ? gesture(name==='zoom') : undefined,
  ])
  const b=await metrics()
  assert(!raw.hidden && raw.rendered>0 && (!name.startsWith('opening')||raw.entry))
  const steps=[...raw.steps].sort((a,b)=>a-b)
  const lost=steps.reduce((sum,t)=>sum+Math.max(0,Math.round(t/budget)-1),0)
  if (motion) assert(Math.max(...raw.positions)-Math.min(...raw.positions)>0.5, 'Camera did not move')
  const row={name,...raw,gestureMs, fps:raw.rendered*1000/raw.elapsed,
    p95:steps[Math.ceil(steps.length*.95)-1],p99:steps[Math.ceil(steps.length*.99)-1],
    max:steps.at(-1),missing:lost/(lost+steps.length),budget,
    taskMs:(b.TaskDuration-a.TaskDuration)*1000,jsMs:(b.ScriptDuration-a.ScriptDuration)*1000,
    heapBefore:a.JSHeapUsedSize,heapAfter:b.JSHeapUsedSize}
  console.log(name,row.fps.toFixed(1),row.max.toFixed(1),row.tasks.map(t=>t[1]),row.programs,row.textures)
  return row
}

async function round() {
  await check()
  await ev("sessionStorage.removeItem('wonderland.prologue.v1')")
  await send('Page.reload')
  await wait(800)
  await ready("document.querySelector('.prologue__start') && document.querySelector('canvas')?.width>300")
  let renderer
  for (let i=0;i<80 && !renderer;i++){
    try {renderer=await bind()} catch { /* React root may not exist yet */ }
    if(!renderer) await wait(100)
  }
  assert(renderer)
  await ready("R.info.render.calls>40")
  await ev("window.firstFrame=performance.now()")
  await wait(2200)
  const env=await state()
  const battery=shell('dumpsys battery | grep -E "temperature|USB powered|status:"')
  const temp=Number(battery.match(/temperature:\s*(\d+)/)?.[1])/10
  const usb=battery.match(/USB powered:\s*(\w+)/)?.[1]
  const chargingStatus=Number(battery.match(/status:\s*(\d+)/)?.[1])
  const hz=Number(shell('dumpsys display | grep mActiveSfDisplayMode | head -1').match(/refreshRate=([\d.]+)/)?.[1])
  const load=await ev(`({first:window.firstFrame,saveData:navigator.connection?.saveData,dom:performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,
    assets:performance.getEntriesByType('resource').filter(r=>/guardian|flac|WinterCanvas/.test(r.name)).map(r=>[r.name.split('/').pop(),r.startTime,r.responseEnd]),
    now:performance.now(),programs:R.info.programs.length,textures:R.info.memory.textures})`)
  if (diagnostic) await ev('('+installTrace+')()')
  const rows=[]
  if (giftAudit) {
    for (const name of ['opening','idle','orbit','zoom','gift','close','giftAgain','summon','guardian']) {
      rows.push(await run(name))
      if (name==='opening') await wait(1000)
      if (name==='orbit'||name==='zoom') {
        await ev("document.querySelector('.camera-presets button').click()")
        await wait(1500)
      }
      if (['gift','giftAgain','summon'].includes(name)) {
        await ready("!!document.querySelector('.blessing-card__close')")
        await wait(300)
        if (name!=='gift') {
          await ev("document.querySelector('.blessing-card__close').click()")
          await wait(900)
        }
      }
    }
    return {env,temp,usb,chargingStatus,hz,renderer,load,rows}
  }
  for (const name of ['opening','openingReplay','gift','giftAgain','summon','greeting']) {
    rows.push(await run(name))
    if(name==='opening') {
      await wait(850)
      await ev("document.querySelector('.prologue-replay').click()")
      await wait(900)
    } else if(name!=='openingReplay') {
      await ready("!!document.querySelector('.blessing-card__close')")
      await wait(300)
      await ev("document.querySelector('.blessing-card__close').click()")
      await wait(900)
    } else await wait(1000)
  }
  return {env,temp,hz,renderer,load,rows}
}

try {
  assert(/^[a-zA-Z0-9_-]+$/.test(label))
  assert(label && Number.isInteger(Number(count)) && Number(count) > 0)
  assert(Number.isFinite(budget) && budget > 0, 'Calibrate with refresh.mjs first')
  await send('Performance.enable')
  if (label === 'paired') {
    // Alternate the cached builds, leaving rendering, asset fetch and input paths intact.
    const builds = [output+'reference', 'dist'].map(dir =>
      readFileSync(dir+'/index.html').toString('base64'))
    let selected
    events['Fetch.requestPaused'] = ({requestId, request}) => request.url === page
      ? send('Fetch.fulfillRequest', {requestId, responseCode:200, body:builds[selected],
        responseHeaders:[{name:'Content-Type',value:'text/html;charset=utf-8'},{name:'Cache-Control',value:'no-store'}]})
      : send('Fetch.continueRequest',{requestId})
    await send('Fetch.enable',{patterns:[{urlPattern:page,resourceType:'Document'}]})
    try {
      for (let i=1;i<=Number(count);i++) {
        for (selected of i%2 ? [0,1] : [1,0]) {
          const data=await round()
          const side=selected?'B':'A'
          writeFileSync(output+label+side+'-'+i+'.json',JSON.stringify(data),{flag:'wx'})
          console.log(side,i,data.temp,data.hz,data.load.assets[0]?.[0])
        }
      }
    } finally { await send('Fetch.disable') }
  } else for (let i=1;i<=Number(count);i++) {
    const data=await round()
    writeFileSync(output+label+'-'+i+'.json',JSON.stringify(data),{flag:'wx'})
    console.log(label,i,data.env,data.temp,data.hz)
  }
} finally { stop() }

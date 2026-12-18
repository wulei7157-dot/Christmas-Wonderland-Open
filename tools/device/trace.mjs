// Only in the target document. A browser-wide trace could capture unrelated tabs.
export function installTrace() {
  window.timings = []
  const idle=window.requestIdleCallback
  if (idle) window.requestIdleCallback=(cb,opts)=>idle(deadline=>{
    const t=performance.now()
    const ret=cb(deadline)
    timings.push([t,'idle',performance.now()-t])
    return ret
  },opts)
  function mark(owner, name) {
    const fn = owner[name]
    if (!fn) return
    owner[name] = function (...args) {
      const start = performance.now()
      const result = fn.apply(this,args)
      const duration = performance.now()-start
      if (name === 'createBuffer') queueMicrotask(()=>timings.push([start,'audio task remainder',performance.now()-start,args[1]/args[2]]))
      if (duration >= 1 || ['linkProgram','texSubImage2D','bufferData'].includes(name)) {
        const image=args.at(-1)
        timings.push([start,name,duration,image?.width,image?.height])
      }
      if (name === 'decodeAudioData') result?.then(()=>timings.push([start,'async decode',performance.now()-start]),()=>{})
      return result
    }
  }
  for (const key of ['compileShader','linkProgram','getProgramParameter','getShaderParameter','getUniformLocation','getActiveUniform','getActiveAttrib','texImage2D','texSubImage2D','generateMipmap','bufferData','drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']) mark(WebGL2RenderingContext.prototype,key)
  for (const key of ['drawImage','getImageData']) mark(CanvasRenderingContext2D.prototype,key)
  for (const key of ['createBuffer','decodeAudioData']) mark(BaseAudioContext.prototype,key)
  mark(Element.prototype,'getBoundingClientRect')
  mark(window.R,'render')
  if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
    new PerformanceObserver(list=>{
      for (const e of list.getEntries()) timings.push([e.startTime,'LoAF',e.duration,e.renderStart,e.styleAndLayoutStart,
        e.scripts.map(s=>[s.startTime,s.duration,s.invokerType,s.forcedStyleAndLayoutDuration,s.sourceFunctionName,s.sourceCharPosition])])
    }).observe({type:'long-animation-frame'})
  }
}

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const median = values => {
  const sorted = values.toSorted((a,b) => a-b)
  return (sorted[Math.floor((sorted.length-1)/2)] + sorted[Math.floor(sorted.length/2)])/2
}
const n = Number(process.argv[2] ?? 5)
assert(Number.isInteger(n) && n > 0)
const labels = {opening:'开场',idle:'静止',orbit:'旋转',zoom:'缩放',gift:'首次开礼',close:'关闭',giftAgain:'再次开礼',summon:'召唤',guardian:'驻场'}
const sides = ['A','B'].map(side => Array.from({length:n}, (_,i) => {
  const file = 'test-results/g2b/paired'+side+'-'+(i+1)+'.json'
  const data = JSON.parse(readFileSync(file,'utf8'))
  const chunk = data.load.assets.find(a=>a[0].startsWith('WinterCanvas-'))?.[0]
  assert(chunk)
  assert(data.rows.length === Object.keys(labels).length)
  for (const row of data.rows) {
    assert(!row.hidden && !row.trace && row.rendered > 0)
    assert(row.calls.length === row.triangles.length && row.steps.length === row.calls.length)
  }
  return {...data,chunk}
}))
const runs = sides.flat()
const conditions = run => JSON.stringify([run.env,run.renderer.slice(1),run.hz,run.usb,run.chargingStatus,run.load.saveData,run.rows[0].budget])
assert.equal(new Set(runs.map(conditions)).size,1,'Different test conditions')
assert.notEqual(sides[0][0].chunk,sides[1][0].chunk)
for (const [i, series] of sides.entries()) {
  assert.equal(new Set(series.map(run=>run.chunk)).size,1)
  console.log((i?'B':'A')+' · '+series[0].chunk+' · '+series.map(run=>run.temp).join(' / ')+' ℃\n')
}
const fmt = value => Number(value.toFixed(1))
const select = name => sides.map(series => series.map(run=>run.rows.find(row=>row.name===name)))
function table(header, summarize) {
  console.log('|场景|'+header.join('|')+'|')
  console.log('|---|'+ '---|'.repeat(header.length))
  for (const [key,label] of Object.entries(labels)) {
    const [a,b] = select(key).map(summarize)
    console.log('|'+label+'|'+a.map((v,i)=>fmt(v)+' → '+fmt(b[i])).join('|')+'|')
  }
  console.log()
}
table(['渲染 FPS','P95','P99','主线程 ms/帧','JS ms/帧','>50 ms 任务总数','最长任务 ms'], rows => {
  const tasks=rows.flatMap(r=>r.tasks)
  return [median(rows.map(r=>r.fps)),median(rows.map(r=>r.p95)),median(rows.map(r=>r.p99)),
    median(rows.map(r=>r.taskMs/r.rendered)),median(rows.map(r=>r.jsMs/r.rendered)),
    tasks.length,Math.max(0,...tasks.map(t=>t[1]))]
})
table(['Calls 中位','Calls 峰值','三角面中位','三角面峰值','最差间隔 ms','缺帧估计 %'], rows => [
  ...['calls','triangles'].flatMap(key=>[median(rows.map(r=>median(r[key]))),Math.max(...rows.flatMap(r=>r[key]))]),
  Math.max(...rows.map(r=>r.max)),median(rows.map(r=>r.missing*100)),
])
console.log('|首次开礼轮次|FPS|P95|P99|主线程 ms|JS ms|\n|---|---|---|---|---|---|')
const [a,b]=select('gift')
for (const [i,row] of a.entries()) {
  console.log('|'+(i+1)+'|'+['fps','p95','p99','taskMs','jsMs'].map(k=>fmt(row[k])+' → '+fmt(b[i][k])).join('|')+'|')
}

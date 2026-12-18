import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const median = values => {
  const sorted = values.toSorted((a,b)=>a-b)
  const i = Math.floor(sorted.length/2)
  return (sorted[i]+sorted[sorted.length-1-i])/2
}
const fmt = value => Number(value.toFixed(1))
for (const label of process.argv.slice(2)) {
  assert(/^[a-zA-Z0-9_-]+$/.test(label))
  const runs = Array.from({length:5},(_,i)=>JSON.parse(readFileSync('test-results/g2/'+label+'-'+(i+1)+'.json')))
  console.log(label, runs.map(r=>[r.temp,fmt(r.hz),fmt(r.load.first),r.load.saveData,r.renderer.slice(1)]))
  console.log('name | fps | P95 | P99 | max | worst | tasks | longest | task ms | JS ms | elapsed | heap delta MiB | lost %')
  for (const {name} of runs[0].rows) {
    const rows = runs.map(run=>run.rows.find(row=>row.name===name))
    const tasks = rows.flatMap(r=>r.tasks)
    const med = key => median(rows.map(row=>row[key]))
    console.log('|'+name+'|'+[med('fps'),med('p95'),med('p99'),med('max'),Math.max(...rows.map(r=>r.max)),
      tasks.length,Math.max(0,...tasks.map(t=>t[1])),med('taskMs'),med('jsMs'),med('elapsed'),
      median(rows.map(r=>(r.heapAfter-r.heapBefore)/1048576)),med('missing')*100].map(fmt).join('|')+'|')
  }
}

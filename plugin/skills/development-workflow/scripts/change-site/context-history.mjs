// Store only bounded numeric summaries inside the existing per-task cache.
const valid=n=>Number.isSafeInteger(n)&&n>=0
const kinds=new Set(['initial','resume','delta','reread','legacy'])
export const historyLimit=30
function counters(value){
 if(!value)return
 const {input,cached,output}=value
 if([input,cached,output].every(valid)&&cached<=input)return {input,cached,output}
}
const timestamp=at=>typeof at==='string'&&/^\d{4}-\d\d-\d\dT[\d.:]+Z$/.test(at)&&Number.isFinite(Date.parse(at))?at:null
export function measurements(task){
 const rows=Array.isArray(task.measurements)?task.measurements:[]
 const safe=rows.filter(r=>kinds.has(r?.kind)&&valid(r.selected)).slice(-historyLimit).map(r=>({
  kind:r.kind,at:timestamp(r.at),selected:r.selected,total:valid(r.total)?r.total:null,actual:counters(r.actual)
 }))
 if(!safe.length&&valid(task.selected)&&valid(task.total))safe.push({kind:'legacy',selected:task.selected,total:task.total,at:timestamp(task.contextAt)})
 if(safe.length&&task.contextId&&task.actual?.contextId===task.contextId)safe.at(-1).actual=counters(task.actual)
 return safe
}
export function measured(cache,entry){
 return [...measurements(cache),entry].slice(-historyLimit)
}

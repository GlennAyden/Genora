// node performance-budget.mjs baseline.json previous.json current.json
// Each file contains {profile, samples: {metric: [values...]}}.
// Keep device, browser, build mode, fixture, cache policy and scenario in the profile.
// Split cold loads, revisits, in-app transitions, filter reset and build timings.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
export function stats(input){
 if(!Array.isArray(input)||input.length<3||input.some(x=>!Number.isFinite(x)||x<0))return null
 const a=[...input].sort((a,b)=>a-b)
 return {min:a[0],median:(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2,max:a.at(-1)}
}
export function budget(baseline,previous,current){
 const batches=[baseline,previous,current]
 const same=baseline.profile&&batches.every(x=>x?.profile===baseline.profile)
 const keys=new Set(batches.flatMap(b=>Object.keys(b?.samples||{})))
 return Array.from(keys,metric=>{
  const values=batches.map(b=>stats(b?.samples?.[metric]))
  const complete=same&&values.every(Boolean)&&values[0].median>0
  const exceeds=x=>x.median>values[0].median*1.2
  const status=!complete?'insufficient':values.slice(1).every(exceeds)?'warning':exceeds(values[2])?'watch':'ok'
  return {metric,status,values}
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const files=process.argv.slice(2)
 if(files.length!==3)throw Error('Supply baseline, previous and current batch files')
 console.log(JSON.stringify(budget(...files.map(f=>JSON.parse(readFileSync(f,'utf8')))),null,2))
}

import {screenScope} from './experience-model.mjs'
import {distinct,featureRows} from './feature-model.mjs'

// A scope is an in-memory projection of the same passport and test mappings as Features.
// No parameter means the full project. An unresolved ID must never silently widen it.
export function featureRouteScope(m,params=new URLSearchParams(location.search)){
 const screen=params.get('screen')
 if(screen&&params.get('scope')==='screen')return screenScope(m,screen)
 const id=params.get('feature')
 if(!id)return null
 const f=featureRows(m,id)[0]
 if(!f)return {id,missing:true,scope:{screens:[]}}
 const mapped=m.content.passports?.[id]?.scope||{}
 const union=(key,ids=[])=>distinct([...(mapped[key]||[]),...ids])
 const cases=union('cases',f.rows.flatMap(row=>row.caseIds))
 const selected=new Set(cases)
 const impact=m.content.testing?.impact
 return {id,name:f.name,scope:{
  ...mapped,screens:union('screens',f.screens),tasks:union('tasks',f.taskIds),
  endpoints:union('endpoints',f.endpointIds),cases,findings:f.findings.map(x=>x.id),
  evidence:union('evidence')
 },testImpact:impact&&{items:(impact.items||[]).filter(x=>selected.has(x.caseId)),limits:impact.limits}}
}

export function scopedRows(rows,filter,key){
 if(!filter)return rows||[]
 const selected=new Set(filter.scope[key])
 return (rows||[]).filter(x=>selected.has(x.id))
}

export function runtimeScope(m,group,id){
 if(!id||group?.point!==32)return null
 const target=m.targets?.find(t=>t.id===id)
 const runs=new Set((m.runs||[]).filter(run=>run.platformId===id).map(run=>run.id))
 return {id,name:target?.name,missing:!target&&!runs.size&&!group.items.some(row=>row.platformId===id),items:group.items.filter(row=>row.platformId===id||runs.has(row.id))}
}

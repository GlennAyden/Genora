// Only a task focus can inherit a feature's thumbnail and progress.
// The same ID can legitimately appear in other record types.
export function focusOwner(focus,items){
 if(!focus?.id||!focus.href?.startsWith('?view=Tasks&')||!focus.taskIds?.includes(focus.id))return null
 const matches=items.filter(f=>f.taskIds?.includes(focus.id))
 return matches.length===1&&!matches[0].ambiguous&&matches[0].id?matches[0]:null
}

export function upcomingMilestone({progress}){
 if(!progress||progress.unknown||progress.done==null||progress.total==null)return true
 return progress.done<progress.total
}

export function runtimeProof(runtimes,target){
 if(!target)return []
 const runs=new Set()
 for(const r of runtimes||[]){
  if(r.platformId===target&&!r.history&&r.runId&&r.runtime&&r.runtime!=='contract'&&r.level==='verified')runs.add(r.runId)
 }
 return [...runs]
}

export function recordedCases(cases,target){
 // A multi-target case verdict does not describe an individual target.
 const local=cases.filter(r=>r.declared&&r.targets?.length&&r.targets.every(t=>t.targetId===target))
 if(!local.length)return 'Not assessed'
 const passed=local.filter(r=>r.status==='Passed').length
 return passed===local.length?passed+' passed':passed+' of '+local.length+' passed'
}

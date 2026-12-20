import {reviewDecision} from './outcome-review.mjs'
const list=value=>Array.isArray(value)?value:[]

// Milestone labels are presentation only. Require a recorded task, change
// or feature identity when projecting a review into a restricted view.
export function visiblePhases(reviews,{task,change,filter,rows}={}){
 if(filter?.missing||filter?.kind==='screen')return []
 const tasks=rows&&new Set(rows.map(t=>t.id))
 const direct=change&&new Set(list(change.directIds))
 const scoped=filter&&new Set(list(filter.scope?.tasks))
 return list(reviews).filter(phase=>{
  const ids=list(phase?.taskIds)
  if(!ids.length)return false
  if(task&&!ids.includes(task.id))return false
  if(tasks&&!ids.some(id=>tasks.has(id)))return false
  if(change){
   if(phase.changeId?phase.changeId!==change.id:!ids.every(id=>direct.has(id)))return false
  }
  if(filter&&(!list(phase.featureIds).includes(filter.id)||!ids.every(id=>scoped.has(id))))return false
  return true
 })
}

// Task counts cannot establish integration or goal acceptance.
export function phaseSummary(phase){
 const checks=list(phase.checks)
 const {open,status:computed}=reviewDecision(checks)
 const status=phase.status==='ready'&&(computed!=='ready'||phase.outstanding?.length)?'review':phase.status
 const label=({ready:'Ready',blocked:'Blocked',review:'Needs review'})[status]||'Unknown'
 const next=phase.next
 const available=list(next?.availableTaskIds)
 const partial=available.length&&available.length<list(next?.taskIds).length
 const forward=next?.status==='final'?(status==='ready'&&phase.goal?.status==='ready'?'Goal evidence verified':
  phase.goal?.status==='blocked'?'Goal blocked':'Final goal check pending'):
  next?.status==='ready'&&status!=='ready'?'Current phase needs review':
  next?.status?['Next',next.milestone,({ready:partial?available.length+' of '+next.taskIds.length+' tasks available':'Ready',blocked:'Blocked',review:'Needs review'}[next.status]||'Unknown')].filter(Boolean).join(' · '):''
 return {label,status,open,forward}
}

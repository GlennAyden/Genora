import React from 'react'
import {recordURL} from './record-links.mjs'
import {milestoneURL} from './task-trace.mjs'
import {visiblePhases,phaseSummary} from './phase-ui.mjs'
import './phase-ui.css'

function Review({phase,index,m,task}){
 const {label,status,open,forward}=phaseSummary(phase)
 const name=phase.milestone||'No milestone'
 const next=phase.next
 function ref(id){
  if(id===task?.id)return <span key={id}>{id}</span>
  const t=index.tasks.get(id)
  const type=index.types.get(id)
  const href=t?milestoneURL(t):type?recordURL(type,id,m):null
  return href?<a key={id} href={href}>{id}</a>:<span key={id}>{id}</span>
 }
 return <details className="phase-review" data-phase-review={name} data-phase-change={phase.changeId} data-phase-status={status}>
  <summary>
   <strong>Phase check · {label}</strong> · {name}{phase.changeId&&<> · {phase.changeId}</>}
   {forward&&<span data-phase-next={next.status}>{forward}</span>}
  </summary>
  <div className="phase-body">
   <div className="phase-links">Tasks {phase.taskIds.map(ref)}</div>
   {(open.length?open:phase.checks||[]).map(row=><div data-phase-check={row.code} key={row.code}>
    <strong>{row.message||row.code}</strong>
    {open.length>0&&row.action&&<span> {row.action}</span>}
    {!!row.ids?.length&&<div className="phase-links">{[...new Set(row.ids)].map(ref)}</div>}
   </div>)}
   {next?.reason&&<div>{next.reason}</div>}
   {phase.goal&&status==='ready'&&<div data-goal-outcome={phase.goal.status}>
    {phase.goal.status!=='ready'&&<span>{phase.goal.action}</span>}
    <div className="phase-links">{phase.goal.ids.map(ref)}</div>
   </div>}
   {!!next?.taskIds?.length&&<div className="phase-links">Next tasks {next.taskIds.map(ref)}</div>}
  </div>
 </details>
}

const indexes=new WeakMap()
function Summary({m,items,task}){
 if(!indexes.has(m))indexes.set(m,{
  types:new Map((m.content.registry?.entries||[]).map(r=>[r.id,r.type])),
  tasks:new Map((m.tasks||[]).map(t=>[t.id,t]))
 })
 const index=indexes.get(m)
 const render=phase=><Review key={JSON.stringify([phase.changeId,phase.milestone,phase.taskIds])} {...{phase,index,m,task}}/>
 return <div className="phase-reviews">
  {items.slice(0,4).map(render)}
  {items.length>4&&<details><summary>More phase checks · {items.length-4}</summary>{items.slice(4).map(render)}</details>}
 </div>
}

export function PhaseReviews({m,task,change,filter,rows}){
 const items=visiblePhases(m.content?.phaseReviews,{task,change,filter,rows})
 return items.length?<Summary {...{m,items,task}}/>:null
}

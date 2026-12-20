import React from 'react'
import {TaskLink} from './development-roadmap.jsx'

const columns={
 desktop:['ID','Task','Status','Milestone','Change','After','Platform','Milestone progress'],
 tablet:['ID','Task  /  Change','Status','Milestone','After','Progress'],
 phone:['Task  /  Status & dependency']
}

function Prerequisites({row,state:s}){
 const edges=s.incoming.get(row.task)||[]
 if(!row.prerequisites.length)return <span aria-label="No prerequisites">—</span>
 return row.prerequisites.map((id,i)=>{
  const edge=edges.find(e=>e.from===id)
  const task=s.tasks.get(id)
  const reason=edge?.issue||(edge?.external?'Outside this scope':null)
  return <React.Fragment key={id}>{i>0&&', '}
  {task&&edge&&!reason?<TaskLink state={s} task={task} origin={'after-'+row.task} className="gdb-after" aria-label={'After '+id}>{id}</TaskLink>:
  <span title={reason||'Unavailable prerequisite'}>{id}{reason&&' · '+reason}</span>}
  </React.Fragment>
 })
}

function TaskRecord({row,state:s,format}){
 const task=s.tasks.get(row.task)
 const desktop=format==='desktop'
 const milestone=row.milestoneId||'No milestone'
 const name=milestone!==row.milestone&&row.milestone
 const change=row.changeIds.join(', ')||'No change'
 const p=row.milestoneProgress
 const progress=!row.milestoneId?'—':p==null?'Unavailable':p.total?p.done+' / '+p.total:'No active tasks'
 const target=row.target||'Not recorded'
 const title=<TaskLink state={s} task={task} className="gdb-title" origin="list" aria-label={task.id+' '+task.title}>{task.title}</TaskLink>
 const badge=<span className="gdb-badge">{row.label}</span>
 const after=<Prerequisites row={row} state={s}/>
 const arrow=<span className="gdb-arrow" aria-hidden="true">›</span>
 return <div role="row" className="gdb-row" data-task={task.id} data-label={row.label}
  aria-current={s.active?.id===task.id?'true':undefined}>
 {format==='phone'?<div role="cell" className="gdb-lines">
 <div><span className="gdb-id">{task.id}</span>{title}{arrow}</div>
 <div>{badge}<span title={name||undefined}>{milestone}  ·  {target}{row.prerequisites.length>0&&<>  ·  ← {after}</>}</span></div>
 <div>{change}　/　{row.milestoneId?progress+' in milestone':'No milestone'}</div>
 </div>:<>
 <div role="cell" className="gdb-id">{task.id}</div>
 <div role="cell">{title}{!desktop&&<span className="gdb-meta">{change}　·　{target}</span>}</div>
 <div role="cell">{badge}</div>
 <div role="cell" title={name||undefined}>{milestone}{desktop&&name&&'  '+name}</div>
 {desktop&&<div role="cell">{change}</div>}
 <div role="cell">{after}</div>
 {desktop&&<div role="cell">{target}</div>}
 <div role="cell" className="gdb-progress">{progress}{arrow}</div>
 </>}
 </div>
}

export default function TaskTable({state,view,format}){
 return <div role="table" aria-label="Tasks" className="gdb-table">
 <div role="row" className="gdb-heading">
 {columns[format].map(name=><span key={name} role="columnheader">{name}</span>)}
 </div>
 {view.rows.map(row=><TaskRecord key={row.task} state={state} row={row} format={format}/>)}
 </div>
}

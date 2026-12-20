import React,{useEffect} from 'react'
import {useDevelopment} from './development-ui.jsx'
import {Button,Row} from './workspace-ui.jsx'

export const panelTitles={
 tasks:'Tasks',guide:'Implementation guide',flow:'Implementation flow',handoff:'Handoff',links:'Stage links',actual:'Plan vs actual',
 checks:'Checks',examples:'Source states',goal:'Goal status',more:'More',permission:'Permission required',retest:'Mobile retest',
 reset:'Reset demo?',reopen:'Reopen this task?'
}
export const ratio=p=>p?.done!=null&&p.total!=null&&!p.unknown?p.done+'/'+p.total:null
const text=items=>items.filter(v=>v!=null&&v!=='').join(' · ')
const refs=items=>items?.map(r=>r.id).filter(Boolean).join(', ')

export function TaskList({panel=false}){
 const {pageData:page,follow}=useDevelopment()
 const {groups,execution,actions,example}=page
 const tasks=new Map(execution.map(t=>[t.taskId,t]))
 useEffect(()=>{
  if(!panel||!example)return
  function key(e){
   if(e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.shiftKey||e.metaKey||e.isComposing||
    e.target.closest('input,select,textarea,[contenteditable]')||!/^[0-9]$/.test(e.key))return
   const id='T'+String(Number(e.key)||10).padStart(2,'0')
   const btn=document.querySelector('.gdi9-panel [data-task-row="'+id+'"]')
   if(btn){e.preventDefault();btn.click()}
  }
  window.addEventListener('keydown',key)
  return ()=>window.removeEventListener('keydown',key)
 },[panel,example])
 return <div className="gdi9-list">
 <div className="gdi9-pair"><h2>{panel?ratio(page.scope?.progress)||'Progress unavailable':'Tasks'}</h2>
 <Button data-return={panel?undefined:'implementation-all'} disabled={!actions.allTasks}
 onClick={()=>follow(actions.allTasks)}>All tasks ↗</Button></div>
 {!groups.length&&<p>{page.reason||'No tasks available.'}</p>}
 {groups.map(g=>{
  const title=g.kind==='ungrouped'?'No milestone':g.kind==='archive'||g.name===g.id?g.name:g.id+'　/　'+g.name
  return <div className="gdi9-group" key={g.id} data-group={g.id} data-progress={ratio(g.progress)} role="group" aria-label={title}>
  <div className="gdi9-pair"><span>{title}</span><span>{ratio(g.progress)??'—'}</span></div>
  {g.taskIds.map(id=>{
   const t=tasks.get(id)
   if(!t)return null
   const active=id===page.focus?.taskId
   const label=t.state||t.label||t.status||'Unknown'
   const dest=active&&page.actions.task||t.destination
   return <button key={id} className="gdi9-row" data-label={label} data-task-row={id}
    aria-current={active?'step':undefined} title={t.reason||undefined}
    aria-keyshortcuts={example?id.slice(-1):undefined} aria-haspopup="dialog"
    data-return={panel?undefined:'implementation-'+id} disabled={!dest} onClick={()=>follow(dest)}>
    <span>{id}</span><span>{t.title}</span><span>{label}</span>
   </button>
  })}
  </div>
 })}
 </div>
}

function Checks({page,show}){
 const {follow,openStageWorkspace}=useDevelopment()
 const {actions,detail,batch,repairs,phases,issues}=page
 return <>
 <p>Review the selected task and the full batch before continuing to the next phase.</p>
 {detail?.completion?.checks.map((check,i)=><Row key={i} title={check.reason} detail={refs(check.refs)}
 onClick={check.action?()=>openStageWorkspace(check.action):undefined}/>)}
 {page.example&&page.stage==='finished'&&<Button onClick={()=>show('retest')}>Review required</Button>}
 {issues.map((issue,i)=><p key={i}>{issue.reason}</p>)}
 <h3>Validation batches</h3>
 {!batch.length&&<p>No batch is recorded for these tasks. Individual results remain separate.</p>}
 {batch.map(b=><div className="gdi9-record" key={b.id} data-batch={b.id} data-status={b.status}>
 <h3>{text([b.id,b.revision,b.status])}</h3>
 <small>{text([b.completedAt,b.taskIds.join(', ')])}</small>
 {b.runIds.length>0&&<p>Runs · {b.runIds.join(', ')}</p>}
 {b.failedRunIds.length>0&&<p>Failures · {b.failedRunIds.join(', ')}</p>}
 {b.issues.map((check,i)=><p key={i}>{check.reason}</p>)}
 </div>)}
 {repairs.length>0&&<h3>Repairs</h3>}
 {repairs.map(r=><div key={r.taskId} className="gdi9-record" data-repair={r.taskId}>
 <h3>{text([r.taskId,r.cause])}</h3>
 {r.failed.map((p,i)=><p key={i}>{text([p.caseId,p.runId,p.target?.name,p.result,p.historical?'Historical':null])}</p>)}
 {r.repair&&<p>{r.repair}</p>}
 {r.changes.length>0&&<p>Related changes · {refs(r.changes)}</p>}
 {r.regressionCaseIds.length>0&&<p>Regression cases · {r.regressionCaseIds.join(', ')}</p>}
 <small>{r.rerun?'Full rerun · '+r.rerun.id:'No confirmed full rerun'}{r.review&&' · Review '+r.review.id}</small>
 </div>)}
 <h3>Phase checks</h3>
 {!phases.length&&<p>No milestones are recorded for this scope.</p>}
 {phases.map(phase=><div key={phase.id} className="gdi9-record" data-phase={phase.id} data-status={phase.status}>
 <h3>{text([phase.milestone,phase.status])}</h3>
 <small>{phase.taskIds.join(', ')}</small>
 {phase.checks.map((c,i)=><p key={i} data-check={c.code}>{text([c.reason||c.code,refs(c.refs),c.status])}</p>)}
 <p>Next · {text([phase.next,phase.availableTaskIds.join(', ')])}</p>
 </div>)}
 <div className="gw-bar">
 {actions.task&&<Button data-task-tab="evidence" onClick={()=>follow(actions.task)}>Task evidence</Button>}
 {actions.quality&&<Button onClick={()=>openStageWorkspace(actions.quality)}>Quality</Button>}
 {actions.validation&&<Button onClick={()=>follow(actions.validation)}>Final validation</Button>}
 </div></>
}

function Actual({page}){
 const {follow}=useDevelopment()
 const {attempts,scope,execution,actions,detail}=page
 return <>
 <h3>Tasks · {ratio(scope?.progress)||'Progress unavailable'}</h3>
 {detail?.detail?.goal&&<p>{detail.detail.goal}</p>}
 {attempts.map(a=><div className="gdi9-record" key={a.id} data-history={a.id}>
 <h3>{text(['Attempt '+a.id,a.revision,a.status])}</h3>
 <small>{text([a.current?'Current attempt':'Historical',a.at])}</small>
 {a.summary&&<p>{a.summary}</p>}
 {a.comparison&&<p>Laptop {a.comparison.expected} · Phone {a.comparison.actual??'Not reported'}
 {a.comparison.deltaSeconds!=null&&' · '+a.comparison.deltaSeconds+' seconds difference'}</p>}
 {a.repair&&<p>{a.repair}</p>}
 </div>)}
 {execution.map(t=><Row key={t.taskId} title={text([t.taskId,t.title])}
  detail={t.reason||refs(t.blockedBy)||t.lastResult?.result} note={t.label}
  onClick={t.destination?()=>follow(t.destination):undefined}/>)}
 {actions.planning&&<Button onClick={()=>follow(actions.planning)}>Open plan</Button>}
 </>
}

function Summary({page,show,kind}){
 const {follow}=useDevelopment()
 const {actions,scope,goal}=page
 return <>
 <h3>{text([page.work?.id,page.title])}</h3>
 <p>{text([ratio(scope?.progress)||'Progress unavailable',scope?.remaining!=null?scope.remaining+' tasks left':null])}</p>
 <p>{goal?.passed!=null&&goal.total!=null?goal.passed+' of '+goal.total+' criteria passed.':'Criterion results are unavailable.'}
 {' '}Finishing tasks alone does not confirm the goal.</p>
 {goal?.openIds?.length>0&&<p>Open criteria · {goal.openIds.join(', ')}</p>}
 {page.execution.filter(t=>t.blockedBy.length||t.label==='Blocked').map(t=>
 <Row key={t.taskId} title={text([t.taskId,t.title])} detail={t.reason||refs(t.blockedBy)} note={t.label}
  onClick={t.destination?()=>follow(t.destination):undefined}/>)}
 <Button onClick={()=>show('checks')}>Checks</Button>
 {kind==='handoff'&&actions.handoff&&<Button onClick={()=>follow(actions.handoff)}>Open handoff</Button>}
 {actions.validation&&<Button kind="primary" onClick={()=>follow(actions.validation)}>Final validation</Button>}
 </>
}

function Menu({kind,page,show}){
 const {openStageContext,openStageWorkspace,openSettings,demo,follow}=useDevelopment()
 const {actions}=page
 function menu(keys){
  return keys.map(k=><Row key={k} title={k==='examples'&&!demo?'Sources':panelTitles[k]} onClick={()=>show(k)}/>)
 }
 if(kind==='guide')return <>
 <p>Open a task to inspect its steps and evidence. Compare attempts before reviewing the goal.</p>
 {page.example&&<Row title="1–9, 0 · Task shortcuts" detail="Use T to open the task list. N opens step 4 in the repair example."/>}
 <Row title="Q · Quick view" detail="E · Evidence, Esc · Close"/>
 <Row title="P · Planning" detail="F · Final validation, L · Theme, V · Views"/>
 {menu(['flow'])}</>
 if(kind==='flow')return <>
 <p>Inspect progress, compare attempts, review the full batch and check the remaining criteria.</p>
 {menu(['tasks','actual','checks','goal','links'])}</>
 if(kind==='more')return <>{menu(['links','checks','examples','goal','handoff'])}</>
 if(kind==='examples')return <>
 <p>{text([page.title,page.revision,page.state])}</p>
 {page.reason&&<p>{page.reason}</p>}
 {page.issues.map((issue,i)=><p key={i}>{issue.reason}</p>)}
 {page.example&&<p>The Mobile example keeps the failed attempt, the repair and its retest separate. Only a confirmed review updates progress in this simulation.</p>}
 <Button onClick={()=>openSettings('Developer Tools')}>Developer Tools</Button>
 {demo&&page.canSimulate&&<Button onClick={()=>show('reset')}>Reset demo…</Button>}</>
 return <>
 <Row title="Stage context" onClick={openStageContext}/>
 {Object.entries({planning:'Planning',allTasks:'All tasks',validation:'Final validation',handoff:'Handoff',history:'Change history'})
  .map(([k,label])=>actions[k]&&<Row key={k} title={label} onClick={()=>follow(actions[k])}/>)}
 <Row title="Workspace" onClick={()=>openStageWorkspace(actions.workspace)}/>
 <Button onClick={()=>openSettings('Developer Tools')}>Developer Tools</Button>
 </>
}

export function ImplementationPanel({kind,show,apply}){
 const {pageData:page,close,follow}=useDevelopment()
 const reset=kind==='reset'
 return <div className="gw-stack gdi9-panel" data-panel={kind}>
 {kind==='tasks'?<TaskList panel/>:kind==='actual'?<Actual page={page}/>:
 kind==='checks'?<Checks page={page} show={show}/>:
 kind==='goal'||kind==='handoff'?<Summary page={page} kind={kind} show={show}/>:
 kind==='permission'?<>
 <p>The Mobile repair needs permission to read the latest saved revision. No project permission changes in this simulation.</p>
 <Button onClick={close}>Back to paused task</Button></>:
 kind==='retest'?<>
 <p>Finish all repair steps before reviewing a Mobile retest. A Web result alone cannot confirm this task.</p>
 {page.detail?.reproduction&&<p>{text([page.detail.reproduction.caseId,page.detail.reproduction.criterionId,page.detail.reproduction.instructions])}</p>}
 {page.actions.task&&<Button data-task-tab="evidence" onClick={()=>follow(page.actions.task)}>View evidence</Button>}</>:
 reset||kind==='reopen'?<>
 <p>{reset?'Restore the original example and discard the simulated changes? Your project remains unchanged.':
 'Reopening starts a new simulated attempt. Previous results remain in history and dependent tasks must wait again.'}</p>
 <div className="gw-bar"><Button onClick={close}>Cancel</Button>
 <Button kind="primary" disabled={!page.canSimulate} onClick={()=>apply(kind)}>{reset?'Reset demo':'Reopen task'}</Button></div></>:
 <Menu kind={kind} page={page} show={show}/>}
 </div>
}

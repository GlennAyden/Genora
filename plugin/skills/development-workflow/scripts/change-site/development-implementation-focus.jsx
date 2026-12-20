import React from 'react'
import {Button} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {ratio} from './development-implementation-panels.jsx'

const join=parts=>parts.filter(Boolean).join('  ·  ')
const status={
 repair:'Repair in progress',paused:'Waiting for permission',step4:'Final step',
 finished:'Retest required',retested:'Mobile retest passed',review:'Review task',
 confirmed:'Task complete',reopened:'New evidence required'
}
function CurrentStep({small,page,attempt,row}){
 const {stage,historical,focus,steps,detail,example,reviewPreview}=page
 const step=steps.find(s=>s.current)
 const name=focus.stepLabel||step?.title
 let title=historical?'Historical attempt':row.state||row.label
 let text=historical?attempt?.cause:step?.note||step?.result||row.reason||detail?.detail?.goal
 let subtitle=historical?attempt?.status:name
 if(example){
  const comparison=attempt?.comparison
  if(historical){
   title='Historical result'
   subtitle=join([attempt.status,attempt.revision])
   text=comparison?.deltaSeconds?('The phone resumed '+comparison.deltaSeconds+' seconds early. The task was reopened to read the latest saved revision.'):attempt.summary
  }else{
   title=status[stage]
   subtitle=name||attempt?.summary
   if(stage==='repair')text='Keep the newest saved revision when the phone has an older position.'
   if(stage==='paused')text='The demo is paused. Review the permission needed for the Mobile repair before resuming.'
   if(stage==='finished')text='All steps are done. A matching Mobile result is still required.'
   if(stage==='retested')text='Review the result before marking the task complete. Dependent tasks are still on hold.'
   if(stage==='review'&&reviewPreview){
    subtitle='Proposed progress · '+(ratio(reviewPreview.progress)||'Not available')
    text=join([row.milestoneId+' '+(ratio(reviewPreview.milestoneProgress)||'—'),...reviewPreview.readyTaskIds.map(id=>id+' Ready')])
   }
   if(stage==='confirmed')text='Review the remaining criteria before closing this development.'
   if(stage==='reopened')text='Earlier results are historical. This revision has no matching Mobile result.'
  }
 }
 const compact=small&&example&&stage==='repair'&&!historical
 return <div className="gdi9-step" aria-live="polite">
 <h3>{compact?subtitle:title||'Task progress'}</h3>
 {!compact&&subtitle&&<strong>{subtitle}</strong>}
 {text&&<p>{text}</p>}
 {!historical&&reviewPreview?.blockers.map((issue,i)=><p key={i}>{issue.reason}</p>)}
 </div>
}

function Comparison({page,attempt}){
 const current=attempt?.comparison||page.comparison
 if(!current)return null
 // A historical result can illustrate the repair, but never fill a missing result for a new revision.
 const prior=page.stage==='repair'&&!page.historical&&page.attempts.find(a=>a.id===attempt?.priorId)?.comparison
 const result=current.actual==null&&prior?prior:current
 const label=result===prior?'Last run':'Phone'
 return <div className="gdi9-metrics" data-result-revision={result.revision}>
 <div><small>Laptop save</small><strong>{current.expected??'—'}</strong></div>
 <div><small>{label} · {result.revision}</small><strong>{result.actual??'No result'}</strong></div>
 </div>
}

function AttemptHistory({page,small,apply,show}){
 const {follow}=useDevelopment()
 const {attempts,selectedAttemptId,stage,example,detail}=page
 const test=detail?.reproduction
 const badge=example?test?.label?.replace(/^Test /,''):test?.caseId
 const early=['repair','paused','step4','finished'].includes(stage)
 function choose(item){
  if(example)apply('attempt',item.id)
  else follow(item.destination)
 }
 const buttons=attempts.map(item=>{
  const label=example&&early&&item.id===page.latestAttemptId?'Repair':item.status||item.revision||'View'
  const selected=selectedAttemptId===item.id
  return <Button key={item.id} kind={selected?'selected':''} aria-pressed={selected} data-return={'implementation-attempt-'+item.id}
   disabled={!example&&!item.destination} onClick={()=>choose(item)}>{item.id}  {label}</Button>
 })
 const controls=<div className="gdi9-attempts">
 {buttons}
 {example&&early&&<Button data-return="implementation-attempt-retest" onClick={()=>{
  if(stage==='finished'&&page.canSimulate)apply('retest')
  else show('retest')
 }}> {page.latestAttemptId}  Retest</Button>}
 </div>
 if(small)return controls
 return <div className="gdi9-history"><div className="gdi9-pair">
 <h3>Attempt history</h3><small>{[badge,test?.criterionId].filter(Boolean).join('  /  ')}</small></div>
 {controls}</div>
}

function Controls({page,apply,show}){
 if(!page.example)return null
 if(page.historical)return <div className="gdi9-controls">
 <Button data-return="implementation-actual-history" onClick={()=>show('actual')}>Compare</Button>
 <Button kind="primary" data-return="implementation-current" onClick={()=>apply('repair')}>Current attempt</Button>
 </div>
 const choices={
  repair:[['pause','Pause'],['step4','Step 4']],
  paused:[['permission','Permission'],['resume','Resume demo']],
  step4:[['checks','Checks'],['finish','Finish steps']],
  finished:[['checks','Checks'],['retest','Retest']],
  retested:[['actual','Compare'],['review','Review task']],
  review:[['cancel','Cancel'],['confirm','Confirm']],
  confirmed:[['reopen','Reopen'],['goal','Goal status']],
  reopened:[['checks','Checks'],['reset','Reset demo…']]
 }
 const actions=choices[page.stage]
 if(!actions)return null
 return <div className="gdi9-controls">
 {actions.map(([action,label],i)=>{
  const panel=['permission','checks','actual','reopen','goal','reset'].includes(action)
  const disabled=(!panel||action==='reopen'||action==='reset')&&(!page.canSimulate||action==='confirm'&&!page.reviewPreview?.canConfirm)
  return <Button key={i} kind={i?'primary':''} disabled={disabled} aria-haspopup={panel?'dialog':undefined}
   data-return={'implementation-'+action+(panel&&!['permission','reopen','reset'].includes(action)?'-control':'')}
   aria-keyshortcuts={action==='step4'?'N':undefined} onClick={()=>panel?show(action):apply(action)}>{label}</Button>
 })}
 </div>
}

export function ExecutionFocus({small,show,apply}){
 const {pageData:page,follow,data}=useDevelopment()
 const {selectedAttemptId,focus,steps,attempts,actions,example,stage,historical}=page
 const row=page.execution.find(t=>t.taskId===focus.taskId)
 const attempt=attempts.find(a=>a.id===selectedAttemptId)
 const group=page.groups.find(g=>g.id===row?.milestoneId)
 const done=steps.filter(s=>s.status==='Done').length
 const target=focus.target?.name||row?.target
 const subtitle=join([attempt&&'Attempt '+attempt.id,attempt?.revision,steps.length&&done+' of '+steps.length+' steps done'])
 const unavailable=page.detail?.availability?.evidence==='denied'
 const hint=unavailable?'Evidence access is restricted.':data.snapshot.offline?'Offline · Showing recorded results only.':
  historical?'Historical attempt. The current attempt has not changed.':
  example?'Review a simulated result. No task runs here.':'Read only. Review the recorded steps and evidence.'
 const paused=example&&!historical&&stage==='paused'
 const history=!!attempts.length&&<AttemptHistory small={small} page={page} apply={apply} show={show}/>
 const controls=<Controls page={page} apply={apply} show={show}/>
 if(!row)return <div className="gdi9-empty">The selected task is unavailable.</div>
 return <>
 <div className="gdi9-focus">
 <div className="gdi9-pair"><span>{[group?.kind==='milestone'&&group.id,focus.taskId,target].filter(Boolean).join('　/　')}</span>
 <span className="gdi9-badge">{historical?attempt?.status:paused?'Paused':row.state||row.label||'Unknown'}</span></div>
 <h2>{row.title}</h2>
 {subtitle&&<p className="gdi9-meta">{subtitle}</p>}
 {steps.length>0&&<div className="gdi9-track" role="img" aria-label={focus.stepPosition?'Step '+focus.stepPosition+' of '+steps.length:'No active step'}>
 {steps.map((s,i)=><span key={i} data-done={s.status==='Done'} data-current={s.current}/>)}</div>}
 <CurrentStep page={page} row={row} attempt={attempt} small={small}/>
 {example&&<Comparison page={page} attempt={attempt}/>}
 <div className="gdi9-detail">
 <Button data-return="implementation-quick" aria-keyshortcuts="Q" aria-haspopup="dialog" disabled={!actions.task}
 onClick={()=>paused?show('permission'):follow(actions.task)}>Quick view</Button>
 <Button data-return="implementation-evidence" data-task-tab="evidence" aria-keyshortcuts="E" aria-haspopup="dialog"
 disabled={!actions.task||unavailable} onClick={()=>follow(actions.task)}>Evidence</Button>
 </div>
 {!small&&history}
 {(!small||unavailable||data.snapshot.offline||historical)&&<p className="gdi9-hint">{hint}</p>}
 {!small&&controls}
 </div>
 {small&&<>{history}{controls}</>}
 </>
}

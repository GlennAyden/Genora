import React from 'react'
import {records,caption} from './product-data.mjs'
import {statusLabel} from './ui-labels.mjs'
import {recordURL,scopedLink} from './record-links.mjs'
import {Time} from './studio-time.jsx'
import {changeActivity} from './feature-index.mjs'
import {inScope,nextAction,purpose,runLink,targetName,readinessLabel} from './feature-action.mjs'
import {Checklist} from './feature-readiness.jsx'
import {outcome} from './feature-results.jsx'
import './feature-quick.css'

const join=(...values)=>values.filter(Boolean).join(' · ')
function Requirements({f,m}){
 const criteria=records(m.criteria),verified=new Set(m.content.verifiedCriteria)
 const remaining=new Set(f.criteria)
 const criterion=id=><p key={id}><b>{id}</b> · {criteria.get(id)?.text} <small>{verified.has(id)?'Verified':'Unverified'}</small></p>
 return <>
  {f.goalIds?.length>0&&<p>Goals · {f.goalIds.map(id=><a key={id} href={recordURL('goals',id)}>{caption(m.goals?.find(x=>x.id===id))||id}</a>)}</p>}
  {!f.requirements.length&&<p>No requirements mapped yet.</p>}
  {f.requirements.map(r=>{
   const ids=f.criteria.filter(id=>criteria.get(id)?.requirementId===r.id)
   ids.forEach(id=>remaining.delete(id))
   return <section key={r.id}><strong>{r.id} · {r.text}</strong>{ids.map(criterion)}</section>
  })}
  {[...remaining].map(criterion)}
 </>
}
function Tests({f,platform}){
 const shown=new Set(f.runs.map(x=>x.caseId))
 const items=[...f.runs,...f.open]
 return <>
  {!f.cases.length&&<p>No test cases mapped.</p>}
  {platform&&!f.runs.some(x=>x.platformId===platform)&&<p>No results recorded for {targetName(f,platform)}.</p>}
  {f.cases.filter(id=>!shown.has(id)).map(id=><p key={id}><a href={recordURL('cases',id)}>{id}</a> · No results recorded</p>)}
  {[true,false].map(local=>{
   const selected=items.filter(x=>inScope(x,platform)===local)
   if(!selected.length)return null
   return <section className="ft-results-list" key={String(local)}>
    {!local&&<strong>Other platforms</strong>}
    {selected.map((x,i)=><p key={i}>{x.caseId?
     <><a href={runLink(x)}>{join(x.runId,outcome([x]))}</a><span>{join(targetName(f,x.platformId),x.device,x.environment,x.runId&&x.caseId,x.required===false&&'Optional')}</span></>:
     <><a href={recordURL('findings',x.id)}>{join(x.id,x.name)}</a><span>{join(targetName(f,x.platformId),x.blocking?'Blocking':'Open',x.severity)}</span></>}
    </p>)}
   </section>
  })}
  <a href={scopedLink('Testing',f.id)}>View tests →</a>
 </>
}
function Changes({items,latest,active}){
 const flagged=new Set(active)
 return [...new Set([latest,...active,...items])].filter(Boolean).map(g=><p key={g.id}>
  <a href={recordURL('changes',g.id)}>{join(g.id,g.title)}</a>
  <small>{join(g===latest&&'Latest dated change',flagged.has(g)&&'Active',statusLabel(g.status))} <Time at={g.at}/></small>
 </p>)
}
function Resources({f,m,section,open}){
 const tasks=section==='tasks',screens=section==='screens'
 const data=records(tasks?m.tasks:screens?m.screens:m.endpoints)
 const ids=tasks?f.taskIds:screens?f.screens:f.endpointIds
 return <>
  {ids.map(id=>{
   const x=data.get(id)
   const text=join(id,caption(x)!==id&&caption(x))
   if(!x)return <p key={id}>{id} · Not mapped</p>
   if(screens)return <button key={id} onClick={()=>open(id)}>{text} →</button>
   return <p key={id}>{tasks?<a href={recordURL('tasks',id)}>{text}</a>:<b>{text}</b>}
    <small>{tasks?statusLabel(x.status)||'Status not recorded':[x.method,x.path].filter(Boolean).join(' ')}</small></p>
  })}
  {!screens&&<a href={scopedLink(tasks?'Tasks':'Integration',f.id)}>View {tasks?'tasks':'integrations'} →</a>}
 </>
}

export function Details({feature:f,model:m,open,href,state,update}){
 const {platform,detail}=state
 const screens=records(m.screens),goals=records(m.goals)
 const action=nextAction(f,screens,platform,href)
 const other=[...f.failed,...f.open,...f.work.filter(t=>t.status==='Blocked')].filter(x=>!inScope(x,platform))
 const elsewhere=[...new Set(other.map(x=>targetName(f,x.platformId)))]
 const {latest,active}=changeActivity(f.changes)
 const panels=[
  ['tests','Tests',f.cases.length||'Unmapped'],
  ['requirements','Requirements',f.requirements.length||'Unmapped'],
  ['screens','Screens',f.screens.length],
  ['operations','API / operations',f.endpointIds.length],
  ['tasks','Tasks',f.taskIds.length],
  ['changes','Changes',f.changes.length],
  ['readiness','Readiness',f.readiness?(f.readiness.before?.length||0)+(f.readiness.after?.length||0)||'Met':'Unknown']
 ].filter(([, ,n])=>n)
 const panel=panels.find(([id])=>id===detail)
 const panelId='ft-panel-'+f.id
 const toggle=id=>update({detail:id===detail?'':id})
 const passport={'data-passport-link':f.id,href}
 const summary=purpose(f,(f.goalIds||[]).map(id=>caption(goals.get(id))).filter(x=>x&&!f.goalIds.includes(x)))
 return <div className="ft-quick" id={'feature-'+f.id}>
  <div className="ft-context">
   <div><strong title={f.name}>{f.name}</strong><small>{f.id} · {panel?.[1]||'Quick view'}</small></div>
   <button type="button" data-detail="close" aria-label={'Close quick view · '+f.name} onClick={event=>{
    const trigger=event.currentTarget.closest('tr')?.previousElementSibling?.querySelector('button[aria-expanded]')
    update({preview:''})
    requestAnimationFrame(()=>{
     if(!trigger?.isConnected)return
     trigger.focus({preventScroll:true})
     trigger.scrollIntoView({block:'nearest'})
    })
   }}>Close</button>
  </div>
  <div className="ft-purpose"><span>{summary}</span>
   {!action.passport&&<a {...passport}>Open Feature Passport →</a>}
  </div>
  <div className="ft-action" data-risk={!!action.risk}>
   <div><strong>{action.title}</strong>{action.level&&<span>{action.level}</span>}
    {action.info&&<small>{action.info}</small>}
   </div>
   {action.panel?<button className="ft-next" aria-expanded={detail===action.panel} onClick={()=>toggle(action.panel)}>{detail===action.panel?'Close details':action.label} →</button>:
    <a className="ft-next" href={action.href} {...(action.passport?passport:{})}>{action.label} →</a>}
  </div>
  {elsewhere.length>0&&<p className="ft-other">Other platforms · {elsewhere.join(', ')} · Needs attention</p>}
  <div className="ft-parts" role="group" aria-label="Feature details">
   {panels.map(([id,label,n])=><button key={id} data-detail={id} aria-expanded={detail===id} aria-controls={detail===id?panelId:undefined}
    onClick={()=>toggle(id)}>{label} <span>{n}{id==='readiness'&&typeof n==='number'?(n===1?' gap':' gaps'):''}</span></button>)}
  </div>
  {detail&&!panel&&<p role="status">Detail unavailable for this feature · {detail} <button onClick={()=>toggle(detail)}>Dismiss</button></p>}
  {panel&&<div className="ft-panel" id={panelId} role="region" aria-label={panel[1]}>
   {detail==='requirements'?<Requirements f={f} m={m}/>:
    detail==='tests'?<Tests f={f} platform={platform}/>:
    detail==='changes'?<Changes items={f.changes} latest={latest} active={active}/>:
    detail==='readiness'?<>{f.readiness&&<p>{readinessLabel(f.readiness)}</p>}<Checklist f={f} gate={new URLSearchParams(location.search).get("ft_gate")}/></>:
    <Resources f={f} m={m} section={detail} open={open}/>}
  </div>}
  {detail!=='changes'&&(latest||active.length>0)&&<div className="ft-activity">
   {join(latest&&'Latest change',active.length>0&&active.length+' active')}
   {latest&&<a href={recordURL('changes',latest.id)}>{latest.title||latest.id}</a>}
   {latest&&<Time at={latest.at}/>}
  </div>}
 </div>
}

import React,{useLayoutEffect,useRef,useState} from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {titles} from './development-route.mjs'
import {join,refs,Route,targetName} from './development-requirements-evidence.jsx'
import {HandoffDraft,step} from './development-completion-handoff-draft.jsx'

const names={source:'Current stage',map:'Handoff flow',states:'Source and access',prepare:'Prepare handoff',
 goal:'Goal outcome',limits:'Verification limits',criterion:'Acceptance criterion',review:'Final review',
 decision:'Decisions & scope',remaining:'Remaining work',documents:'Documents & features',systems:'Linked systems',
 release:'Release scope',plan:'Before, planned & actual',follow:'Follow-up work',find:'Find a reference',
 related:'Related work',web:'Web evidence',product:'Product handoff',record:'Completion record',note:'Review note'}
const labels={'AC-1':'Resume position','AC-2':'Sync across devices','AC-3':'Account isolation','AC-101':'New device'}
export const criterionLabel=(page,c)=>page.example&&labels[c.id]||c.text||c.id
export function reviewItems({pageData:page,data}){
 const tasks=data.implementation.execution
 const remaining=page.closure.remaining.map(r=>tasks.find(t=>t.taskId===r.id)).filter(Boolean)
 const list=remaining.slice(0,2).map(t=>t.taskId+' '+(t.status==='In progress'?'active':t.label.toLowerCase())).join('  ·  ')
 const release=page.release.length===1?page.release[0]:null
 return [['review','Final review','Outcome, decision and open work'],
  ['decision','Decisions & scope',page.canSimulate?'Review the scope or add a note':'Review the recorded scope'],
  ['remaining','Remaining work',list||'Review the task record'],
  ['documents','Documents & features',page.example?'Proposal, plan, review and links':'Review available references'],
  ['release',release?.version?'Release '+release.version:'Releases',release?.readiness||(page.release.length?'Related releases':'No linked release')]]
}
export function openHandoff(kind,api,id){
 const {open,pageData:page}=api
 if(kind==='example'){
  const result=step(api,'example')
  if(!result.actionReason){window.scrollTo(0,0);return}
  open('Closure example',<p role="status">{result.actionReason}</p>)
  return
 }
 let reason=null
 if(kind==='prepare'&&page.stage!=='stale')reason=step(api,'prepare').actionReason
 if(kind==='closure')step(api,'review')
 const title=kind==='closure'?(page.closure.eligibility==='ready'?'Review closure':'Closure unavailable'):names[kind]
 open(title,<HandoffPanel key={kind} start={kind} id={id} initialReason={reason}/>)
}

function Issues({items}){
 return items?.map((i,k)=><p key={k} data-issue={i.code}>{join([refs(i.refs),i.reason])}</p>)
}
function Deferrals({page}){
 const deferred=page.closure.deferred
 if(!deferred.length)return null
 return <div className="gdh11-card gw-stack">
 <h3>Deferred checks</h3>
 <p>Each deferred criterion stays open until its required evidence is reviewed.</p>
 {deferred.map(({criterionId,reason,decision},i)=><div key={i} data-deferred={criterionId}>
 <strong>{join([criterionId,decision.id])}</strong><p>{reason}</p>
 <Route intent={page.criteria.find(c=>c.id===criterionId)?.destination}>Review {criterionId}</Route>
 </div>)}</div>
}
function OutcomeInfo({page}){
 const {work,summary:s,result:r,closure}=page
 return <>
 <h3>{join([work.id,work.title])}</h3><p>{r.goal}</p>
 <p>{join([closure.recordedStatus||work.status,work.stage,r.revision,r.targets.map(targetName).join(' + ')])}</p>
 <p>{join([s.passed!=null&&s.applicable!=null?s.passed+' of '+s.applicable+' passed':'Coverage unavailable',
  s.open==null?'Open checks unknown':s.open+' open',r.openCriteria.join(', ')])}</p>
 {closure.conflict&&<p role="status">The recorded status conflicts with the latest evidence.</p>}
 <Issues items={r.limits}/>
 <Deferrals page={page}/>
 </>
}
function Scope({open}){
 const {pageData:page,data}=useDevelopment()
 const {scope,decisions}=data.requirements
 return <>
 <p>{scope?.summary||'The scope has not been recorded.'}</p>
 {decisions?.map(d=><Row key={d.id} title={join([d.id,d.title])} detail={d.reason||d.summary}/>)}
 {!decisions?.length&&<p>No linked decision is available.</p>}
 <Route intent={data.planning.actions.requirements}>Requirements</Route>
 {page.canSimulate&&<Button onClick={()=>open('note')}>Document a finding</Button>}
 </>
}
function Note(){
 const [text,set]=useState('')
 const [phase,change]=useState('edit')
 return <>
 <p>This note is only for this simulation. It will be discarded when this panel closes.</p>
 {phase==='edit'?<><input aria-label="Finding" value={text} onChange={e=>set(e.target.value)} maxLength={600}/>
 <Button disabled={!text.trim()} onClick={()=>change('review')}>Review note</Button></>:<>
 <p className="gdh11-card">{text}</p>
 {phase==='review'?<div className="gw-bar"><Button onClick={()=>change('edit')}>Edit</Button>
 <Button onClick={()=>change('saved')}>Simulate save</Button></div>:<p role="status">Simulation only. The decision is unchanged.</p>}</>}
 </>
}
function Source(){
 const {pageData:page,sourcePage,openStageContext,data,follow,focusContext}=useDevelopment()
 const {work,handoff:h,actions}=page
 const path=data.developmentPath
 const active=path.stages.find(s=>s.key===path.currentStage)
 return <>
 <h3>{join([work.stage,work.title])}</h3>
 <p>{join([work.id,h.lastTask,h.attempt&&'Attempt '+h.attempt,page.revision])}</p>
 {sourcePage?<><p>Opened from {titles[sourcePage]||sourcePage}</p>
 <Button kind="primary" onClick={()=>history.back()}>Return to source</Button></>:
 <Route intent={active?.action||actions.implementation} kind="primary">Return to source</Route>}
 <div className="gw-bar">
 <Route intent={actions.task}>Last task</Route>
 <Route intent={actions.validation}>Final validation</Route>
 {actions.history&&<Button onClick={()=>follow(actions.history,null,focusContext)}>History</Button>}
 <Button onClick={openStageContext}>Development path</Button></div>
 </>
}
function Criteria({criterion}){
 const {pageData:page}=useDevelopment()
 const c=page.criteria.find(row=>row.id===criterion)
 if(!c)return <p>The criterion is no longer available.</p>
 return <>
 <h3>{join([c.id,criterionLabel(page,c)])}</h3>
 <p>{join([c.state,c.targets.map(targetName).join(' + '),c.caseIds.join(', ')])}</p>
 <p>{c.expected||c.text}</p><p>{c.reason}</p>
 {c.assessments.map((a,i)=><div key={i} className="gdh11-card">
 <strong>{join([a.caseId,targetName(a.target),a.state])}</strong><p>{join([a.runId,a.revision,a.reason])}</p></div>)}
 <div className="gw-bar">
 <Route intent={c.destination} kind="primary">Final validation</Route>
 <Route intent={c.actions?.task}>Task detail</Route>
 </div></>
}
function Documents({open}){
 const {pageData:page,data}=useDevelopment()
 const {documents}=page
 return <>
 <p>{join([page.work.id,page.title,page.revision])}</p>
 {documents.included.map(d=><div className="gdh11-card gw-stack" key={d.id}>
 <strong>{join([d.title,d.id,d.revision])}</strong>
 <Route intent={d.destination}>Open in Knowledge</Route></div>)}
 {!documents.included.length&&<p>No shareable document is available in this scope.</p>}
 <Issues items={documents.conflicts}/>
 <p>Opening a reference does not authorize sharing its contents.</p>
 {data.requirements.features.map(f=><Row key={f.id} title={join([f.id,f.name||f.title])}/>)}
 <Button onClick={()=>open('systems')}>Linked systems</Button>
 </>
}
function Releases(){
 const {pageData:page}=useDevelopment()
 return <>
 <p>Completion and handoff do not approve or publish a release.</p>
 {!page.release.length&&<p>No release is linked to this development.</p>}
 {page.release.map(r=><div className="gdh11-card gw-stack" data-release={r.ref.id} key={r.ref.id}>
 <h3>{join([r.version||r.ref.id,targetName(r.target),r.revision])}</h3>
 <p>{join([r.status,r.readiness,r.approval?'Approval · '+r.approval.id:'Approval unconfirmed'])}</p>
 <Issues items={r.limitations}/>
 <Route intent={r.destination}>Open in Releases</Route>
 </div>)}
 </>
}
function Find({open}){
 const {pageData:page}=useDevelopment()
 const [query,set]=useState('')
 const rows=[
  ...page.criteria.map(c=>[c.id,criterionLabel(page,c),'criterion']),
  ...page.documents.included.map(d=>[d.id,d.title,'documents']),
  ...page.release.map(r=>[r.ref.id,r.version,'release']),
  ...page.closure.remaining.map(r=>[r.id,'Remaining work','remaining'])
 ].filter(row=>join(row.slice(0,2)).toLowerCase().includes(query.trim().toLowerCase()))
 return <>
 <input type="search" aria-label="Find a reference" value={query} onChange={e=>set(e.target.value)}/>
 {rows.map(([id,name,kind])=><Row key={kind+id} title={join([id,name])} onClick={()=>open(kind,id)}/>)}
 {!rows.length&&<p>No matching references in this development.</p>}
 <Route intent={page.actions.all}>All Developments</Route>
 </>
}

function PanelBody({kind,id,open,initialReason}){
 const api=useDevelopment()
 const {pageData:page,data,follow,focusContext,close,openStageWorkspace}=api
 const {closure,actions,followUp,work}=page
 const {comparison}=data.planning
 if(page.completedExample){
  const copy={goal:'Keep caption preferences between Web lessons.',web:'Web · Passed · Same learner',
   documents:'Lesson player · Caption preferences',product:'Keep the setting when the same learner opens another Web lesson.',
   record:'This example is isolated from the development register.',release:'No target assigned. Approval and deployment are separate.',
   follow:'Review the same Web scope before starting a separate request.',source:'Closure example · Web',
   map:'Review the checks, keep the work open or confirm closure. The release decision is separate.'}
  return <><h3>{join([work.id,work.title,work.status])}</h3><p>{copy[kind]}</p>
  <p>Simulation only. No project records were changed.</p><Button onClick={close}>Back to example</Button></>
 }
 switch(kind){
  case 'source':return <Source/>
  case 'prepare':return <HandoffDraft open={open} initialReason={initialReason}/>
  case 'criterion':return <Criteria criterion={id}/>
  case 'goal':case 'review':case 'closure':case 'limits':return <>
   <OutcomeInfo page={page}/>
   {kind!=='limits'&&<>
   <h3>Closure · {closure.eligibility}</h3>
   <Issues items={closure.blockers}/>
   {closure.decision&&<p>Decision · {closure.decision.id}</p>}
   <p>Release approval is separate. This view cannot change the recorded status.</p></>}
   <div className="gw-bar">
   {kind!=='closure'&&<Button onClick={()=>open('closure')}>Review closure</Button>}
   {kind==='closure'&&<Button onClick={close}>Keep open</Button>}
   {!closure.archived&&<Button onClick={()=>openHandoff('prepare',api)}>Prepare handoff</Button>}
   <Route intent={actions.validation}>Final validation</Route>
   {closure.completed&&<Route intent={actions.completed}>View completed</Route>}
   </div></>
  case 'decision':return <Scope open={open}/>
  case 'note':return <Note/>
  case 'remaining':return <>
   <Deferrals page={page}/>
   {closure.remaining.map(ref=>{
    const row=data.implementation.execution.find(t=>t.taskId===ref.id)
    return <div className="gdh11-card gw-stack" key={ref.id}>
    <strong>{join([ref.id,row?.title,row?.label])}</strong><p>{row?.reason}</p>
    <Route intent={row?.destination}>Task detail</Route></div>
   })}
   {!closure.remaining.length&&<p>No open tasks are linked in this snapshot.</p>}
   <Route intent={actions.implementation}>Implementation</Route></>
  case 'documents':return <Documents open={open}/>
  case 'systems':return <>
   <p>{join([work.id,page.revision])}</p>
   {data.developmentPath.related.dependencies.map((d,i)=><Row key={i} title={join([d.id,d.title])} detail={d.reason}/>)}
   {!data.developmentPath.related.dependencies.length&&<p>No linked systems have been recorded.</p>}
   <Route intent={data.impactAnalysis.actions.workspace}>Review impact in Architecture</Route></>
  case 'release':return <Releases/>
  case 'find':return <Find open={open}/>
  case 'plan':return <>
   <p>{data.planning.summary||'Plan unavailable'}</p>
   <p>Planned · {refs(comparison.planned)||'Unknown'}</p><p>Done · {refs(comparison.actual)||'No completed tasks recorded'}</p>
   <Issues items={comparison.unknown}/>
   <Route intent={data.planning.actions.roadmap}>Roadmap</Route><Route intent={actions.implementation}>Implementation</Route></>
  case 'follow':return <>
   <p>{followUp?.reason||'No confirmed continuation is linked to this work.'}</p>
   {followUp?.existing&&<Route intent={followUp.destination}>Continue {followUp.existing.id}</Route>}
   {followUp?.candidate&&<p>Proposed request · {followUp.candidate.id}</p>}
   <Route intent={followUp?.candidate?followUp.destination:actions.request}>Review a separate request</Route>
   <Route intent={actions.all}>Find record</Route></>
  case 'states':return <>
   <p>{join([work.id,page.revision,work.status])}</p>
   <Issues items={page.issues}/>
   <p>Only approved references may appear in a handoff. The latest revision must be reviewed before copying.</p>
   <Button onClick={()=>open('limits')}>Verification limits</Button>
   {page.canSimulate&&<Button onClick={()=>{close();openHandoff('example',api)}}>Closure demo</Button>}</>
  case 'map':return <>
   <p>Check the goal and remaining work. Prepare a handoff for the next session or review what still prevents closure.</p>
   <Row title="Current stage" onClick={()=>open('source')}/>
   <Row title="Final review" onClick={()=>open('review')}/>
   <Row title="Related work" onClick={()=>open('related')}/></>
  case 'related':return <>
   {reviewItems(api).map(([key,title,detail])=><Row key={key} title={title} detail={detail} onClick={()=>open(key)}/>)}
   <Row title="Plan vs actual" onClick={()=>open('plan')}/>
   <Row title="Source status" onClick={()=>open('states')}/>
   <div className="gw-bar"><Button onClick={()=>follow(actions.history,null,focusContext)}>History</Button>
   <Button onClick={()=>openStageWorkspace({area:'workspace',page:'Overview'})}>Workspace ↗</Button></div></>
 }
}

// Child sheets share the shell's single modal. Only local panel IDs, focus
// indices and scroll offsets are retained while moving within that modal.
function HandoffPanel({start,id,initialReason}){
 const root=useRef(null)
 const [state,set]=useState({kind:start,id,parents:[]})
 const {kind,parents}=state
 const selector='button:not(:disabled),a[href],select,input'
 function open(next,key){
  const el=root.current
  const index=Array.from(el.querySelectorAll(selector)).indexOf(document.activeElement)
  const prev={kind,id:state.id,index,y:el.closest('dialog').scrollTop}
  set({kind:next,id:key,parents:[...parents,prev]})
 }
 useLayoutEffect(()=>{
  const el=root.current
  const target=el.querySelectorAll(selector)[state.index]||el.querySelector('h3')
  if(state.index!=null||parents.length){
   target?.focus({preventScroll:true})
   el.closest('dialog').scrollTop=state.y||0
  }
 },[state])
 return <div ref={root} className="gdh11-panel gw-stack" data-panel={kind}>
 {!!parents.length&&<h3 tabIndex={-1}>{names[kind]||'Review closure'}</h3>}
 <PanelBody kind={kind} id={state.id} open={open} initialReason={initialReason}/>
 {!!parents.length&&<Button onClick={()=>set({...parents.at(-1),parents:parents.slice(0,-1)})}>Back</Button>}
 </div>
}

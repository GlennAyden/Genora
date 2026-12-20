import React,{useState} from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {selectDevelopmentPath,selectDevelopments} from './development-data.mjs'
import {intentURL} from './development-route.mjs'

export const stageLabels={done:'Done',current:'Current',upcoming:'Upcoming',review:'Needs review',skipped:'Skipped',unknown:'Unknown',proposed:'Proposed'}

export function WorkSwitcher({examples=false}){
 const {demo,data,pageData:path,follow,draftContext,close}=useDevelopment()
 const [query,setQuery]=useState('')
 if(examples&&demo)return <>
 <p>Simulation only. These drafts are separate from the development register.</p>
 {data.newDevelopment.classifications.map(row=><Row key={row.id} title={row.kind} detail={row.title}
 current={row.requestId===draftContext?.requestId}
 onClick={()=>follow({area:'development',page:'development-path'},{requestId:row.requestId})}/>)}
 </>
 const register=data.allDevelopments
 const {visible}=selectDevelopments(register,{bucket:'all',query,pageSize:null})
 const ids=new Set(visible.ids)
 const choices=register.items.filter(w=>ids.has(w.id)&&!w.conflict&&intentURL(w.destination,demo))
 return <>
 <input aria-label="Find work" type="search" placeholder="Search by title, ID or type…" value={query} onChange={e=>setQuery(e.target.value)}/>
 {choices.map(w=>{
  const current=w.id===path.work?.id&&!draftContext
  return <Row key={w.id} current={current} title={w.title} detail={w.id} note={w.status}
   href={current?undefined:intentURL(w.destination,demo)} onClick={current?close:undefined}/>
 })}
 {!choices.length&&<p role="status" className="gw-empty">{query?'No matching work.':'No verified developments are available.'}</p>}
 </>
}

const refs=items=>items?.map(item=>[item.kind,item.id,item.section,item.revision].filter(Boolean).join(' · ')).join(', ')
const stageName=(path,key)=>path.stages.find(s=>s.key===key)?.label||key
function Fields({items}){
 return <dl>{items.map(([key,value])=>value?<div key={key}><dt>{key}</dt><dd>{value}</dd></div>:null)}</dl>
}
function Revisit({path}){
 const flagged=path.stages.filter(s=>s.needsReview)
 return <>
 {!!flagged.length&&<p role="status">Needs review · {flagged.map(s=>s.label).join(', ')}</p>}
 {!!path.review?.recheck.length&&<p>Recheck · {refs(path.review.recheck)}</p>}
 </>
}

export function StageInspector({stageKey}){
 const {pageData,close,demo,draftContext,follow}=useDevelopment()
 const path=selectDevelopmentPath(pageData,{stage:stageKey})
 const step=path.stages.find(s=>s.key===stageKey)
 const info=path.inspector
 if(!step||info?.key!==stageKey)return <p role="status">This stage is unavailable in the current revision.</p>
 const href=intentURL(step.action,demo)
 const canOpen=!!href&&!!path.work&&!path.corrected
 const canFollowDraft=!path.work&&draftContext&&href&&step.action.page==='discovery'
 return <div className="gw-stack" data-inspector={step.key}>
 <p>{path.title}  /  {stageLabels[step.state]}{step.needsReview&&step.state!=='review'?' · Needs review':''}</p>
 {step.reason?<p>{step.reason}</p>:step.state==='skipped'?<p>The source does not give a reason for skipping this stage.</p>:
 step.state==='unknown'?<p>The status of this stage has not been recorded.</p>:null}
 {path.currentStage&&path.currentStage!==step.key&&<p>Current stage · {stageName(path,path.currentStage)}</p>}
 <Fields items={[
  ['Goal',info.goal],['Inputs',refs(info.inputs)],['Decisions',refs(info.decisions)],['Outputs',refs(info.outputs)],
  ['Owner',info.owner],['Prerequisites',info.prerequisites.join(' · ')],['Sources',refs(step.source)]
 ]}/>
 {info.blockers.map((b,i)=><p key={i}>Blocker · {[b.reason,refs(b.refs)].filter(Boolean).join(' · ')}</p>)}
 {step.state==='upcoming'&&!info.prerequisites.length&&<p>No entry requirements are recorded.</p>}
 {step.action?.reason&&<p>{step.action.reason}</p>}
 <div className="gw-bar">
 {canOpen&&<Button kind="primary" href={href}>Open {step.label}</Button>}
 {canFollowDraft&&<Button kind="primary" onClick={()=>follow(step.action,draftContext)}>Open {step.label}</Button>}
 <Button onClick={close}>Back to path</Button>
 </div></div>
}

export function ScopePanel(){
 const {pageData:path,data,demo,close}=useDevelopment()
 const {scope,related,work}=path
 if(!work&&!path.draft)return <p role="status">{path.reason||'The selected scope is unavailable.'}</p>
 const history=intentURL(related.history,demo)
 const register=data.allDevelopments.items
 return <div className="gw-stack">
 <p>{[work?.id||path.draft?.draftId,path.title,path.status].filter(Boolean).join(' · ')}</p>
 {path.reason&&<p>{path.reason}</p>}
 <Fields items={[
  ['Goal',scope.goal],['Targets',scope.targets.map(t=>t.name).join(' + ')],['Services',scope.serviceNames.join(', ')],
  ['Included',scope.included.join(' · ')],['Excluded',scope.excluded.join(' · ')],
  ['Decisions',scope.decisionIds.join(', ')],['Origin',scope.origin&&refs([scope.origin])],
  ['Phase reviews',scope.phaseReviews.map(r=>r.milestone).filter(Boolean).join(', ')],
  ['Documents',refs(work?.source)],['Tasks',work?.taskIds.join(', ')],
  ['Dependencies',related.dependencies.map(d=>[d.ref.id,d.title,d.reason].filter(Boolean).join(' · ')).join(', ')]
 ]}/>
 {scope.skipped?.map((s,i)=><p key={i}>Skipped · {s.label} · {s.reason||'Reason not recorded'}</p>)}
 <Revisit path={path}/>
 {related.items.map((row,i)=>{
  const match=row.kind==='change'&&register.find(w=>w.id===row.id&&!w.conflict)
  return <Row key={i} title={match?.title||row.title||row.kind} detail={row.id} href={intentURL(match?.destination,demo)}/>
 })}
 {path.review?.reason&&<p>{path.review.reason}</p>}
 <div className="gw-bar">{history&&<Button href={history}>Change history</Button>}
 <Button onClick={close}>Back to path</Button></div>
 </div>
}

export function ReviewPanel(){
 const {pageData:path,demo,close}=useDevelopment()
 const {review}=path
 const hold=path.corrected||path.issues.some(i=>i.code==='stage-conflict'||i.code==='invalid-stage')
 const task=hold?null:intentURL(review?.task,demo)
 const evidence=hold?null:intentURL(review?.evidence,demo)
 return <div className="gw-stack">
 <h3>{[review?.taskId,review?.taskTitle].filter(Boolean).join(' · ')||path.title}</h3>
 {review?.priorStage&&<p>Returned from · {stageName(path,review.priorStage)}</p>}
 <Revisit path={path}/>
 {review?.reason&&<p>{review.reason}</p>}
 {review?.summary&&<p>{review.summary}</p>}
 {review?.attempts.map(a=><Row key={a.id} title={'Attempt '+a.id} detail={[a.status,a.revision].filter(Boolean).join(' · ')}
  note={!path.corrected&&a.id===review.attemptId?'Current attempt':'History'}/>)}
 {review?.proof.map((p,i)=><div key={i} className="gw-stack">
 <strong>{p.ref.id} · {path.corrected||p.historical?'History':p.contextOnly?'Context only':'Current evidence'}</strong>
 <p>{[p.caseId,p.runId,p.target?.name,p.target?.device,p.target?.environment,p.target?.revision,p.result].filter(Boolean).join(' · ')}</p>
 {p.contextOnly&&<p>This result does not establish a pass for this task and attempt.</p>}
 {p.reason&&<p>{p.validity} · {p.reason}</p>}</div>)}
 {!review?.proof.length&&<p>No evidence is linked to this review.</p>}
 {review?.taskId&&!task&&!evidence&&<p>The task link is unavailable for this scope.</p>}
 <div className="gw-bar">
 {task&&<Button kind="primary" href={task}>Open {review.taskId}</Button>}
 {evidence&&<Button href={evidence}>Open evidence</Button>}
 <Button onClick={close}>Back to path</Button>
 </div></div>
}

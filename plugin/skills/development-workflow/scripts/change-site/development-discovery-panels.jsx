import React,{useLayoutEffect,useRef,useState} from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {selectDiscovery} from './development-data.mjs'
import {intentURL} from './development-route.mjs'

const join=values=>values.filter(Boolean).join(' · ')
const reference=r=>r&&join([r.kind,r.id,r.section,r.revision])
const target=t=>t&&join([t.name||t.platformId||t.targetId,t.device,t.build,t.environment,t.revision])

function Fields({rows}){
 return <dl>{rows.map(([key,value])=>value?<div key={key}><dt>{key}</dt><dd>{value}</dd></div>:null)}</dl>
}

export function Cases(){
 const {data,pageData,demo,follow,url}=useDevelopment()
 const [query,find]=useState('')
 const matches=items=>items.filter(item=>[item.id,item.title,item.label,item.detail,item.origin?.id].some(s=>s?.toLowerCase().includes(query.toLowerCase())))
 const work=matches(data.allDevelopments.items.filter(w=>w.id&&!w.conflict&&intentURL(w.destination,demo)))
 const drafts=matches(data.newDevelopment.requests.filter(r=>r.id))
 return <>
 <input type="search" placeholder="Find work or a request…" aria-label="Find a case" value={query} onChange={e=>find(e.target.value)}/>
 {!!work.length&&<h3>Recorded work</h3>}
 {work.map(w=><Row key={w.id} title={w.title} detail={w.id} note={w.stage} href={url('discovery',{change:w.id})}
 current={w.id===pageData.work?.id}/>)}
 {!!drafts.length&&<h3>Requests</h3>}
 {drafts.map(r=><Row key={r.id} title={r.label} detail={r.detail} note={r.area}
 onClick={()=>follow({area:'development',page:'discovery'},{requestId:r.id})}/>)}
 {!work.length&&!drafts.length&&<p role="status">No matching work or requests.</p>}
 </>
}

export function QuestionReview({index,questionId}){
 const {pageData:page,demo,close}=useDevelopment()
 const [choice,choose]=useState({})
 const q=page.questions[index]
 const initial=useRef(page.revision)
 const panel=useRef(null)
 const [answer,setAnswer]=useState(q?.options[0]||'')
 useLayoutEffect(()=>{
  if(choice.action)panel.current?.querySelector('select,input,button')?.focus()
 },[choice.action])
 if(!q||q.id!==questionId)return <p role="status">This question has changed. Reopen Discovery to review the current source.</p>
 const selected=selectDiscovery(page,{questionId,baseRevision:initial.current,...choice})
 const selection=selected.preview
 const change=action=>choose({action,answer:action==='preview'?answer:undefined})
 const previewed=selection?.state==='preview'
 const deferred=selection?.state==='deferred'
 const stale=initial.current!==page.revision
 const editable=!stale&&demo&&page.canPreview&&questionId&&['open','deferred'].includes(q.state.toLowerCase())
 return <div className="gw-stack gdx-dialog" ref={panel}>
 <h3>{q.text}</h3>
 <Fields rows={[[ 'Owner',q.owner],['Reason',q.reason],['Source status',q.state],['Decision',reference(q.decision)]]}/>
 {stale&&<p role="status">The source has changed. Review the new revision before previewing an answer.</p>}
 {!editable?<p>Read-only review. Answers and decisions remain with the source.</p>:
 deferred?<><p role="status">Decision deferred. The question remains open.</p>
 <Button kind="primary" onClick={()=>change('revisit')}>Revisit</Button></>:
 previewed?<><h3>Answer preview</h3><p>{selection.answer}</p>
 {selection.effects.map((effect,i)=><p key={i}>{effect}</p>)}
 <p>Simulation only. This answer does not confirm a build, add evidence or record a decision.</p>
 <div className="gw-bar"><Button onClick={close}>Discard</Button></div></>:
 <>{q.options.length?<label>Proposed answer
 <select value={answer} onChange={e=>setAnswer(e.target.value)}>{q.options.map((o,i)=><option key={i}>{o}</option>)}</select></label>:
 <label>Proposed answer<input value={answer} maxLength={240} placeholder="Use a non-sensitive example" onChange={e=>setAnswer(e.target.value)}/></label>}
 {selected.previewReason&&<p role="status">{selected.previewReason}</p>}
 <div className="gw-bar">
 <Button onClick={()=>change('defer')}>Decide later</Button>
 <Button kind="primary" disabled={!answer.trim()} onClick={()=>change('preview')}>Preview answer</Button>
 </div></>}
 </div>
}

function Proofs({proofs}){
 return proofs.length?proofs.map((proof,i)=><div key={i}>
 <strong>{join([proof.ref?.id,proof.caseId,proof.runId])}</strong>
 <p>{join([target(proof.target),proof.result,proof.validity])}</p>
 {proof.reason&&<p>{proof.reason}</p>}</div>):<p>No linked proof is available for this scope.</p>
}

export function Reproduction(){
 const {pageData:page,open}=useDevelopment()
 const r=page.reproduction
 if(!r)return null
 return <div className="gw-stack">
 <p>{target(r.target)||'Target unknown'}</p>
 {r.steps.length?<ol>{r.steps.map((text,i)=><li key={i}>{text}</li>)}</ol>:<p>No steps have been recorded.</p>}
 <Fields rows={[[ 'Observed',r.observed||'Unknown'],['Expected',r.expected||'Unknown']]}/>
 <Proofs proofs={r.proofs}/>
 <div className="gw-bar"><Button onClick={()=>open('Review diagnosis',<Evidence/>)}>Review diagnosis</Button></div>
 </div>
}

export function Evidence(){
 const {pageData:page,demo}=useDevelopment()
 if(page.availability.evidence==='denied')return <p>Evidence is not shared with this view.</p>
 const {evidence,reproduction}=page
 const intent=evidence?.destination||page.actions.evidence
 const href=intentURL(intent,demo)
 return <div className="gw-stack">
 <h3>{evidence?.title||'Evidence unavailable'}</h3>
 <p>{evidence?.summary||page.reason}</p>
 {reproduction&&<Fields rows={[[ 'Observed',reproduction.observed],['Expected',reproduction.expected],['Diagnosis',page.interpretation.current]]}/>}
 <Proofs proofs={evidence?.proofs||[]}/>
 {href&&(!demo||intent.area==='development')&&<div className="gw-bar">
 <Button href={href} data-task-tab={intent.params?.tab}>Open evidence</Button></div>}
 </div>
}

function Refs({items,empty}){
 const {demo}=useDevelopment()
 return items.length?items.map((r,i)=>{
  const destination=r.destination
  const href=demo&&destination?.area==='workspace'?null:intentURL(destination,demo)
  return <Row key={i} title={r.title||r.label||r.text||reference(r.ref||r)} href={href||undefined}
    detail={join([r.title||r.text||r.label?reference(r.ref||r):null,r.key,r.value,r.summary||r.reason])} note={r.status||r.state}/>
 }):<p>{empty}</p>
}

export function Decisions(){
 const {pageData:page}=useDevelopment()
 return <div className="gw-stack">
 <p>Recorded decisions only. Answer previews are kept separate.</p>
 <Refs items={page.decisions} empty="No decisions are available in this record."/>
 {page.issues.map((issue,i)=><p key={i}>{issue.reason}</p>)}
 </div>
}

export function Note(){
 const {pageData:page,demo}=useDevelopment()
 const [review,setReview]=useState(false)
 return <div className="gw-stack">
 <h3>{review?'Review note':'Proposed note'}</h3>
 <p>Preview only. This note is separate from the decision log.</p>
 <Fields rows={[[ 'Work',page.work?.id||page.title],['Goal',page.interpretation.goal],['Scope',page.scope.summary]]}/>
 {page.questions.map((q,i)=><p key={i}>{q.state} · {q.text}</p>)}
 {!review&&demo&&<div className="gw-bar"><Button onClick={()=>setReview(true)}>Review note</Button></div>}
 </div>
}

export function Sources({existing=false}){
 const {pageData:page,data,demo,open,returnToOperations}=useDevelopment()
 const {request,scope,interpretation,actions}=page
 const source=intentURL(actions.source,demo)
 return <div className="gw-stack">
 <h3>{existing?data.project.title:page.title}</h3>
 <Fields rows={existing?[
  ['Revision',page.revision],['Targets',scope.targets.map(target).join(', ')],['Included',scope.included.join(', ')],
  ['Excluded',scope.excluded.join(', ')],['Deferred',scope.deferred.join(', ')],['Permission',scope.permission],
  ['Assumptions',interpretation.assumptions.join(' · ')],['Audience',interpretation.audience.map(reference).join(', ')]
 ]:[
  ['Origin',reference(request.origin)||request.area],['Original request',request.original],['Request summary',request.summary],
  ['Target',target(request.target)],['Related sources',request.related.map(reference).join(', ')],['Interpretation source',reference(interpretation.source)],
  ['Reason',interpretation.reason],['Assumptions',interpretation.assumptions.join(' · ')]
 ]}/>
 <Refs items={existing?scope.limits:page.sources} empty={existing?'No additional limits are recorded.':'No further sources are linked.'}/>
 {!existing&&<div className="gw-bar">
 {request.area==='Operations'?<Button onClick={()=>returnToOperations()}>Return to Operations</Button>:
 source&&(!demo||actions.source.area==='development')?<Button href={source}>Open source</Button>:
 (!request.origin||!request.original)&&<Button onClick={()=>open('Clarify source',<Related/>)}>Clarify source</Button>}
 </div>}
 </div>
}

export function Related(){
 const {pageData:page,open,close,demo}=useDevelopment()
 return <div className="gw-stack">
 <Refs items={page.related} empty="No confirmed work links are available."/>
 {page.matches.map((match,i)=><div key={i}><h3>{match.title}</h3><p>{match.reason}</p>
 <Button onClick={()=>open('Inspect candidate',<div className="gw-stack">
 <p>{match.workId} · {match.title}</p><p>{match.reason}</p>
 <p>{match.confirmed?'The source links this record.':'This possible match has not been confirmed.'}</p>
 <div className="gw-bar">{intentURL(match.destination,demo)&&<Button href={intentURL(match.destination,demo)}>Inspect path</Button>}
 <Button onClick={close}>Not this source</Button></div></div>)}>Inspect candidate</Button></div>)}
 </div>
}

export function DraftHistory(){
 const {pageData:page,url}=useDevelopment()
 return <div className="gw-stack">
 <p>{page.title} · {reference(page.request.origin)}</p>
 <p>This request has no recorded development history. The project register is separate from this draft.</p>
 <div className="gw-bar"><Button href={url('all-developments')}>All developments</Button></div>
 </div>
}

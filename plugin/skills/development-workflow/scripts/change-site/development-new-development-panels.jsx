import React from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {selectNewDevelopment} from './development-data.mjs'

const refs=items=>items?.map(r=>r.id).join(' · ')
const list=items=>items?.join(' · ')
const sourceLabel=origin=>[origin.area,origin.ref?.id,refs(origin.related)].filter(Boolean).join(' · ')

function Facts({rows}){
 return <dl>{rows.filter(([,v])=>v).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
}

export function MoreRequests({selected,choose}){
 const {pageData:{requests,classifications=[]},demo}=useDevelopment()
 const classified=new Set(classifications.map(c=>c.requestId))
 return <div className="gdn-panel">
 <p>{demo?'Simulation only. Choose a request to inspect its interpretation.':'Requests shared with this project.'}</p>
 {requests.filter(r=>!classified.has(r.id)).map(r=><Row key={r.id??'@anonymous'} title={r.label}
  current={selected===r.id} detail={[r.area,r.detail].filter(Boolean).join(' · ')} onClick={()=>choose(r.id)}/>)}
 {!!classifications.length&&<><h3>Request types</h3>
 {classifications.map(c=><Row key={c.id} current={selected===c.requestId} title={c.title} detail={c.summary}
  note={c.kind} onClick={()=>choose(c.requestId)}/>)}</>}
 </div>
}

function RecordDetails({record}){
 const {draft:d,origin,request,preview,decision}=record
 return <>
 <h3>{d.title||request.label}</h3>
 <Facts rows={[
  ['Source',sourceLabel(origin)],['Draft ID',d.draftId],['Existing work',d.changeId],['Based on',d.baseRevision],
  ['Proposed type',d.kind],['Goal',d.goal],['Reason',list(d.reasons)],['Included',list(d.scope)],
  ['Excluded',list(d.excluded)],['Assumptions',list(d.assumptions)],['Targets',list(d.targets.map(t=>t.name))],
  ['Stages',d.proposedStages.join(' → ')],['Proposed tasks',list(d.proposedTasks)],
  ['Question',decision.question],['Answer',decision.answer],['Added',refs(preview?.added)],
  ['Removed',refs(preview?.removed)],['Recheck',refs(preview?.recheck)]
 ]}/>
 </>
}

function Correction({record,options,update}){
 const {pageData,close}=useDevelopment()
 const {decision,draft}=record
 if(!decision.canCorrect)return <><p>{decision.reason||'This proposal is read-only. No corrections can be sent from this preview.'}</p>
 <Button onClick={close}>Return to draft</Button></>
 const proposed=selectNewDevelopment(pageData,{...options,corrected:true})
 const next=proposed.draft
 if(!next||proposed.decision.state==='conflict')return <p role="alert">The source changed. Reopen the comparison.</p>
 return <>
 <p>Compare the proposed change before applying it to this simulation. Project history stays intact.</p>
 <h3>{draft.title} · {draft.changeId||draft.draftId}</h3>
 <Facts rows={[
  ['Before',list(draft.scope)],['After',list(next.scope)],['Excluded',list(next.excluded)],
  ['Targets',list(next.targets.map(t=>t.name))],['Stages',next.proposedStages.join(' → ')||'Current path retained'],
  ['Tasks',list(next.proposedTasks)||'Existing tasks retained'],['Effect',list(next.reasons)],
  ['Recheck',refs(proposed.preview?.recheck)]
 ]}/>
 <div className="gw-bar"><Button kind="primary" onClick={()=>update({corrected:true})}>Apply correction</Button>
 <Button onClick={close}>Return to draft</Button></div>
 </>
}

// Read the current projection again while the dialog is open. Offline and revision changes
// must invalidate edits even when the user has not left the current request.
export function RequestPanel({kind,options,update}){
 const {pageData,close,demo,follow}=useDevelopment()
 const record=selectNewDevelopment(pageData,options)
 const {draft:d,decision,origin,actions}=record
 if(record.offline&&(options.corrected||options.withdrawn||options.answer))
  return <p role="status">Reconnect to review the current simulation. Your draft choices have been kept.</p>
 if(!d||decision.state==='conflict')return <p role="alert">{decision.reason||'The source changed. Reopen this request.'}</p>
 const review=kind==='record'
 const canOpen=actions.discovery?.enabled
 return <div className="gdn-panel gw-stack">
 {review&&<><p>{demo?'Simulation only':'Read-only'} · Proposed record · No changes saved</p>
 <RecordDetails record={record}/></>}
 {kind==='correct'&&<Correction {...{record,options,update}}/>}
 {kind==='cancel'&&<>
 <h3>{d.title} · {d.draftId}</h3>
 <p>{options.corrected?'Withdraw the revised simulation draft, including its correction?':'Withdraw this simulation draft?'}</p>
 <p>{list(d.scope)}</p>
 <p>Existing work, tasks and project history stay unchanged.</p>
 <div className="gw-bar"><Button onClick={close}>Keep draft</Button>
 {decision.canCancel&&demo?<Button kind="primary" onClick={()=>update({withdrawn:true})}>Confirm cancellation</Button>:
 <p role="alert">{decision.reason||'This draft is read-only.'}</p>}</div>
 </>}
 {review&&<div className="gw-bar">
 {canOpen&&<Button kind="primary" onClick={()=>follow(actions.discovery,options)}>Review proposal</Button>}
 {actions.path?.enabled&&<Button onClick={()=>follow(actions.path,options)}>View path</Button>}
 <Button onClick={close}>Return to draft</Button></div>}
 </div>
}

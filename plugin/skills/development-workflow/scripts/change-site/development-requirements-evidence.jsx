import React from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {intentURL} from './development-route.mjs'

export const join=items=>items.filter(Boolean).join(' · ')
export const targetName=t=>typeof t==='string'?t:t?.name||t?.platformId||t?.targetId
export const refs=records=>(records||[]).map(r=>typeof r==='string'?r:r.id).join(', ')
export const passed=c=>c.total==null||c.passed==null?'Pass count unavailable':c.passed+' of '+c.total+' passed'
export const summary=c=>join([c.linkedCases==null?'Case count unavailable':c.linkedCases+' linked case'+(c.linkedCases===1?'':'s'),
 c.count==null?'Mapping incomplete':c.count+' without a test'])
export function Status({label,state=label}){
 return <span className="gdq-badge" data-status={state}>{label}</span>
}

export function Inspect({title,body,children,kind,id}){
 const {open}=useDevelopment()
 return <Button kind={kind} data-return={id} aria-haspopup="dialog" onClick={()=>open(title,body)}>{children||title}</Button>
}

// A simulation belongs to the Development shell. Workspace links would open a different model.
export function Route({intent,focus,id,children,kind}){
 const {draftContext,demo,follow}=useDevelopment()
 const href=intentURL(intent,demo)
 if(!href)return null
 if(intent.area!=='development')return demo?null:<Button kind={kind} href={href} target="_blank" rel="noopener">
 {children} <span aria-label="Opens in a new tab">↗</span></Button>
 const context=focus||intent.params
 if(draftContext)return <Button kind={kind} data-return={id} onClick={()=>follow(intent,draftContext,context)}>{children}</Button>
 function select(e){
  if(!context?.criterion||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button)return
  e.preventDefault()
  follow(intent,draftContext,context)
 }
 return <Button kind={kind} href={href} data-return={id} onClick={select}>{children}</Button>
}

function BackTo({id,target}){
 return <Inspect title={id} body={<Criterion id={id} target={target}/>}>Back to {id}</Inspect>
}

export function Origin({id,target}){
 const {pageData:page,demo}=useDevelopment()
 const {request,actions}=page
 const row=id&&page.criteria.find(c=>c.id===id)
 const relevant=row?page.requirements.filter(r=>row.linked&&r.id===row.requirementId):page.requirements
 return <div className="gw-stack gdq-panel">
 <p>{request?.original?'“'+request.original+'”':request?.summary||'No request was shared.'}</p>
 {demo&&<p>Simulation · The sources below belong to the example.</p>}
 {relevant.map(r=><div key={r.id} className="gw-stack gdq-card">
 <h3>{join([r.id,r.title])}</h3>
 <p>{join([r.text,refs(r.origin)])||'No additional text recorded.'}</p>
 <div className="gw-bar"><Route intent={r.destination}>Product</Route>
 {page.features.filter(f=>f.id===r.featureId).map(f=><React.Fragment key={f.id}>
 <span>{join([f.id,f.name])}</span><Route intent={f.destination}>Feature</Route></React.Fragment>)}</div>
 </div>)}
 {row&&!relevant.length&&<p>No verified parent requirement.</p>}
 {row&&!!row.origin.length&&<p>{refs(row.origin)}</p>}
 <div className="gw-bar"><Route intent={actions.discovery} focus={id?{criterion:id,target}:page.selection}>Open Discovery</Route>
 {id&&<BackTo id={id} target={target}/>}</div>
 </div>
}

function Proof({proof}){
 const t=proof.target
 return <div className="gdq-proof">
 <strong>{join([proof.ref.id,proof.validity])}</strong>
 <small>{join([proof.runId,proof.result,proof.at])}</small>
 <small>{join([targetName(t),t?.device,t?.environment,t?.build,t?.revision])}</small>
 {proof.reason&&<small>{proof.reason}</small>}
 </div>
}

function CheckRecord({check}){
 const {pageData:page,demo}=useDevelopment()
 const {target,proofs}=check
 const current=proofs.some(p=>p.runId===check.runId&&p.validity==='current')
 return <>
 <h3>{join([check.caseId,check.kind,targetName(target),target.device,target.environment])}</h3>
 <p>{join([check.runId||'No confirmed run',check.result,check.revision,check.at])}</p>
 <p>{join([demo?'Simulation':null,'Build '+(check.build||'not recorded'),'Review revision '+(page.revision||'unknown')])}</p>
 {!current&&<p>No current capture or other verified evidence is available for this check.</p>}
 {proofs.map((proof,i)=><Proof key={i} proof={proof}/>)}
 </>
}

function CaseDetail({id,index}){
 const {pageData:page}=useDevelopment()
 const row=page.criteria.find(c=>c.id===id)
 const check=row?.checks[index]
 if(!check)return <p>The selected case is no longer available.</p>
 return <div className="gdq-panel gw-stack">
 <p>{join([id,row.text,check.status])}</p>
 <CheckRecord check={check}/>
 <div className="gw-bar">
 <Route intent={check.destination}>Open in Quality</Route>
 <Route intent={check.validation}>Final validation</Route>
 <BackTo id={id} target={check.target.platformId}/>
 </div></div>
}

export function Criterion({id,target}){
 const {pageData:page}=useDevelopment()
 const c=page.criteria.find(row=>row.id===id)
 if(!c)return <p role="status">The selected criterion is no longer available.</p>
 const focus=target||c.actions.validation?.params.target
 const fields=[['Given',c.given],['When',c.when],['Expected',c.expected],['Measure',c.measure]]
 return <div className="gdq-panel gw-stack">
 <h3>{join([c.text,c.targets.map(targetName).join(' + ')])}</h3>
 <div className="gw-bar"><Status label={c.status}/>{c.linked?<span>{c.requirementId}</span>:<span>Parent unconfirmed</span>}</div>
 {fields.some(([,value])=>value)&&<dl>{fields.map(([name,value])=>value&&<div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
 {c.checks.map((check,i)=><div key={i} className="gw-stack gdq-card" aria-current={focus&&check.target.platformId===focus?'true':undefined}>
 <div><Status label={check.status}/></div>
 <CheckRecord check={check}/>
 <div className="gw-bar">
 <Inspect title={check.caseId} body={<CaseDetail id={id} index={i}/>}>Open check {check.caseId}</Inspect>
 {c.checks.length>1&&<Route intent={check.validation}>Final validation · {targetName(check.target)||check.caseId}</Route>}
 </div></div>)}
 {!c.checks.length&&(c.status==='Test needed'?<>
 <p>No case is mapped to this criterion. A test is still needed.</p>
 <div><Route intent={c.actions.quality}>Open coverage in Quality</Route></div></>:<p>Case mapping is unavailable.</p>)}
 {c.tasks.map(task=><div key={task.id} className="gw-stack gdq-card">
 <p>{join([task.id,task.title,task.status])}</p><div><Route intent={task.destination}>Related task</Route></div>
 </div>)}
 <div className="gw-bar">
 <Inspect title="Original request" body={<Origin id={id} target={focus}/>}>Original request</Inspect>
 <Inspect title="Traceability" body={<Traceability id={id} target={focus}/>}/>
 {c.checks.length<=1&&<Route kind="primary" intent={c.actions.validation} focus={{criterion:id,target:focus}}>Final validation</Route>}
 </div>
 </div>
}

export function Traceability({id,target}){
 const {pageData:page,open}=useDevelopment()
 const relevant=id?page.criteria.filter(c=>c.id===id):page.criteria
 return <div className="gdq-panel gw-stack">
 <p>{join([page.work?.id,page.title])}</p>
 {relevant.map(c=><div key={c.id} className="gdq-card gw-stack">
 <Row title={join([c.id,c.text])} detail={join([c.requirementId,c.targets.map(targetName).join(' + '),c.status])}
 onClick={()=>open(c.id,<Criterion id={c.id} target={target}/>)}/>
 <p>{join([c.caseIds.join(', ')||(c.status==='Test needed'?'No case':'Mapping unavailable'),c.taskIds.join(', '),refs(c.origin)])}</p>
 {page.trace.filter(d=>d.criteria.includes(c.id)).map(d=><p key={d.decision.id}>{join([d.decision.id,d.state,d.reason])}</p>)}
 {id&&<div className="gw-bar"><Route intent={c.actions.validation} focus={{criterion:id,target:target||c.actions.validation?.params.target}}>Final validation</Route>
 <BackTo id={id} target={target}/></div>}
 </div>)}
 {!relevant.length&&<p>No verified criteria to trace.</p>}
 </div>
}

export function Coverage(){
 const {pageData:page,open}=useDevelopment()
 const {coverage}=page
 return <div className="gdq-panel gw-stack">
 <h3>{passed(coverage)}</h3>
 <p>{summary(coverage)}</p>
 <p>The count covers unique criteria. Linked cases and task progress are shown separately.</p>
 {!!coverage.unmappedIds.length&&<p>Without a test · {refs(coverage.unmappedIds)}</p>}
 {!!coverage.unresolved.length&&<p>Missing or ambiguous · {refs(coverage.unresolved)}</p>}
 <div>{page.criteria.map(c=><Row key={c.id} title={join([c.id,c.text])} note={c.status}
 detail={join([c.targets.map(targetName).join(' + '),c.caseIds.join(', '),...c.tasks.map(t=>t.id+' '+t.status)])}
 onClick={()=>open(c.id,<Criterion id={c.id}/>)}/>)}</div>
 <div className="gw-bar"><Route intent={page.actions.validation}>Final validation</Route></div>
 </div>
}

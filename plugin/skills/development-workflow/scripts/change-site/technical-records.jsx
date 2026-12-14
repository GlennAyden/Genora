import React from 'react'
import {destinationFor} from './navigation.mjs'
import {relationship} from './record-links.mjs'
import {recordHref} from './operations-model.mjs'
import {distributionIssues} from './runtime-proof.mjs'
import {diagnostic} from './ui-labels.mjs'
import {runtimeLabel} from './testing-view.mjs'
import {resultLabel} from './validation-model.mjs'
import {Time} from './studio-time.jsx'
import {levels} from './technical-model.mjs'
import {records} from './product-data.mjs'

export function references(m){
 const index=records(m.content?.registry?.entries)
 const sources=new Map(index)
 for(const type of ['cases','runs','releases','monitors','incidents','services','evidence']){
  for(const x of m[type]||[])sources.set(x.id,{...x,type})
 }
 function link(id,text=id){
  if(!id)return null
  const x=sources.get(id)
  const href=['monitors','incidents'].includes(x?.type)?recordHref(id):x&&destinationFor(x,m)
  return href&&(href!==relationship(id)||index.has(id))?<a key={id} href={href}>{text}</a>:<span key={id}>{text} · Not indexed</span>
 }
 return {index,sources,link,m}
}
export function Level({level}){return <b className="te-level" data-level={level}>{levels[level]}</b>}
const line=(...values)=>values.filter(Boolean).join(' · ')
function Facts({values}){
 return <dl>{Object.entries(values).filter(([,v])=>v).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
}
function Evidence({row,refs}){
 const {m,sources,link}=refs
 if(!row.evidence.length)return null
 return <div className="te-proof">{row.evidence.map(id=>{
  const x=sources.get(id)
  const gaps=row.point===33?distributionIssues(m,row.data,x):[]
  const state=m.content?.staleEvidence?.includes(id)?'Outdated':m.content?.evidenceState?.[id]
  const assessment=!x?'Missing':gaps.length?'Check '+gaps.join(', '):row.point===33||row.matchingEvidence?.includes(id)?'Matching evidence':
   row.matchingEvidence?'No match':state?'File · '+state:'File not checked'
  return <span key={id}>{link(id)} · {assessment} {x?.url&&/^assets\/[\w.-]+$/.test(x.url)&&<a href={x.url} target="_blank" rel="noreferrer">Open file ↗</a>}</span>
 })}</div>
}
function Detail({r,refs}){
 const {data:x,point,level,reason,current}=r
 const {link,sources}=refs
 if(point===32&&x.caseId)return <>
  <strong>{x.runtime==='contract'?'Contract only · ':''}{resultLabel(current?.result||x.result)}</strong> · {link(x.caseId)} {r.name!==r.id&&r.name!==x.caseId&&r.name}
  <div>{line(r.platform,x.device,r.environment,current?.required&&'Required',x.revision)} {x.at&&<> · <Time at={x.at}/></>}</div>
  {x.caseId!==r.id&&<div>{line(x.runtime!=='contract'&&runtimeLabel(x),x.runtimeName)}</div>}
  {r.history?<small>Earlier run · excluded from current totals</small>:level!=='verified'?<small>{current?.result==='untested'?'Run this case on the listed target.':reason||r.message}</small>:<small>{reason?.split(' · ')[0]||'Runtime evidence confirmed'}</small>}
 </>
 if(point===33&&x.id)return <>
  <strong>{r.name}</strong> · {line(x.status,r.platform,r.environment,x.revision||'Revision unavailable')}
  <Facts values={{Build:x.build||'Unknown',Artifact:x.artifact||'Unknown',Distribution:x.distribution||'Unconfirmed'}}/>
  {level!=='verified'&&<small>{reason==='Distribution unconfirmed'?'Check deployment status in Release history.':reason||r.message}</small>}
 </>
 if(point===34){
  const c=r.comparison
  const list=a=>a?.join(', ')||'None'
  return <>
   <strong>{line(r.name,r.platform)}</strong>
   {c?.baseline?<><div>Compared with {link(c.baseline,refs.index.get(c.baseline)?.name||c.baseline)}</div>
    <Facts values={{Shared:list(c.same),'Baseline only':list(c.missing),'Target only':list(c.extra)}}/></>:
    c?<><div>{c.unavailable?'Comparison unavailable':'No baseline'}</div><Facts values={{'Key names':list(c.keys)}}/></>:
    <div>Key inventory unavailable</div>}
  </>
 }
 if(point===35&&x.id)return <>
  <strong>{r.name}</strong> · {x.status}
  <div>{link(x.serviceId,sources.get(x.serviceId)?.name)}{x.serviceId&&' · '}{line(r.environment,x.owner||'Unassigned')} · <Time at={x.at||'Time unavailable'}/></div>
  {x.monitorId&&<div>Monitor · {link(x.monitorId)}</div>}
  {x.runbook&&<div>Runbook · {x.runbook}</div>}
  {x.recovery&&<div>Recovery · {x.recovery}</div>}
  <small>{line(x.action,!r.evidence.length&&'No matching evidence')}</small>
 </>
 if(point===36&&x.id)return <>
  <strong>{r.name}</strong> · {({pass:'Reported pass',fail:'Failed',unknown:'Not checked',exempt:'Exempt'})[x.result]||'Unknown'} {x.at&&<> · <Time at={x.at}/></>}
  {!!x.affectedIds?.length&&<div className="te-inline">Scope {x.affectedIds.map(id=>link(id))}</div>}
  {x.reason&&<div>{x.reason}</div>}
  {x.result==='pass'&&level!=='verified'&&<small>Check the evidence, date and scope before confirming.</small>}
  {x.result==='exempt'&&!x.reason&&<small>Missing exemption rationale</small>}
 </>
 return <>{r.message||r.name}</>
}
export function CheckRow({r,refs,selected}){
 const {link,index}=refs
 const primary=r.id&&r.id!==r.data.caseId&&link(r.id)
 const related=primary&&index.has(r.id)&&primary.props.href!==relationship(r.id)
 return <div className="te-row" data-row={r.key} data-selected={selected||undefined} tabIndex={-1}>
  <div className="te-id"><Level level={r.level}/>{primary}</div>
  <div><Detail r={r} refs={refs}/><Evidence row={r} refs={refs}/></div>
  {related&&<a className="te-rel" href={relationship(r.id)}>View relationships</a>}
 </div>
}
export function Languages({rows,id}){
 return <div className="te-matrix" role="table" aria-label="Static analysis coverage">
  <div role="row" className="te-head">{['Language','Checked','Skipped','Method and limits'].map(x=><div key={x} role="columnheader">{x}</div>)}</div>
  {rows.map(r=><div role="row" tabIndex={-1} data-row={r.key} data-selected={id===r.key||undefined} key={r.key}>
   <div role="cell"><strong>{r.name}</strong><Level level={r.level}/></div>
   <div role="cell">{r.lang?.checked??'—'}<span> checked</span></div>
   <div role="cell">{r.lang?.skipped??'—'}<span> skipped</span></div>
   <div role="cell">{r.lang?.limits?diagnostic(r.lang.limits):r.message}
    {!!r.lang?.skipped&&<small>Skipped file names and reasons are unavailable in this summary.</small>}</div>
  </div>)}
 </div>
}

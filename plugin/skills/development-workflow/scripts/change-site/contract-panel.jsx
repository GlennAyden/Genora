import {categories} from './contract-groups.mjs'
import React,{useMemo,useRef,useState} from 'react'
import {integrationLink} from './engineering-route.mjs'
import {useResultWindow} from './result-window.jsx'
import {contractResults,contractView} from './contract-view.mjs'
import './contract-panel.css'

const groups=[
 ['http','HTTP links','A matched client or handler records a source reference.'],
 ['storage','Storage queries','Recorded steps are declarations. Candidates still need confirmation.'],
 ['access','Access policy','Local guard signals need verification against middleware and gateway rules.'],
 ['environment','Environment keys','Only key names and their recorded environments are shown.'],
 ['dependencies','Dependency direction','Check incoming references against the architecture boundaries.']
]
function Location({row}){
 if(!row.path)return null
 return <code className="ct-source">{row.path}{row.line?' · line '+row.line:''}</code>
}
function References({rows}){
 if(!rows.length)return null
 return <span className="ct-refs">{rows.map(({id,label,href})=>href?
  <a key={id} href={href}>{label} <span aria-hidden="true">→</span></a>:<code key={id}>{id}</code>)}</span>
}
function Findings({view}){
 const [query,search]=useState(''),[level,select]=useState('')
 const input=useRef(null)
 const rows=useMemo(()=>contractResults(view.findings,query,level),[view,query,level])
 const page=useResultWindow('contracts',rows.map(r=>r.key),[],'[data-contract-finding]',12)
 function reset(){
  search('')
  select('')
  input.current.focus()
 }
 return <>
  <div className="ct-filters" role="search" aria-label="Contract findings">
   <input ref={input} type="search" aria-label="Search contract findings" placeholder="Search findings, fields or files…" value={query}
    onChange={event=>search(event.target.value)}/>
   <select value={level} aria-label="Contract severity" onChange={event=>select(event.target.value)}>
    <option value="">All findings</option>
    <option value="conflict">Conflicts · {view.conflicts}</option>
    <option value="review">Needs review · {view.review}</option>
    {Object.entries(view.groups.findings).filter(([id,count])=>id!=='conflict'&&count).map(([id,count])=>
     <option key={id} value={id}>{categories[id]} · {count}</option>)}
   </select>
   {(query||level)&&<button type="button" aria-label="Reset contract filters" onClick={reset}>Reset</button>}
  </div>
  <p className="ct-caption" role="status">{rows.length?rows.length+' of '+view.findings.length+(view.findings.length===1?' finding':' findings · Conflicts first'):'No matching findings. Try another field, ID or source file.'}</p>
  <div ref={page.ref}>
   {rows.slice(0,page.limit).map(r=><div key={r.key} className="ct-row" data-contract-finding={r.code} data-severity={r.severity} tabIndex={-1}>
    <span className="hc-badge" data-level={r.severity==='conflict'?'issue':'review'}>{r.severity==='conflict'?'Conflict':'Review'}</span>
    <div>
     <strong>{r.label}</strong> · {categories[r.group]}{r.field&&<> · <code>{r.field}</code></>}
     <p>{r.message}</p>
     <Location row={r}/>
     <References rows={r.refs}/>
    </div>
    {(r.expected||r.observed)&&<dl className="ct-values">
     {r.expected&&<><dt>Expected</dt><dd>{r.expected}</dd></>}
     {r.observed&&<><dt>Observed</dt><dd>{r.observed}</dd></>}
    </dl>}
   </div>)}
   {page.more}
  </div>
 </>
}

function Evidence({group,items,view}){
 const [kind,title,summary]=group
 const page=useResultWindow('contracts-'+kind,items.map((_,i)=>i),[],'[data-contract-observation]',10)
 return <details data-contract-detail={kind}>
  <summary>{title} · {items.length}</summary>
  <p className="ct-caption">{summary}</p>
  <div ref={page.ref}>
   {items.slice(0,page.limit).map((r,i)=><div data-contract-observation={kind} key={i} tabIndex={-1}>
    {kind==='http'&&<strong>{r.method} · {r.role}{r.outcome&&' · '+r.outcome}{r.status&&' · HTTP '+r.status}{r.confidence==='candidate'?' · Candidate':''}</strong>}
    {kind==='environment'&&<><code>{r.key}</code> · {r.observed}</>}
    {kind==='storage'&&<><strong>{r.action||'Unknown action'}</strong> · {r.confidence}
     {r.columns?.length>0&&<> · <code>{r.columns.join(', ')}</code></>}</>}
    {kind==='dependencies'&&<><strong>{r.fromArea} → {r.toArea}</strong> · {r.level} · <code>{r.to}</code></>}
    {kind==='access'&&<>Expected <strong>{r.expected}</strong> · Observed <strong>{r.observed}</strong></>}
    <Location row={r}/>
    {kind==='http'&&r.helperPath&&<small>Response helper · <Location row={{path:r.helperPath,line:r.helperLine}}/></small>}
    {kind==='access'&&r.hints?.length>1&&r.hints.map((hint,j)=><small key={j}>{hint.category} · <Location row={hint}/></small>)}
    <References rows={view.references(r)}/>
   </div>)}
   {page.more}
  </div>
 </details>
}
function Scope({report,coverage}){
 const counts=report.counts
 return <details data-contract-detail="scope">
  <summary>Coverage and limits{report.limits?.length?' · '+report.limits.length:''}</summary>
  <p>{report.confidence||'These checks use static sources. Test runtime behavior separately.'}</p>
  {counts&&<p>Request sites · {counts.requests??'Unknown'} · Handler observations · {counts.handlers??'Unknown'}</p>}
  {counts?.linkedOperations>0&&<p>Linked operations · {counts.linkedOperations} · Observed success shapes · {counts.successShapes??'Unknown'}</p>}
  {counts?.candidateShapes>0&&<p>Candidate success shapes · {counts.candidateShapes} · Verify the wrapper before relying on these responses.</p>}
  {coverage?<><p>Script files inspected · {coverage.inspected??'Unknown'} of {coverage.eligible??'unknown'} eligible · Skipped · {coverage.skipped??'Unknown'} · Other languages · {coverage.unsupported??'Unknown'}</p>
   {coverage.languages?.length>0&&<ul>{coverage.languages.map(x=><li key={x.ext}><code>{x.ext}</code> · {x.parser==='unavailable'?'Parser unavailable':x.parser+' · '+x.parsed+' of '+x.selected+(x.selected===1?' file':' files')}</li>)}</ul>}</>:
   <p>Source parsing coverage is unavailable for this snapshot.</p>}
  {report.limits?.length>0&&<ul>{report.limits.map((message,i)=><li key={i}>{message}</li>)}</ul>}
 </details>
}

export function ContractPanel({m}){
 const report=m.content?.contracts
 const coverage=m.content?.syntaxCoverage
 const view=useMemo(()=>contractView(m),[m])
 const count=view.findings.length
 const description=!report?'Unavailable':count?
  [view.conflicts&&view.conflicts+(view.conflicts===1?' conflict':' conflicts'),view.review&&view.review+' to review'].filter(Boolean).join(' · '):
  report.status==='unknown'?'Unverified':report.limits?.length?'Partial scope':'No findings reported'
 return <details className="hc-import hc-contracts" id="contracts">
  <summary><span>Contract checks</span> <span className="hr-state" data-state={view.conflicts?'blocked':view.review?'review':report?.status}>{description}</span></summary>
  <div className="ip-content">
   {report?<><div className="ct-scope">
    <span>Static analysis · {report.scope||'Scope unavailable'}{Number.isInteger(coverage?.inspected)&&' · '+coverage.inspected+(coverage.inspected===1?' script inspected':' scripts inspected')}</span>
    <a href={integrationLink()}>Open integration →</a>
   </div>
   {report.counts?.omitted>0&&<p>{report.counts.omitted} more {report.counts.omitted===1?'finding was':'findings were'} omitted. Review a narrower source selection.</p>}
   {count?<Findings view={view}/>:<p>{report.status==='unknown'?'No supported exchanges were observed. Check the mapped sources.':'No mismatches reported in this scope. Runtime behavior still needs evidence.'}</p>}
   <Scope report={report} coverage={coverage}/>
   {groups.map(group=>{
    const rows=report[group[0]]
    return Array.isArray(rows)&&rows.length>0?<Evidence group={group} key={group[0]} items={rows} view={view}/>:null
   })}</>:<p>This snapshot has no contract report. <a href={integrationLink()}>Review the engineering mappings →</a></p>}
  </div>
 </details>
}

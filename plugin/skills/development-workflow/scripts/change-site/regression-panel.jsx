import React,{useState} from 'react'
import {recordURL,testLink} from './record-links.mjs'
import {typeOf} from './registry-model.mjs'
import {resultLabel} from './validation-model.mjs'
import {directedPaths,scopedDiff} from './regression-view.mjs'
import './regression-panel.css'

const statuses={blocked:'Blocked',review:'Needs review',ready:'Evidence current',unknown:'Coverage unknown'}
const proof={missing:'Missing evidence',stale:'Stale evidence',current:'Current evidence',unverified:'Unverified evidence'}
const gaps={
 'regression-unmapped':'No regression case linked','regression-incomplete':'Incomplete regression record',
 'case-unmapped':'Case not mapped','execution-unknown':'No required execution recorded',
 'test-file-unverified':'Test file unconfirmed','indirect-candidate':'Confirm the indirect link',
 'rerun-required':'Rerun required','additional-failure':'Additional environment failed',
 'criterion-unmapped':'Unmapped acceptance criterion','policy-conflict':'Check the test policy',
 'not-created':'Test not created','required-unmapped':'Required test not mapped',
 'required-review':'Review required evidence','policy-unknown':'Test policy unknown',
 'coverage-unknown':'Coverage unknown','target-unmapped':'Platform not covered',
 'contract-conflict':'Contract conflict','contract-review':'Review the contract'
}
const label=s=>s?.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[._-]/g,' ').replace(/\bIds?\b/g,'').trim()
const join=items=>items.filter(Boolean).join(' · ')
function testURL(kind,id){
 const params=new URLSearchParams(location.search)
 for(const key of ['tc_query','tc_pick','tc_group'])params.delete(key)
 return testLink(kind,id,'?'+params)
}

function PathViewer({m,impact}){
 const [term,search]=useState(''),[id,choose]=useState('')
 const paths=directedPaths(impact,term)
 const current=paths.find(p=>p.id===id)||paths[0]
 const entries=new Map((m.content.registry?.entries||[]).map(e=>[e.id,e]))
 const steps=current?[{to:current.rootId},...current.steps]:[]
 return <>
  <div className="rp-controls">
   <input aria-label="Search impact paths" type="search" placeholder="Filter paths by ID or file" value={term}
    onChange={e=>{search(e.target.value);choose('')}}/>
   <select aria-label="Impact destination" disabled={!current} value={current?.id||''} onChange={e=>choose(e.target.value)}>
    {!current&&<option value="">No paths found</option>}
    {paths.map(p=><option key={p.id} value={p.id}>{join([p.id,entries.get(p.id)?.name])}</option>)}
   </select>
  </div>
  <small role="status">{current?current.rootId+' → '+current.id+' · '+current.steps.length+(current.steps.length===1?' step':' steps'):'No matching paths. Try another ID or file.'}</small>
  {!!steps.length&&<ol className="rp-steps" aria-label="Directed impact path">{steps.map(({to,field},i)=>{
   const row=entries.get(to)
   return <li key={i}>
    <small>{join([i?label(field):'Start',row?typeOf(row):'Source'])}</small>
    {row?<a href={recordURL(row.type,to,m)}>{to}</a>:<b>{to}</b>}
    {row?.name&&row.name!==to&&<span>{row.name}</span>}
   </li>
  })}</ol>}
 </>
}

export function TargetEvidence({row}){
 if(!row.targets?.length)return null
 return <details className="rp-targets">
  <summary>Evidence by target · {row.targets.length}</summary>
  {row.targets.map((t,i)=><div className="rp-row" key={i}>
   <div><b>{join([t.platformId,t.device,t.environment])||'Target unspecified'}</b>
    <small>{join([t.required?'Required':'Optional',t.runtime||'Runtime not recorded',t.revision])}</small></div>
   <div><span>{resultLabel(t.result)}</span><small>{proof[t.evidence]}</small></div>
   <div>{t.runId&&<a href={testURL('run',t.runId)}>{t.runId}</a>}
    {t.evidenceIds?.map(id=><a key={id} href={testURL('proof',id)}>{id}</a>)}</div>
  </div>)}
 </details>
}

export function RegressionPanel({m,impact,compare}){
 const [showPaths,setShowPaths]=useState(false)
 const plan=impact?.regression
 if(!plan)return null
 const {status,coverage,documents,risks,gaps:needs}=plan
 const paths=directedPaths(impact),diff=compare?scopedDiff(m,impact):[]
 return <section className="rp-plan" data-plan-status={status} aria-label="Regression plan">
  <div className="tc-line">
   <h4>Regression plan</h4>
   <span className="tc-state" data-attention={status==='blocked'||status==='review'} data-good={status==='ready'}>{statuses[status]}</span>
  </div>
  <p className="tc-muted">{coverage.required?coverage.passed+' of '+coverage.required+(coverage.required===1?' required check has':' required checks have')+' current passing evidence.':'No required results confirmed.'} Suggested order only. No tests were run by this review.</p>
  {!!paths.length&&<details onToggle={e=>setShowPaths(e.currentTarget.open)}>
   <summary>Impact paths · {paths.length}</summary>
   {showPaths&&<PathViewer m={m} impact={impact}/>}
  </details>}
  {!!diff.length&&<details><summary>Changes since the last index · {diff.length}</summary>
   {diff.map(({id,field,before,after},i)=><div className="rp-row" key={i}>
    <b>{id} · {label(field)}</b><span>Before<code>{before}</code></span><span>After<code>{after}</code></span>
   </div>)}
  </details>}
  {!!risks.length&&<details><summary>Related findings · {risks.length}</summary>
   {risks.map(r=><div className="rp-row" key={r.findingId}>
    <a href={testURL('finding',r.findingId)}>{r.findingId}</a>
    <span>{join([r.severity,r.priority,r.state,r.platformId])}</span>
    {r.caseId?<a href={testURL('case',r.caseId)}>{r.caseId}</a>:<span>Unmapped</span>}
   </div>)}
  </details>}
  {!!needs.length&&<details><summary>Evidence and coverage gaps · {needs.length}</summary>
   <ul className="tc-notes">{needs.map((g,i)=><li key={i}>{join([gaps[g.code]||label(g.code),g.featureId,g.kind,g.caseId,g.platformId,g.findingId,g.check,...g.ids||[]])}</li>)}</ul>
  </details>}
  {!!documents.length&&<details><summary>Affected documents · {documents.length}</summary>
   <ul className="tc-notes">{documents.map(d=><li key={d.id}><a href={recordURL('documents',d.id,m)}>{d.path}</a></li>)}</ul>
  </details>}
 </section>
}

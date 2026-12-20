import {statusLabel,diagnostic} from './ui-labels.mjs'
import {TestingCoverage,kindName} from './testing.jsx'
import React,{useLayoutEffect,useState} from 'react'
import {Time} from './studio-time.jsx'
import {matchesCase,runtimeLabel,caseURL,readSelection,searchURL,runGroup} from './testing-view.mjs'
import {groupBy} from './product-data.mjs'
import {Gallery} from './canvas-view.jsx'
import {named,names} from './canvas-model.mjs'
import {resultLabel} from './validation-model.mjs'
import {RouteScope} from './route-scope.jsx'
import {TaskOrigins} from './task-trace.jsx'
import {PhaseReviews} from './phase-ui.jsx'

function VisualCheck({a,v,s}){
 const items=['before','design','actual','diff'].map((k,i)=>({name:['Before','Reference','Implementation','Difference'][i],image:v[k]}))
 const available=items.filter(x=>x.image)
 const missing=items.filter(x=>!x.image).map(x=>x.name)
 return <>
  <h2>{a.name} · {s}</h2>
  <div className="tc-visual-status">
   <b>{a.evidence||'Unverified'} · {v.captured?<Time at={v.captured}/>:'No capture time'}</b>
   {(v.comparison?.reason||v.warning)&&<p>{diagnostic(v.comparison?.reason||v.warning)}</p>}
   {!v.design||!v.actual?<p>{!v.design?'Add the reference design. ':''}{!v.actual?'Capture the implementation for this screen and variant.':''}</p>:
    v.delta!=null&&<p>{v.exact} different pixels (RGBA) · {v.delta} above the 0.1 threshold · {v.size}</p>}
   {v.delta!=null&&v.comparison?.state==='provisional'&&<p>Matching pixels alone cannot verify this implementation.</p>}
   <details><summary>Comparison details</summary>
    <p>{[a.id,a.platformId,v.id,v.device,s,v.theme,v.orientation].filter(Boolean).join(' · ')}</p>
    <p>Design revision · {v.designRevision||v.captureMeta?.designRevision||'Not recorded'}</p>
    <p>Code revision · {v.captureMeta?.revision||'Not recorded'}</p>
    {v.warning&&v.comparison?.reason&&v.warning!==v.comparison.reason&&<p>{diagnostic(v.warning)}</p>}
    {v.delta==null&&<p>Two comparable PNG files of the same size are required.</p>}
   </details>
  </div>
  {v.design&&v.design===v.actual&&<p role="note">Reference and implementation use the same asset. Capture the running application independently.</p>}
  {!!missing.length&&<p className="tc-muted">No evidence yet · {missing.join(' · ')}</p>}
  {!!available.length&&<><button type="button" onClick={()=>document.getElementById('tc-wide').showModal()}>Wide preview</button>
   <Gallery items={available}/></>}
  <dialog id="tc-wide" aria-label="Wide preview">
   <form method="dialog"><strong>{a.name} · {s}</strong><button autoFocus>Close preview</button></form>
   {available.length?<Gallery items={available}/>:<p>Capture this screen to compare images.</p>}
  </dialog>
  {v.crop&&<details><summary>Changed area · {v.region.w} × {v.region.h} px</summary><a href={v.crop} target="_blank" rel="noreferrer">Open capture detail ↗</a></details>}
  {(a.tests?.length||a.requirement||a.source)?<><h2>Screen tests</h2><p>{[a.requirement,a.source,statusLabel(a.status)].filter(Boolean).join(' · ')}</p>
   {a.tests?.map((x,i)=><p key={i}>{x}</p>)}</>:null}
 </>
}


const proofState={Missing:'Missing',Outdated:'Outdated',Valid:'Valid',Mismatch:'Mismatch'}
export function targetLabel(m,x){
 return [x.platformId&&named(m.targets,x.platformId),x.device,x.environment].filter(Boolean).join(' · ')
}
export function Evidence({m,item}){
 const state=m.content?.evidenceState?.[item.id]
 const safe=typeof item.url==='string'&&/^(?:https?:\/\/|(?:\.\/)?assets\/)/i.test(item.url)
 return <p className="tc-proof" tabIndex={-1} data-evidence-id={item.id}>
  <b>{item.id}</b> · Evidence · {proofState[state]||state||'Unconfirmed'} · {safe?<a href={item.url} target="_blank" rel="noopener noreferrer">{item.ref} ↗</a>:item.ref}
 </p>
}
export function Run({run,evidence,result,m,summaryShown=false}){
 const issues=m.content.testing?.runIssues?.[run.id]||[]
 const expired=result==='unverified'||run.result==='passed'&&(issues.length>0||run.evidenceIds?.some(id=>m.content.evidenceState[id]!=='Valid'))
 return <div className="operation" id={'run-'+run.id} tabIndex={-1} data-run-id={run.id}>
  {(!summaryShown||expired)&&<h3>{expired?'Retest required':resultLabel(run.result)} · {targetLabel(m,run)}</h3>}
  {!summaryShown&&<p className="tc-runtime">{[runtimeLabel(run),run.runtimeName].filter(Boolean).join(' · ')}</p>}
  {expired&&<p>Previous result · {resultLabel(run.result)}</p>}
  <small>{!summaryShown&&run.id+' · '}<Time at={run.at}/>{!summaryShown&&run.revision&&' · '+run.revision}</small>
  {!!issues.length&&<p>{issues.map(diagnostic).join(' · ')}</p>}
  {!issues.length&&!run.evidenceIds?.length&&<p>No evidence yet.</p>}
  {run.evidenceIds?.map(id=>evidence.has(id)?<Evidence key={id} m={m} item={evidence.get(id)}/>:<p key={id}>{id} · Evidence not found</p>)}
 </div>
}
function TestCases({m,focus,reset,query,search}){
 const byCase=groupBy(m.runs||[],'caseId')
 const latestByCase=groupBy(m.content.environmentResults||[],'caseId')
 const evidence=new Map((m.evidence||[]).map(e=>[e.id,e]))
 const targets=[...(m.screens||[]),...(m.endpoints||[]),...(m.features||[]),...(m.services||[]),...(m.entities||[])]
 const rows=(m.cases||[]).filter(c=>!focus||focus.ids.has(c.id)).map(c=>{
  const runs=(byCase.get(c.id)||[]).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
  const info=m.content.testing?.caseInfo?.[c.id]
  return {...c,info,target:named(targets,c.targetId),runs,latest:latestByCase.get(c.id)||[]}
 }).filter(c=>!query||matchesCase(c,query,{
  target:r=>targetLabel(m,r),features:names(m.features,c.info?.featureIds||[]),
  kind:kindName(c.kind),status:statusLabel(c.info?.status)
 }))
 return <>
  <div className="library-head"><h2>Test cases and evidence</h2>
   <input type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Search by case, target or revision…" aria-label="Search tests"/>
  </div>
  {focus&&<div className="tc-line"><b>{focus.label}</b><button type="button" data-case-reset="" onClick={reset}>Show all cases</button></div>}
  {!rows.length&&<p>{query?'No matching cases.':focus?'No selected cases available in this scope.':'No test cases mapped yet. Link a case to a feature, screen or acceptance criterion.'}</p>}
  {rows.map(c=>{
   const targets=new Map(c.latest.map(x=>[runGroup(x),{latest:x,older:[]}]))
   const current=new Set(c.latest.map(x=>x.runId))
   for(const run of c.runs){
    if(current.has(run.id))continue
    const key=runGroup(run)
    if(!targets.has(key))targets.set(key,{older:[]})
    targets.get(key).older.push(run)
   }
   const related=(c.info?.relatedIds||[]).filter(id=>id!==c.targetId&&!c.criterionIds?.includes(id))
   return <article key={c.id} id={'case-'+c.id} tabIndex={-1} data-case-detail={c.id}>
    <div className="tc-line">
     <small>{[c.id,kindName(c.kind),c.info?.regression&&'Regression',...c.criterionIds||[]].filter(Boolean).join(' · ')}</small>
     {c.info?.status&&<span className="tc-state" data-good={c.info.status==='Lulus'}>{statusLabel(c.info.status)}</span>}
    </div>
    <h2>{c.name}</h2>
    <TaskOrigins m={m} id={c.id}/>
    <p>Target · {c.target}{c.target!==c.targetId&&' ('+c.targetId+')'}</p>
    <p>Expected result · {c.expected}</p>
    {!!c.info?.featureIds?.length&&<p>Features · {names(m.features,c.info.featureIds)}</p>}
    {!!related.length&&<p>Relationships · {related.join(' · ')}</p>}
    {c.info?.sources?.map(path=><code key={path}>{path}</code>)}
    {c.reproduction&&<p>Trigger · {c.reproduction}</p>}
    {c.testReason&&<p>Test type rationale · {c.testReason}</p>}
    {c.testFile&&<><code>Test file · {c.testFile}</code>
     <small>{{empty:'No test code found',candidate:'Possible test declaration · confirm with the runner',unknown:'Test declaration not confirmed'}[c.info?.sourceSignal||'unknown']}</small></>}
    {c.testCommand&&<code>Command · {c.testCommand}</code>}
    {!targets.size&&<p>Not tested. Record a run and its target to establish the result.</p>}
    {[...targets].map(([key,{latest:x,older}])=>{
     const run=x?.runId&&c.runs.find(r=>r.id===x.runId)
     return <div key={key} className="tc-target">
      {x&&!x.required&&<small>Optional environment</small>}
      {run?<Run m={m} run={run} result={x.result} evidence={evidence}/>:<p>{targetLabel(m,x||older[0])} · {!x?'Historical results only':x.runId?'Run unavailable':'Not tested'}</p>}
      {!!older.length&&<details className="spec"><summary>Test history ({older.length})</summary><div className="practice">
       {older.map(item=><Run m={m} key={item.id} run={item} evidence={evidence}/>)}
      </div></details>}
     </div>
    })}
   </article>
  })}
 </>
}

function Findings({m,onPick}){
 return <><h2>Findings and regressions</h2>
 {!m.content.findings.length&&<p>No findings or regressions recorded.</p>}
 {m.content.findings.map(f=>{
  const id=f.regressionCaseId||f.regression?.caseId
  const test=m.cases?.find(t=>t.id===id)
  return <article key={f.id} id={'finding-'+f.id} tabIndex={-1} data-finding-id={f.id}>
   <small>{f.id} · {f.targetId} · {f.state} {m.targets?.length?targetLabel(m,f):''}</small><h3>{f.name}</h3>
   <p>Impact · {f.severity}　 Priority · {f.priority}{f.blocking&&f.state==='Open'?' · Blocks completion':''}</p>
   {f.owner&&<p>{f.owner}</p>}{f.reason&&<p>{f.reason}</p>}
   {f.fix&&<p>Fix · {f.fix}</p>}
   {id&&(m.content.environmentResults||[]).filter(x=>x.caseId===id).map(x=>
    <p key={runGroup(x)}>Latest result · {targetLabel(m,x)} · <b>{resultLabel(x.result)}</b>{x.runId&&' · '+x.runId}</p>)}
   {f.regression&&<p>{f.regression.missing.length?'Required to close · '+f.regression.missing.map(diagnostic).join(' · '):'Regression verified'}</p>}
   {test&&<button type="button" onClick={()=>onPick([id],id)}>Regression · {id} · View tests and evidence →</button>}
  </article>
 })}</>
}

// Project, change and feature views share one viewer. Drill-down stays within the active scope.
export function TestingReview({m,g,filter}){
 const key=g?.id||filter?.id||''
 function read(){
  const url=new URL(location.href)
  return {focus:readSelection(url),query:/^#(case|run)-/.test(url.hash)?'':url.searchParams.get('tc_query')||''}
 }
 const [{focus,query},restore]=useState(read)
 useLayoutEffect(()=>{
  function reveal(){
   const url=new URL(location.href)
   if(url.hash!=='#evidence'&&url.searchParams.has('tc_pick')){
    url.searchParams.delete('tc_pick')
    url.searchParams.delete('tc_group')
    history.replaceState(history.state,'',url)
   }
   restore(read())
  }
  reveal()
  window.addEventListener('popstate',reveal)
  window.addEventListener('hashchange',reveal)
  return ()=>{window.removeEventListener('popstate',reveal);window.removeEventListener('hashchange',reveal)}
 },[key])
 function search(value){
  const url=searchURL(location.href,value)
  history.replaceState(history.state,'',url)
  restore({focus:readSelection(url),query:value})
 }
 function pick(ids,label){
  const url=caseURL(location.href,ids,label)
  const button=document.activeElement
  const origin={hash:location.hash,y:window.scrollY,index:[...document.querySelectorAll('.tc-review button')].indexOf(button)}
  history.replaceState({...history.state,tcOrigin:origin},'')
  history.pushState({...history.state,tcOrigin:null},'',url)
  window.dispatchEvent(new Event('hashchange'))
 }
 function reset(){
  history.replaceState({...history.state,tcOrigin:null},'',caseURL(location.href,[]))
  window.dispatchEvent(new Event('hashchange'))
 }
 const scope=(g||filter)?.scope
 const cases=scope?(m.cases||[]).filter(x=>scope.cases.includes(x.id)):m.cases||[]
 const findings=scope?m.content.findings.filter(x=>scope.findings.includes(x.id)||g?.testImpact?.findingIds?.includes(x.id)):(m.content.findings||[])
 const model=scope?{...m,cases,content:{...m.content,findings}}:m
 const covered=new Set((m.runs||[]).filter(r=>!scope||scope.cases.includes(r.caseId)).flatMap(r=>r.evidenceIds||[]))
 const standalone=(m.evidence||[]).filter(e=>(!scope||scope.evidence.includes(e.id))&&!covered.has(e.id))
 const regression=<div id="regression" tabIndex={-1}><Findings m={model} onPick={pick}/></div>
 return <div className="tc-review">
  <PhaseReviews m={m} change={g} filter={filter}/>
  <div id="coverage" data-focus="13" tabIndex={-1}><TestingCoverage m={model} g={g} filter={filter} onPick={pick}/></div>
  {g&&regression}
  <div id="evidence" tabIndex={-1} className="tc-cases">
   <TestCases m={model} {...{focus,reset,query,search}}/>
  {standalone.length>0&&<><h3>Other evidence</h3>{standalone.map(e=><Evidence key={e.id} m={m} item={e}/>)}</>}
  </div>
  {!g&&regression}
 </div>
}
export function Validation({m,a,v,s,filter,controls}){
 const clear=new URLSearchParams({view:'Testing'})
 const params=new URLSearchParams(location.search)
 for(const key of ['xp_from','product_from'])if(params.get(key))clear.set(key,params.get(key))
 const banner=<RouteScope filter={filter} view="Testing" clear={'?'+clear}/>
 if(filter?.missing)return banner
 return <>
  {banner}
  <TestingReview m={m} filter={filter}/>
  {a.id&&(!filter||filter.scope.screens.includes(a.id))&&<section id="visual-check" tabIndex={-1}>
   {controls}
   <VisualCheck {...{a,v,s}}/>
  </section>}
  <section id="sources" tabIndex={-1}><h2>{filter?'Project source changes':'Source changes'}</h2>
  <p>{Object.keys(m.baseline||{}).length?m.drift.join(', ')||'Tracked hashes match':'No baseline yet. Record a source baseline to compare future changes.'}</p></section>
 </>
}

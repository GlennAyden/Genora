import React,{useState} from 'react'
import {useWorkspace,Button,Row,Pager,Empty,Details} from './workspace-ui.jsx'
import {label,labels,link} from './workspace-route.mjs'
import {testLink} from './record-links.mjs'
import {statusLabel} from './ui-status.mjs'
import {resultLabel} from './validation-model.mjs'
import {caseContext,resultScope} from './workspace-quality-scope.mjs'

export const tests=['Retest','Coverage','Cases & evidence','Visual','Runtimes']
export const qlink=(tab,item,params)=>link('Quality',tab,item,params)
export const value=(v)=>v==null?'—':v
export const display=v=>typeof v==='string'?statusLabel(resultLabel(v)):label(v)||'Unknown'
export const tone=v=>/passed|verified|^met$|^lulus$/i.test(v)&&!/unverified|not verified/i.test(v)?'pass':/issue|blocked|fail|review|incomplete|unverified|retest|gap|pending/i.test(v)?'warn':'neutral'
export const safeHref=s=>typeof s==='string'&&s.startsWith('?view=')?s:undefined
export const plural=(n,word)=>n==null?'—':n+' '+word+(n===1?'':'s')
export const groupBy=(rows,key)=>{
 const result=new Map()
 for(const row of rows){
  const id=row[key]
  if(!result.has(id))result.set(id,[])
  result.get(id).push(row)
 }
 return result
}
export function useQuality(){
 const ctx=useWorkspace(),{data,params}=ctx
 const p=params instanceof URLSearchParams?params:new URLSearchParams(params||location.search)
 const target=p.get('target')||p.get('platformId')||''
 const env=p.get('env')||p.get('environment')||''
 const revision=p.get('revision')||''
 const feature=p.get('feature')||''
 const scope=Object.fromEntries(Object.entries({target,env,revision,feature,device:p.get('device')}).filter(([,v])=>v))
 return {...ctx,q:data.quality,p,scope}
}
export function Search({value,set,label}){
 return <input type="search" placeholder={label} aria-label={label} value={value} onChange={e=>set(e.target.value)}/>
}
export function Paged({rows,children,size=20,state,pageKey,selected,footer}){
 const [pos,set]=useState({start:0,key:pageKey})
 const initial=selected?Math.max(0,Math.floor(rows.indexOf(selected)/size)*size):0
 const start=pos.key===pageKey&&pos.selected===selected&&pos.start<rows.length?pos.start:initial
 if(!rows.length)return <Empty state={state}/>
 const pager=<Pager total={rows.length} size={size} start={start} set={n=>set({start:n,key:pageKey,selected})}/>
 return <>{rows.slice(start,start+size).map(children)}
 {footer?footer(start,Math.min(rows.length,start+size),pager):pager}</>
}
export function Lines({rows,state,select}){
 const {open}=useWorkspace()
 return <Paged rows={rows||[]} state={state}>{(r,i)=>{
  const title=label(r)||r?.message||r?.reason||r?.path||r?.caseId||r?.runId||r?.milestone||r?.featureId||r?.verdict||'Details'
  const inspect=()=>open(title,<Details record={r}/>)
  return <Row key={i} title={title} detail={labels([r?.detail,r?.description,r?.reason,r?.at])} note={labels([r?.status,r?.level])}
   href={safeHref(r?.href)} onClick={r?.href?undefined:select?()=>select(r):typeof r==='object'?inspect:null}/>
 }}</Paged>
}
export function Evidence({ids}){
 const {q}=useQuality()
 const requested=new Set(ids||[])
 const records=q.evidence.filter(e=>!e.ambiguous&&requested.has(e.id))
 return <><h3>Evidence</h3>
 {records.map((e,i)=><Row key={i} title={label(e)} detail={labels([e.kind,e.environment,e.device,e.revision,e.at])}
 note={e.stale?'Review required':e.status} href={/^assets\/[\w-]+\.(?:webp|jpe?g|png|pdf|txt)$/i.test(e.url)?e.url:undefined}/>)}
 {!records.length&&<Empty>{requested.size?'Evidence not found':'No evidence linked'}</Empty>}
 {!!records.length&&requested.size>records.length&&<small>Some evidence could not be found.</small>}</>
}
export function QualitySheet({section,detail,note,actions,children}){
 const {data,model}=useQuality()
 return <div className="gq-sheet">
 <div className="gq-crumb">Quality　 /　 {section}<span>　 /　 {data.project.title}</span></div>
 <p>{detail}</p>
 <div className="gq-sheet-grid">{children}</div>
 <div className="gq-notebook"><b>{data.project.title}　 /　 {section}</b>
 {note||'Closing this panel returns to the originating view.'}</div>
 <div className="gq-sheet-actions">{actions}</div>
 <small>↗　Opens full view{model.demo&&'　·　Example data'}</small>
 </div>
}
export const qualityStatus=s=>({'Not run':'Pending','Retest required':'Needs review',Unknown:'Unknown'})[display(s)]||display(s)
export function CaseDetail({id,runId,selected}){
 const {q,data,scope,close}=useQuality()
 const [pane,show]=useState('')
 const {entry,history,results,result,run,evidenceIds}=caseContext(q,id,scope,selected,runId)
 if(!entry&&!history.length&&!results.length)return <Empty>Case unavailable</Empty>
 const features=data.features.items.filter(f=>!f.ambiguous&&entry?.featureIds?.includes(f.id))
 const platform=result?.platformId||run?.platformId||scope.target
 const platformName=label(data.project.targets.find(t=>t.id===platform))||platform
 const status=qualityStatus(result?.result||run?.result||entry?.status)
 const revision=result?.revision||run?.revision||data.project.revision
 const filters=selected||run?resultScope(selected||run,scope):scope
 const focus=target=>{
  show(target)
  requestAnimationFrame(()=>{
   const panel=document.querySelector('#gw dialog[open] .gq-case')
   if(panel){panel.closest('dialog').scrollTop=0;panel.querySelector('button')?.focus({preventScroll:true})}
   else document.querySelector('#gw dialog[open] .gq-sheet-actions .selected')?.focus()
  })
 }
 if(!pane)return <QualitySheet section="Cases & evidence"
  detail={labels([id,platformName,entry?.kind,status,revision&&'Revision '+revision])}
  actions={<><Button kind="selected" onClick={()=>focus('evidence')}>View evidence</Button>
  <Button href={qlink('Cases & evidence')}>Show all cases</Button>
  <Button onClick={close}>Return to source</Button></>}>
  <Row title="Expected" detail={entry?.expected||'Check the acceptance criteria.'} onClick={()=>focus('expected')}/>
  <Row title="Actual" detail={result?.conflictingRunId?'Conflicting run reference':!run?'Run not recorded':labels([status,run.at])} onClick={()=>focus('evidence')}/>
  <Row title="Steps & evidence" detail="Open the run and associated artifacts." onClick={()=>focus('evidence')}/>
  <Row title="Run history" detail={labels([platformName,'Compare earlier executions'])} onClick={()=>focus('history')}/>
  <Row title="Related feature" detail={labels(features)||'No related feature'} href={features.length===1?qlink('Cases & evidence',null,{...filters,feature:features[0].id}):undefined} onClick={features.length===1?undefined:()=>focus('features')}/>
  <Row title="Regression & impact" detail="Follow changes and verify the fix." onClick={()=>focus('regression')}/>
 </QualitySheet>
 return <div className="gw-stack gq-case">
 <Button onClick={()=>focus('')}>‹　Case details</Button>
 {pane==='expected'&&<><Details record={{case:id,kind:entry?.kind,expected:entry?.expected,criteria:entry?.criterionIds}}/>
 {data.product.criteria.filter(c=>entry?.criterionIds?.includes(c.id)).map((c,i)=><Row key={i} title={label(c)} detail={c.id} href={c.linked?link('Product','Requirements',c.requirementId):undefined}/>)}</>}
 {pane==='features'&&<><h3>Related features</h3>{features.length?features.map(f=><Row key={f.id} title={label(f)} href={qlink('Cases & evidence',null,{...filters,feature:f.id})}/>):<Empty/>}</>}
 {pane==='regression'&&<><h3>Regression & impact</h3><Lines rows={q.findings.filter(f=>f.regressionCaseId===id)}/>
 <Lines rows={q.retest.items.filter(r=>r.caseId===id)}/><Button href={qlink('Retest',id,filters)}>Retest</Button></>}
 {pane==='evidence'&&<>
 <h3>Steps & evidence</h3>
 <Details record={{status,steps:entry?.reproduction,environment:run?.environment,runtime:run?.runtimeName||run?.runtime,revision:run?.revision}}/>
 <h3>Results by target</h3>
 <Paged rows={results}>{(r,i)=><Row key={i} title={label(data.project.targets.find(t=>t.id===r.platformId))||r.platformId||'Target not specified'}
 detail={labels([r.environment,r.device,r.revision,r.required===false?'Optional':'',r.conflictingRunId?'Conflicting run '+r.conflictingRunId:r.runId||runId||'Run not recorded'])} note={resultLabel(r.result)} href={runId?undefined:qlink('Runtimes',id,resultScope(r,scope))}/>}</Paged>
 {result?.conflictingRunId&&<p role="status">This run belongs to a different case, target or revision. Its evidence is excluded.</p>}
 {result?.issues?.length>0&&<Lines rows={result.issues}/>}
 <Evidence ids={evidenceIds}/>
 <Button onClick={()=>focus('history')}>Run history</Button>
 </>}
 {pane==='history'&&<>
 <h3>Case history</h3>
 <Paged rows={history}>{(r,i)=><details key={i} open={r.id===runId||undefined}><summary>{labels([r.at,r.id,r.platformId,r.environment,r.device,resultLabel(r.result)])}</summary>
 <Details record={r}/><Evidence ids={r.evidenceIds}/></details>}</Paged>
 </>}
 <Button href={testLink('case',id)}>Cases and evidence ↗</Button>
 </div>
}

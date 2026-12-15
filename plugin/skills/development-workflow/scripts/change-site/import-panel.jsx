import React,{useState} from 'react'
import {RelationshipReview} from './relationship-review.jsx'
import './import-panel.css'

const groups=[
 ['critical','Critical','critical'],['warning','Warnings','warning'],
 ['info','Information','info'],['not applicable','Not applicable','notApplicable']
]
const tones=['positive','critical','warning','neutral']
const integer=v=>Number.isSafeInteger(v)&&v>=0
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const rows=v=>Array.isArray(v)?v:[]
const text=(v,n=240)=>typeof v==='string'?v.length>n?v.slice(0,n)+'…':v:''
const sample=list=>rows(list).slice(0,5).map(v=>text(v,120)).filter(Boolean).join(' · ')+(rows(list).length>5?' …':'')
const previewLimit=16

// Validate additions separately so reports predating assessments still work.
// Never spread imported properties onto DOM elements or present them as URLs.
function inspect(input){
 const checks=input.importChecks
 const a=checks?.assessment
 const {migration,completion,scan}=input.importPlan
 const {database,backend}=scan
 const inventory=scan.entityInventory
 const validList=v=>Array.isArray(v)&&v.length<=50000&&v.every(record)
 const validText=v=>typeof v==='string'&&v.length<=8192
 const aspect=r=>[r.key,r.label,r.detail,r.status].every(validText)&&tones.includes(r.tone)
 const diagnostic=r=>groups.some(([key])=>key===r.severity)&&[r.area,r.code,r.issue,r.impact,r.action].every(validText)&&
  Array.isArray(r.locations)&&r.locations.length<=20000&&r.locations.every(validText)
 if(checks!=null&&!record(checks))throw Error('Invalid import checks.')
 if(a!=null&&(!record(a)||!validList(a.aspects)||a.aspects.length>64||!a.aspects.every(aspect)||
   !validList(a.diagnostics)||!a.diagnostics.every(diagnostic)||!validText(a.purpose)||
   !groups.every(([,,key])=>integer(a.counts?.[key]))))throw Error('Invalid import assessment.')
 if(migration!=null&&(!record(migration)||!validList(migration.files)||!validList(migration.fields)||
    !validList(migration.documents)||migration.sourceRevision!==input.revision||migration.writes!==0)||
   completion!=null&&(!validList(completion.suggestions)||!validList(completion.conflicts))||
   inventory!=null&&(!validList(inventory.components)||!validList(inventory.entities)))throw Error('Invalid import preview.')
 if(database&&(!validList(database.entities)||!validList(database.statements))||backend&&!validList(backend.operations))throw Error('Invalid source observations.')
 return {checks,migration,completion,inventory,database,backend}
}

function Findings({assessment}){
 const {aspects,diagnostics,counts,purpose}=assessment
 const first=diagnostics.find(d=>d.severity==='critical')||diagnostics.find(d=>d.severity==='warning')
 return <>
  <p>{text(purpose,600)}</p>
  <div className="ip-aspects">
   {aspects.map(({key,label,status,tone,detail},i)=><div key={i} data-import-aspect={text(key,80)} data-tone={tone}>
    <span>{text(label)}</span>
    <strong>{text(status)}</strong>
    <small>{text(detail,500)}</small>
   </div>)}
  </div>
  {first&&<p className="ip-next"><strong>Next step</strong> {text(first.action,600)}</p>}
  <div className="ip-groups">
   {groups.map(([severity,label,key])=>{
    const issues=diagnostics.filter(row=>row.severity===severity)
    const total=counts[key]
    return <details key={key} data-import-severity={severity}>
     <summary>{label} · {total}</summary>
     {!issues.length&&<p>{total?'No details in this preview.':'No items recorded.'}</p>}
     {issues.slice(0,previewLimit).map((d,i)=><article key={i}>
      <small>{text(d.area)} · {text(d.code)}</small>
      <strong>{text(d.issue,600)}</strong>
      {!!d.locations.length&&<code>{sample(d.locations)}{integer(d.total)&&d.total>5?' · '+d.total+' locations':''}</code>}
      <p>{text(d.impact,600)}</p>
      <p><b>Next step</b> {text(d.action,600)}</p>
     </article>)}
     {Math.max(total,issues.length)>Math.min(issues.length,previewLimit)&&<p>See the full import report for additional items.</p>}
    </details>
   })}
  </div>
 </>
}

function PreviewList({label,items,render}){
 return <div className="ip-preview">
  <b>{label} · {items.length}</b>
  {!!items.length&&<ul>{items.slice(0,previewLimit).map((item,i)=><li key={i}>{render(item)}</li>)}</ul>}
  {items.length>previewLimit&&<small>Showing the first {previewLimit}. More in the local report.</small>}
 </div>
}

function Previews({migration,completion,inventory,database,backend}){
 const identity=x=>[text(x.id),text(x.name),x.recorded===true?'Recorded':'Candidate',text(x.source),
  text(x.basis),sample(x.screenIds||x.endpointIds),sample(x.suggestedIds)].filter(Boolean).join(' · ')
 const metadata=x=>[text(x.id),text(x.field),text(x.disposition),text(x.basis),text(x.confidence),
  text(x.value)||sample(x.value||x.alternatives)].filter(Boolean).join(' · ')
 return <>
  {migration&&<details data-import-preview="migration">
   <summary>Migration preview · {text(migration.status)}</summary>
   <p>{text(migration.from?.format)} · {text(migration.from?.storage)} · Schema {integer(migration.from?.schema)?migration.from.schema:'unset'} → {integer(migration.to?.schema)?migration.to.schema:'unset'}. No files written.</p>
   <PreviewList label="Proposed files" items={migration.files} render={x=>[text(x.action),text(x.path)].join(' · ')}/>
   <PreviewList label="Fields" items={migration.fields} render={x=>text(x.field)+' · '+(integer(x.existing)&&integer(x.proposed)?x.existing+' → '+x.proposed:text(x.action))}/>
   <PreviewList label="Document matches" items={migration.documents} render={x=>[text(x.path),text(x.role),text(x.basis),text(x.confidence)].filter(Boolean).join(' · ')}/>
   <p>{text(migration.safeguards?.recovery,500)}</p>
  </details>}
  {completion&&<details data-import-preview="completion">
   <summary>Metadata completion · {completion.suggestions.length} suggestions · {completion.conflicts.length} conflicts</summary>
   <PreviewList label="Conflicts" items={completion.conflicts} render={metadata}/>
   <PreviewList label="Suggestions" items={completion.suggestions} render={metadata}/>
  </details>}
  {database&&<details data-import-preview="database">
   <summary>Database candidates · {database.entities.length} models · {database.statements.length} statements</summary>
   <p>Static declarations only. Confirm physical tables and migrations before recording them.</p>
   <PreviewList label="Models" items={database.entities} render={x=>[text(x.name),text(x.source),text(x.basis)].filter(Boolean).join(' · ')}/>
   <PreviewList label="Data operations" items={database.statements} render={x=>[text(x.action),text(x.entity),text(x.source)].filter(Boolean).join(' · ')}/>
   {rows(database.limits).slice(0,5).map((v,i)=><p key={i}>{text(v)}</p>)}
  </details>}
  {backend&&<details data-import-preview="backend">
   <summary>Backend observations · {backend.operations.length} operations</summary>
   <p>Static relationships only. Execution order and outcomes need runtime evidence.</p>
   <PreviewList label="Paths" items={backend.operations} render={x=><>{text(x.id)} · {rows(x.steps).slice(0,10).map(s=>text(s?.label)).join(' · ')} {sample(x.limits)}</>}/>
   {rows(backend.limits).slice(0,5).map((v,i)=><p key={i}>{text(v)}</p>)}
  </details>}
  {inventory&&<details data-import-preview="inventory">
   <summary>Entity inventory · {inventory.components.length} components · {inventory.entities.length} entities</summary>
   <PreviewList label="Components" items={inventory.components} render={identity}/>
   <PreviewList label="Data entities" items={inventory.entities} render={identity}/>
   {rows(inventory.limits).slice(0,5).map((x,i)=><p key={i}>{text(x)}</p>)}
  </details>}
 </>
}

function SourceDetails({checks}){
 const levels=checks.levels
 const items=rows(checks.gaps).slice(0,33).concat(rows(checks.review).slice(0,33))
 return <>
  {record(levels)&&<ul>{Object.entries(levels).slice(0,16).map(([name,level])=>
   <li key={name}>{text(name.charAt(0).toUpperCase()+name.slice(1))} · {text(level?.status)}{name==='execution'&&integer(level?.runs)&&' · '+level.runs+' runs'}</li>)}</ul>}
  {items.slice(0,32).map((x,i)=><p key={i}>{text(x?.label)} ({rows(x?.ids).length}) · {sample(x?.ids)}</p>)}
  {rows(checks.notes).slice(0,32).map((note,i)=><p key={i}>{text(note,500)}</p>)}
  {(items.length>32||rows(checks.notes).length>32)&&<p>Additional details in the full import report.</p>}
 </>
}

export function ImportPanel({m}){
 const [report,setReport]=useState(null)
 const checks=report?.checks??m.content.importChecks
 const assessment=checks?.assessment
 const overall=text(checks?.status)||text(checks?.levels?.recorded?.status)||'Not assessed'
 const source=report?.checks?'Local report':'Recorded scope'
 const legacy=!m.schemaVersion||rows(checks.gaps).some(g=>g?.label==='Legacy structure')
 return <details className="hc-import" data-import-checks="">
  <summary>Import checks · {source} · {overall}</summary>
  <div className="ip-content">
   <p><strong>Import status · {overall}</strong> · {source}</p>
   {legacy&&<p><strong>Legacy structure</strong> · Existing project sources remain unchanged.</p>}
   {report?.checks?<p>{text(checks.scope,500)||'This local report describes the selected scope at scan time.'}</p>:<p>Recorded scope only. Check current links with <code>content accept</code>. Add <code>--code</code> to compare a checkout.</p>}
   {assessment?<><Findings assessment={assessment}/><details>
    <summary>Source details</summary><SourceDetails checks={checks}/>
   </details></>:<SourceDetails checks={checks}/>}
   {report&&<Previews {...report}/>}
  </div>
  <RelationshipReview m={m} onReport={input=>setReport(input?inspect(input):null)}/>
 </details>
}

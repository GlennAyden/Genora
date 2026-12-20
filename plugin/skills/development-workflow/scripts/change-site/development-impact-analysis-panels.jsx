import React from 'react'
import {useDevelopment} from './development-ui.jsx'
import {Button,Row,Empty} from './workspace-ui.jsx'
import {intentURL} from './development-route.mjs'
import {selectImpactAnalysis} from './development-data.mjs'

const join=items=>items.filter(Boolean).join(' · ')
const origin=refs=>refs.map(r=>r.kind+' / '+r.id).join(', ')
const ids=refs=>refs.map(r=>r.id).join(', ')
const missing=<Empty>This reference is no longer available.</Empty>

function Source({node}){
 const {demo}=useDevelopment()
 const dest=node.destination
 const href=intentURL(dest,demo)
 if(!href)return <p>No verified source link is available.</p>
 if(dest.area==='development')return <div><Button href={href}>Open task {node.id}</Button></div>
 return demo?<p data-demo-source={dest.page}>Simulation · {join([dest.page,dest.params?.tab,dest.params?.item])}</p>:
 <div><Button target="_blank" href={href} rel="noopener" aria-label={'Open '+dest.page+' in a new tab'}>Open {dest.page} ↗</Button></div>
}

function Edge({edge:e}){
 return <div className="gdi-record">
 <strong>{e.from.id} {e.directed?'→':'↔'} {e.to.id}</strong>
 <p>{join([e.label,e.kind!==e.label&&e.kind,e.target?.name,e.confidence])}</p>
 <small>{origin(e.origin)||'No recorded source'}</small>
 {!e.confirmed&&<small>Unconfirmed relationship</small>}
 </div>
}

export function Relationship({edgeId}){
 const {data,open}=useDevelopment()
 const page=data.impactAnalysis
 const edge=page.edges.find(e=>e.id===edgeId)
 if(!edge)return missing
 return <div className="gw-stack gdi-relationship">
 <Edge edge={edge}/>
 <p>A mapping records a relationship. Only a matching run can establish execution.</p>
 <div className="gw-bar">
 {page.nodes.filter(n=>n.id===edge.from.id||n.id===edge.to.id).map(n=>
  <Button key={n.id} onClick={()=>open(n.label,<Inspector reference={n.ref}/>)}>{n.id} · {n.label}</Button>)}
 </div></div>
}

function Proof({proof:p}){
 const t=p.target
 return <div className="gdi-record">
 <strong>{join([p.ref.id,p.validity])}</strong>
 <p>{join([p.runId,p.result,p.at])}</p>
 <small>{join([t?.name||t?.platformId,t?.device,t?.environment,t?.build,t?.revision])}</small>
 {p.reason&&<small>{p.reason}</small>}
 </div>
}

export function Inspector({reference}){
 const {data,open,url,demo}=useDevelopment()
 const page=data.impactAnalysis
 const n=page.nodes.find(row=>row.id===reference.id&&row.kind===reference.kind)
 if(!n)return missing
 const links=page.edges.filter(e=>e.from.id===n.id||e.to.id===n.id)
 const paths=page.paths.filter(p=>p.end.id===n.id)
 const hasPath=paths.some(p=>p.confirmed)
 const relation=n.direct?'Direct':hasPath?'Indirect':'Context only'
 const tasks=data.roadmap.tasks.filter(t=>n.taskIds.includes(t.id)&&t.destination)
 return <div className="gw-stack" data-inspect={n.id}>
 <div><h3>{join([n.id,n.kind,n.status])}</h3>
 <p>{join([n.summary,n.targets.map(t=>t.name).join(' + ')])}</p></div>
 <div><strong>{join([relation,n.confidence])}</strong>
 <small>{origin(n.origin)||'No recorded source'}</small></div>
 {n.confidence==='proposed'&&<p>This is a proposal. The recorded schema is unchanged.</p>}
 {!n.confirmed&&n.confidence!=='proposed'&&<p>There is no verified evidence for this object.</p>}
 {n.kind==='test'&&<div className="gw-stack">
 <h3>{join(['Test evidence',page.revision&&'Review revision '+page.revision])}</h3>
 {n.proofs.map((p,k)=><Proof proof={p} key={k}/>)}
 {!n.proofs.length&&<p>No attributed evidence is available.</p>}
 </div>}
 <Source node={n}/>
 {tasks.length>0&&<div className="gw-bar">{tasks.map(t=><Button key={t.id}
  href={intentURL(t.destination,demo)}>Task {t.id} · {t.title}</Button>)}</div>}
 {n.criterionIds.length>0&&<div><Button href={url('requirements',{change:page.work.id})}>
 Requirements · {n.criterionIds.join(', ')}</Button></div>}
 {paths.map((p,i)=><p key={i}>{p.confirmed?'Mapped path':'Unconfirmed path'} · {[p.start,...p.via,p.end].map(r=>r.id).join(p.direction==='incoming'?' ← ':' → ')}</p>)}
 {links.length>0&&<div><h3>Relationships</h3>
 {links.map(e=><Row key={e.id} title={e.from.id+(e.directed?' → ':' ↔ ')+e.to.id}
  detail={join([e.label,e.confidence,e.target?.name])} onClick={()=>open('Relationship',<Relationship edgeId={e.id}/>)}/>)}
 </div>}
 </div>
}

function Issues({issues}){
 return issues.map((issue,i)=><p key={i}>{join([issue.reason,ids(issue.refs)])}</p>)
}

export function Notes(){
 const {data}=useDevelopment()
 const page=data.impactAnalysis
 return <div className="gw-stack">
 <h3>{join([page.work?.id,page.title,page.revision])}</h3>
 {page.notes.map((note,i)=><p key={i}>{note}</p>)}
 <Issues issues={page.issues}/>
 {page.coverage.limits.map((note,i)=><p key={i}>{note}</p>)}
 {!page.notes.length&&!page.issues.length&&!page.coverage.limits.length&&<p>No additional notes were recorded.</p>}
 </div>
}

export function Guide(){
 const {open}=useDevelopment()
 return <div className="gw-stack">
 <p>Choose an object to see its ID, source and direct or indirect connections. Select an arrow to inspect its direction and origin.</p>
 <p>Solid lines show mapped sources or test coverage. Dashed lines show proposals or missing evidence. A documented call does not prove a runtime result.</p>
 <p>The list uses the same objects and filters as the map. On smaller screens, select an object to review its links.</p>
 <p>Use 1–8 for the numbered objects, S to simulate, R for risks and Escape to close a panel.</p>
 <div><Button onClick={()=>open('Decision & evidence',<Notes/>)}>Notes</Button></div>
 </div>
}

export function Scenario({revision}){
 const {data,close}=useDevelopment()
 const page=selectImpactAnalysis(data.impactAnalysis,{simulate:true,baseRevision:revision})
 const s=page.scenario
 if(!s)return <Empty>{page.selection.reason}</Empty>
 const records=new Map(page.nodes.map(n=>[n.id,n]))
 const describe=refs=>refs.map(r=>join([r.id,records.get(r.id)?.label])).join(', ')
 return <div className="gw-stack" data-impact-scenario={s.baseRevision}>
 <p>Local preview · Source revision {s.baseRevision}. No records will be changed.</p>
 <div className="gdi-record"><h3>Current scope</h3>
 <p>{describe(page.roots)}</p>
 <small>Related records · {describe(s.affected.filter(r=>!records.get(r.id)?.direct))||'None confirmed'}</small></div>
 <div className="gdi-record"><h3>Proposed change</h3>
 <p>{describe(s.proposed)||'No proposed objects were recorded.'}</p>
 {s.assumptions.map((value,i)=><small key={i}>{value}</small>)}</div>
 {!!s.gaps.length&&<div className="gdi-record"><h3>Evidence gaps</h3>
 {s.gaps.map((gap,i)=><p key={i}>{join([gap.reason,describe(gap.refs)])}</p>)}</div>}
 <div><Button kind="primary" onClick={close}>Exit preview</Button></div>
 </div>
}

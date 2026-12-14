import {EmptyState} from './studio-ui.jsx'
import React,{useMemo,useRef} from 'react'
import {Readiness,Tag,Panel} from './overview.jsx'
import {releaseSummary} from './overview-readiness.mjs'
import {deliveryIndex,deliveryURL,releaseRows,releaseWork,releaseDate,taskStatus,tasksFromRelease,taskContext} from './delivery-model.mjs'
import {recordURL,relationship} from './record-links.mjs'
import {targetLabel,Evidence} from './project-panels.jsx'
import {distributionIssues} from './runtime-proof.mjs'
import {statusLabel} from './ui-status.mjs'
import {featureRouteScope,scopedRows} from './route-scope.mjs'
import {RouteScope} from './route-scope.jsx'
import {Choice,useRecordFocus,useDeliveryPanel} from './delivery.jsx'
import {DeliveryPanel} from './task-views.jsx'
import {useResourceFilters} from './resource-filters.jsx'

const build={revision:'Revision',build:'Build',artifact:'Artifact',signing:'Signing'}
const rollout={distribution:'Distribution',installation:'Installation',update:'Update',rollback:'Rollback'}
const values=(rows,key)=>[...new Set(rows.map(x=>x[key]).filter(Boolean))]
const defaults={query:'',target:'',env:'',status:'',sort:''}
const label=r=>statusLabel(r.status)||'Unspecified'
function Fields({r,title,fields}){
 const rows=Object.entries(fields).filter(([key])=>r[key])
 if(!rows.length)return null
 return <><h3>{title}</h3><dl className="rl-fields">{rows.map(([key,name])=>
  <div key={key}><dt>{name}</dt><dd>{String(r[key])}</dd></div>)}</dl></>
}

function ReleaseProof({m,index,r}){
 const ids=[...new Set(r.evidenceIds||[])]
 return <><h3>Evidence</h3>
  {!ids.length&&<small>No evidence linked to this release.</small>}
  {ids.map(id=>{
   const e=index.evidence.get(id)
   if(!e)return <p key={id}>{id} · {m.content?.staleEvidence?.includes(id)?'Review required':'Evidence not found'}</p>
   const gaps=distributionIssues(m,r,e)
   return <div className="rl-proof" key={id}>
    <Evidence m={m} item={e}/>
    <small>{[e.kind,e.targetId,targetLabel(m,e),e.revision].filter(Boolean).join(' · ')}</small>
    {gaps.length?<small data-tone="review">Not proof of this distribution · Check {gaps.join(', ')}</small>:<small>Matches this release and environment.</small>}
   </div>
  })}
 </>
}
function ReleasePanel({r,ctx}){
 const {m,index,close,inScope,tasksLink,dist,href}=ctx
 const work=releaseWork(r,index)
 const row=dist.get(r.id)
 return <DeliveryPanel item={r} close={close}>
  <Tag value={label(r)}/><h2 id="tk-name">{r.name||r.id}</h2>
  <small>{[targetLabel(m,r)||'Target not mapped',releaseDate(r)].filter(Boolean).join(' · ')}</small>
  <p className="rl-verdict">{row==='verified'?'Distribution verified':row==='issue'?'Check recovery':'Distribution unverified'}</p>
  {work.blocked.length>0&&<p className="tk-risk">{work.blocked.length} blocked · {work.blocked.map(t=>t.id).join(', ')}</p>}
  <Fields r={r} title="Build & artifacts" fields={build}/>
  <Fields r={r} title="Distribution & rollback" fields={rollout}/>
  <div className="dl-related">
   {!!work.ids.length&&<h3>Related tasks</h3>}
   {work.ids.map(id=>{
    const task=index.tasks.get(id)
    return task?<a key={id} href={tasksLink(id)}>{id} · {task.name} · {taskStatus(task)}{!inScope.has(id)?' · Outside feature':''} →</a>:<span key={id}>{id} · Not mapped</span>
   })}
   <ReleaseProof m={m} index={index} r={r}/>
   <h3>Explore</h3>
   {r.docId&&<a href={recordURL('documents',r.docId,m)}>Source document · {r.docId} →</a>}
   {m.content?.registry?.entries?.some(x=>x.id===r.id)&&<a href={relationship(r.id)}>View relationships →</a>}
   {!work.ids.some(id=>index.tasks.has(id)&&tasksLink(id)===tasksLink())&&<a href={tasksLink()}>Roadmap and tasks →</a>}
   <a href={href({tab:'readiness'})}>Project readiness →</a>
  </div>
 </DeliveryPanel>
}

function ReleaseCard({r,ctx}){
 const {m,index,selected,href,inspect,dist}=ctx
 const work=releaseWork(r,index)
 const known=work.total-work.unknown
 const proof=dist.get(r.id)
 const attention=proof==='issue'?'Check recovery':proof==='verified'?'Distribution verified':r.evidenceIds?.length?'Distribution unverified':'No linked evidence'
 return <article data-release={r.id} aria-current={r.id===selected?'true':undefined} className="dl-release">
  <div className="dl-release-line">
   <div><small>{[r.id,r.revision,releaseDate(r)].filter(Boolean).join(' · ')}</small>
    <h3><a className="rl-open" aria-haspopup="dialog" aria-label={`${r.name||r.id} · Quick view · ${r.id}`} onClick={inspect}
     href={href({release:r.id,return_release:null,rel_y:null})}>{r.name||r.id}<span aria-hidden="true">→</span></a></h3>
   </div>
   <div><b>{targetLabel(m,r)||'Target not mapped'}</b><small>{attention}</small></div>
   <div>{work.total>0&&<span>{known?work.done+' / '+work.total+(work.total===1?' task done':' tasks done'):'Task status unknown'}</span>}
    {work.blocked.length>0&&<small data-tone="risk">{work.blocked.length} blocked</small>}
    {(work.unmapped+work.unknown)>0&&<small>{work.unmapped+work.unknown} unconfirmed</small>}
    {!work.ids.length&&<small>No linked tasks</small>}
    {!!work.cancelled&&<small>{work.cancelled} cancelled</small>}
   </div>
   <Tag value={label(r)}/>
  </div>
 </article>
}

export function Releases({m,checks}){
 const params=new URLSearchParams(location.search)
 const ready=params.get('tab')==='readiness'
 const root=useRef(),search=useRef()
 const {selected,inspect,close}=useDeliveryPanel(root,'release')
 const ref=useRecordFocus(!ready&&!selected&&location.hash==='#releases'?'releases':null)
 const filter=featureRouteScope(m)
 const index=useMemo(()=>deliveryIndex(m),[m])
 const [state,patch,reset,filtered]=useResourceFilters('rel',defaults)
 const all=scopedRows(m.releases,filter,'releases')
 const rows=releaseRows(all,state,m.targets)
 const changes=m.content?.changePages?.items||[]
 const old=filter?[]:m.history||[]
 const href=patch=>deliveryURL('Releases',patch,location.search)
 const inScope=new Set(scopedRows(m.tasks,filter,'tasks').map(t=>t.id))
 const returnScope=params.has('task_origin')?featureRouteScope(m,new URLSearchParams(taskContext(location.search))):filter
 const scoped=scopedRows(m.tasks,returnScope,'tasks')
 const tasksLink=id=>tasksFromRelease(location.search,id,index,scoped)
 const banner=<RouteScope filter={filter} view="Releases"/>
 if(filter?.missing)return banner
 const summary=ready?releaseSummary(m,checks):null
 const empty=summary?.state==='Not assessed'&&!summary.platforms.length&&summary.distributionState==='Not assessed'
 const current=rows.find(r=>r.id===selected)
 const hidden=all.some(r=>r.id===selected)
 const taskDestination=tasksLink()
 const showTasks=!summary?.gates.some(g=>g.href===taskDestination)
 const dist=new Map((m.content?.technical?.find(g=>g.point===33)?.items||[]).map(x=>[x.id,x.level]))
 const ctx={m,index,selected,close,inspect,href,dist,tasksLink,inScope}
 const clear=()=>{reset();search.current?.focus()}
 return <section ref={root} className="ov dl rl">
  <div className="dl-head"><div><small>DELIVERY</small><h1>Releases</h1></div>
   <div className="dl-actions">{showTasks&&<a href={taskDestination}>Roadmap and tasks</a>}{(!ready||empty)&&<a href="?view=Technical&point=33">Technical release checks →</a>}</div></div>
  <div className="dl-head rl-tabs">
   <nav className="dl-tabs" aria-label="Release views">
    <a href={href({tab:null})} aria-current={!ready?'page':undefined}>Release history</a>
    <a href={href({tab:'readiness'})} aria-current={ready?'page':undefined}>Release readiness</a>
   </nav>
   {!ready&&<span role="status">{rows.length} of {all.length} release records</span>}
  </div>
  {!ready&&<h2 className="gw-sr">Release history</h2>}
  {ready?<div className="dl-pair">
   <Readiness data={summary}/>
   <div className="dl-stack">
    <Panel title="Project checks">
     <p>History filters do not limit this assessment. A build or staging record alone does not confirm production deployment.</p>
     {current&&<a className="dl-line" href={href({tab:null})}>Return to {current.id} · {label(current)} →</a>}
     <a className="dl-line" href="?view=Health">Project health →</a>
     {!empty&&<a className="dl-line" href="?view=Validation">Validation and evidence →</a>}
     <a className="dl-line" href="?view=Simulation&point=30">Release rehearsal →</a>
    </Panel>
   </div>
  </div>:<>
   {banner}
   <div id="releases" ref={!selected&&location.hash==='#releases'?ref:null} tabIndex={-1} aria-label="Release history" role="region">
   {(!!all.length||filtered)&&<div className="dl-filters">
    <input ref={search} type="search" aria-label="Search releases" placeholder="Search releases, targets, builds or tasks…" value={state.query} onChange={e=>patch({query:e.target.value})}/>
    <Choice title="Target" value={state.target} list={values(all,'platformId')} label={id=>m.targets?.find(x=>x.id===id)?.name||id} onChange={target=>patch({target})}/>
    <Choice title="Environment" value={state.env} list={values(all,'environment')} onChange={env=>patch({env})}/>
    <Choice title="Status" value={state.status} list={values(all,'status')} label={statusLabel} onChange={status=>patch({status})}/>
    {(all.some(releaseDate)||state.sort)&&<select aria-label="Sort releases" value={state.sort} onChange={e=>patch({sort:e.target.value})}>
     <option value="">Project order</option><option value="newest">Newest first</option><option value="oldest">Oldest first</option>
    </select>}
    {filtered&&<button onClick={clear}>Reset</button>}
   </div>}
   {selected&&!current&&<p role="status" className="dl-warning">{hidden?'Selected release hidden by filters':'Release not found in this scope'} · {selected} {hidden&&<a href={href(Object.fromEntries(Object.keys(defaults).map(k=>['rel_'+k,null])))}>Show release</a>} <a href={href({release:null,rel_y:null})}>Dismiss</a></p>}
   {!rows.length&&<EmptyState title={all.length?'No matching releases.':filter?'No releases linked to this feature.':'No structured release records yet.'} onReset={all.length?clear:undefined}>
    {all.length?'Try another search or reset the filters.':filter?'Check the feature links in the release records.':'Record a release in Delivery and refresh Studio.'}
   </EmptyState>}
   {rows.map(r=><ReleaseCard key={r.id} r={r} ctx={ctx}/>)}
   </div>
   {!!old.length&&<details className="rl-notes" open={!filtered&&!all.length}><summary>Historical notes ({old.length})</summary><p>Original project notes, separate from release results. These entries do not confirm deployment.</p>{old.map((x,i)=><div className="dl-row" key={i}>{x}</div>)}</details>}
   {!!changes.length&&<a className="dl-line" href="?view=Changes">View {filter?'project ':''}change history ({changes.length}) →</a>}
   {current&&<ReleasePanel r={current} ctx={ctx}/>}
  </>}
  <a className="dl-line" href="?view=Delivery">← Delivery</a>
 </section>
}

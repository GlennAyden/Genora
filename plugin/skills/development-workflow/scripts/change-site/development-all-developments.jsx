import React,{useEffect,useMemo,useRef} from 'react'
import {Button} from './workspace-ui.jsx'
import {useDevelopment,usePageState} from './development-ui.jsx'
import {selectDevelopments} from './development-data.mjs'
import {Ordering,PathPicker,RecordGuide,WorkPreview,sortNames,targetNames} from './development-all-developments-panels.jsx'
import './development-all-developments.css'

export {WorkPreview}
const buckets={all:'All',draft:'Draft',active:'Active',planned:'Planned',blocked:'Blocked',completed:'Completed',cancelled:'Cancelled'}
const initial={bucket:'all',query:'',sort:'id',page:1,pageSize:25,kind:null,targetId:null}

function Header({example}){
 const {url,demo,data,openSettings}=useDevelopment()
 return <header className="gdr-head">
 <div><h1>All developments</h1>
 {example?<small className="gdr-example-note">Example only  /  Excluded from project totals</small>:<small>{data.project.title}　/　{demo?'Simulation':'Development'}<span className="gdr-wide">　·　Blocked work is included in Active.</span></small>}</div>
 <div className="gdr-actions">
 <Button href={url('new-development')} kind="primary gdr-new" data-return="new-development">
 <span className="gdr-full">New development</span><span className="gdr-phone">Requests</span></Button>
 <Button kind="gdr-wide" onClick={()=>openSettings('Developer Tools')} aria-haspopup="dialog">View states</Button>
 <Button kind="gdr-wide" href={url('overview')}>Overview</Button>
 <Button kind="primary gdr-full" href={url('roadmap')}>Roadmap <span aria-hidden="true">→</span></Button>
 </div>
 </header>
}

function RegisterTabs({counts,bucket,update}){
 return <div role="group" aria-label="Filter by status" className="gdr-tabs">
 {Object.entries(buckets).map(([key,label])=>
  <button key={key} data-bucket={key} aria-pressed={bucket===key} onClick={()=>update({bucket:key})}>
   {label} <span>{counts[key]??'—'}</span>
  </button>)}
 </div>
}

function ListTools({filters:{bucket,query,sort},visible,update,search,clear}){
 const {demo,open}=useDevelopment()
 useEffect(()=>{
  function focus(e){
   if(e.defaultPrevented||e.isComposing||e.shiftKey||e.altKey||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='k')return
   if(document.querySelector('#gw.menu,#gw dialog[open]')||!search.current)return
   e.preventDefault()
   search.current.focus()
   search.current.select()
  }
  document.addEventListener('keydown',focus)
  return ()=>document.removeEventListener('keydown',focus)
 },[search])
 return <div className="gdr-tools">
 <div className="gdr-search">
 <input type="search" aria-label={'Search within '+(buckets[bucket]||'All')} aria-keyshortcuts="Control+K Meta+K"
  ref={search} value={query} onChange={e=>update({query:e.target.value})}/>
 {!query?<span aria-hidden="true"><span className="gdr-full">Search by title, ID or type…</span>
 <span className="gdr-phone">Search…</span><span className="gdr-wide">Ctrl K</span></span>:
 <button aria-label="Clear search" onClick={clear}>×</button>}
 </div>
 <Button kind="gdr-order" aria-haspopup="dialog" aria-label={'Sort · '+sortNames[sort]}
  onClick={()=>open('Order by',<Ordering sort={sort} choose={value=>update({sort:value})}/>)}>
 <span className="gdr-wide">Sort　·　{sortNames[sort]}　↓</span>
 <span className="gdr-narrow">{sort==='id'?'A–Z':sortNames[sort]}</span></Button>
 {demo&&<Button kind="gdr-tablet" onClick={()=>update({query:'Billing'})}>Billing</Button>}
 <Button kind="gdr-reset" onClick={()=>update(initial)}>Reset</Button>
 <span className="gdr-count" role="status">{visible.matched??'—'} of {visible.total??'—'}
 <span className="gdr-wide"> records</span><span className="gdr-narrow">　·　Active includes blocked</span></span>
 </div>
}

function WorkRow({work:w,meta:m,example=false}){
 const {open}=useDevelopment()
 const p=w.progress
 const tone=w.bucket==='blocked'?'blocked':w.bucket==='completed'||(w.bucket==='active'&&!/review/i.test(w.status))?'good':
  w.bucket==='active'?'review':w.bucket==='planned'?'planned':'neutral'
 return <div role="listitem">
 <button className="gdr-row" data-tone={tone} data-work={w.id} data-return={'record-'+w.id}
  onClick={()=>open(w.title,example?<ClosedRecord work={w}/>:<WorkPreview id={w.id}/>)} aria-haspopup="dialog">
 <span className="gdr-title"><strong>{w.title}</strong><small>{w.id}{w.kind&&' · '+w.kind}
 {m.followUp&&<span className="gdr-detail"> · Follow-up</span>}</small></span>
 <span className="gdr-stage">{m.stageLabel||w.stage||'Stage not set'}<small className="gdr-detail">
 <span className="gdr-phone"> · </span>{targetNames(w,m)}</small></span>
 <span className="gdr-priority gdr-wide" data-high={/^(high|critical|tinggi|kritis)$/i.test(m.priority)}>{m.priority||'Not set'}</span>
 <span className="gdr-tasks">{p?.total?<>{p.done} / {p.total}
 {w.progressBasis==='scope'?' in scope':<span className="gdr-narrow"> tasks</span>}
 {p.percent==null?' · Partial':<span className="gdr-meter gdr-wide" aria-hidden="true"><span style={{width:p.percent+'%'}}/></span>}
 </>:'No mapped tasks'}</span>
 <span className="gdr-status">{w.conflict?'Check status':w.status||'Not set'}</span>
 <span className="gdr-next"><span className="gdr-detail">{m.nextLabel||'View record'}</span>
 <span className="gdr-tablet">View</span><span aria-hidden="true">→</span></span>
 </button></div>
}

function ClosedRecord({work}){
 const {close}=useDevelopment()
 return <div className="gw-stack">
 <h3>Final evidence</h3><p>{work.id}  ·  {work.status}</p>
 <p>Caption preferences were retained between Web lessons for the same learner.</p>
 <p>{work.progress.done} of {work.progress.total} tasks complete. The handoff was recorded in this example.</p>
 <p>No release target, approval or deployment is recorded.</p>
 <Button onClick={close}>Back to completed</Button></div>
}

function ClosedList({sample,exit}){
 const {work,meta}=sample
 return <>
 <div className="gdr-tools gdr-example-tools">
 <span>One example  ·  Excluded from project totals</span><small>Sorted by ID</small>
 <Button onClick={()=>exit('all')}>All work</Button><span>1 example</span></div>
 <div className="gdr-results gdr-list gdr-closed">
 <div className="gdr-labels gdr-wide" aria-hidden="true">
 <span>Development</span><span>Stage / Platform</span><span>Priority</span><span>Tasks</span><span>Status</span><span>Next step</span></div>
 <div role="list" aria-label="Illustrative record">
 <WorkRow work={work} example meta={{...meta,stageLabel:'Handoff',priority:meta.priority||'Medium',nextLabel:'Review final evidence'}}/></div>
 <div className="gdr-caption"><h3>Illustrative record</h3>
 <p>Open the row to inspect this example. Exit to return to the original filter.</p>
 <Button onClick={()=>exit('completed')}>Exit example</Button></div>
 </div></>
}
function EmptyList({state,filters:{query,bucket},examples,update,clear}){
 const {url,demo,open}=useDevelopment()
 const sample=demo&&examples.find(e=>e.work.bucket===bucket)
 if(state==='pending'||state==='unavailable')return <p className="gw-empty" role="status">
 {state==='pending'?'Loading developments…':'Development records are unavailable.'}</p>
 return <div className="gdr-empty">
 {query.trim()?<><h2>No results in {buckets[bucket]||'All'}</h2>
 <p>Try a different title, ID or type.</p><Button onClick={clear}>Clear search</Button></>:
 bucket!=='all'?<><h2>No {buckets[bucket]?.toLowerCase()||'matching'} developments</h2>
 {sample&&<Button aria-haspopup="dialog" onClick={()=>open(sample.work.title,<WorkPreview id={sample.work.id} example/>)}>View simulation example</Button>}
 <Button onClick={()=>update(initial)}>All work</Button></>:
 <><h2>{state==='partial'?'No available developments':'No developments yet'}</h2>
 <p>Describe your first change in your AI tool. Recorded developments will appear here.</p>
 <Button href={url('new-development')} kind="primary">New development</Button></>}
 </div>
}

function WorkList({register:r,update,clear}){
 const {items,meta,filters,visible,availability}=r
 const rows=useMemo(()=>new Map(items.map(w=>[w.id,w])),[items])
 const details=useMemo(()=>new Map(meta.map(m=>[m.changeId,m])),[meta])
 const start=useRef(null)
 function move(page){
  update({page})
  requestAnimationFrame(()=>{start.current?.focus({preventScroll:true});start.current?.scrollIntoView({block:'start'})})
 }
 return <div className="gdr-results" ref={start} tabIndex={-1} aria-busy={availability.items==='pending'}>
 {r.issues.length>0&&<details className="gdr-issues"><summary>Some records need attention · {r.issues.length}</summary>
 {r.issues.map((issue,i)=><p key={i}>{issue.refs.map(ref=>ref.id+' · ')}{issue.reason}</p>)}</details>}
 {visible.clamped&&<p role="status">The list changed. Showing the last available page.</p>}
 {visible.ids.length?<div className="gdr-list">
 <div className="gdr-labels gdr-wide" aria-hidden="true">
 <span>Development</span><span>Stage / Platform</span><span>Priority</span><span>Tasks</span><span>Status</span><span>Next step</span></div>
 <div role="list" aria-label="Development records">
 {visible.ids.map(id=><WorkRow key={id} work={rows.get(id)} meta={details.get(id)}/>)}</div>
 </div>:<EmptyList state={availability.items} examples={r.examples} {...{filters,update,clear}}/>}
 {visible.pageCount>1&&<div className="gw-pager">
 <Button disabled={filters.page===1} onClick={()=>move(filters.page-1)}>Previous</Button>
 <span>{filters.page} / {visible.pageCount}</span>
 <Button disabled={filters.page===visible.pageCount} onClick={()=>move(filters.page+1)}>Next</Button></div>}
 </div>
}

export default function AllDevelopments(){
 const {data:{snapshot,completionHandoff},pageData,open,demo,exitCompleted,route}=useDevelopment()
 const search=useRef(null)
 const [filters,set]=usePageState('register-'+snapshot.mode+'-'+snapshot.projectId,()=>({...pageData.filters,pageSize:initial.pageSize}))
 const register=useMemo(()=>selectDevelopments(pageData,filters),[pageData,filters])
 function update(fields){set({...register.filters,page:1,...fields})}
 const sample=demo&&route.status==='completed'&&completionHandoff?.completedCount===1&&
  completionHandoff.stage==='confirmed'&&completionHandoff.completedExample
 function exit(bucket){
  update({bucket,query:''})
  exitCompleted()
  requestAnimationFrame(()=>document.querySelector('.gd-register [aria-pressed="true"]')?.focus({preventScroll:true}))
 }
 function clear(){update({query:''});search.current?.focus()}
 return <div className="gd-register">
 <Header example={sample}/>
 <RegisterTabs counts={sample?{...register.counts,completed:completionHandoff.completedCount+'*'}:register.counts}
  bucket={sample?'completed':register.filters.bucket} update={sample?({bucket})=>exit(bucket):update}/>
 {sample?<ClosedList sample={sample} exit={exit}/>:<><ListTools filters={register.filters} visible={register.visible} {...{update,search,clear}}/>
 <WorkList {...{register,update,clear}}/></>}
 <div className="gdr-footer">
 <button onClick={()=>open('How records work',<RecordGuide/>)} aria-haspopup="dialog">How records work ↗</button>
 {!sample&&<button onClick={()=>open('Browse development paths',<PathPicker/>)} data-return="browse-paths" aria-haspopup="dialog">Browse development paths →</button>}
 {demo&&<span>Simulation　/　No live changes</span>}
 </div>
 </div>
}

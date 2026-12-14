import React,{createContext,useContext,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {Time} from './studio-time.jsx'
import {diagnostic,statusLabel} from './ui-labels.mjs'
import {directory} from './directory.mjs'
import {recordURL,relationship} from './record-links.mjs'
import {targetLabel} from './project-panels.jsx'
import {runtimeLabel} from './testing-view.mjs'
import {resultLabel} from './validation-model.mjs'
import {defaults,memoryIndex,memoryPoint,memoryRows,memoryURL,readMemory,statuses} from './memory-model.mjs'
import './memory.css'

const Context=createContext(null)
const topics=directory.find(g=>g.items[0].view==='Memori').items
const labels=['History','Decisions','Alternatives','Constraints','Lessons','Conflicts']
const show=x=>Array.isArray(x)?x.map(show).join(' · '):typeof x==='object'?JSON.stringify(x):String(x)
const fieldsPresent=fields=>Object.entries(fields).filter(([,v])=>v!=null&&v!==''&&(!Array.isArray(v)||v.length))
function Details({fields}){
 const rows=fieldsPresent(fields)
 return rows.length?<dl>{rows.map(([key,v])=><React.Fragment key={key}><dt>{key}</dt><dd>{show(v)}</dd></React.Fragment>)}</dl>:null
}
function RefLink({id,type,children}){
 const {index,href,open}=useContext(Context)
 if(!id)return null
 const {m,registry,details}=index
 const item=details.get(id)?.item||registry.get(id)
 const label=children||[item?.name!==id&&item?.name,id].filter(Boolean).join(' · ')
 if(details.has(id))return <a href={href(id)} onClick={e=>open(e,id)}>{label}</a>
 const kind=type||item?.type
 const available=kind==='findings'?m.content?.findings:kind==='features'?m.content?.features||m.features:m[kind]
 const missing=['runs','cases','findings','features','events'].includes(kind)&&!available?.some(x=>x.id===id)
 let url=missing?relationship(id):recordURL(kind,id,m)
 if(kind==='events'&&url.startsWith('?view=Changes'))url+='#event-'+encodeURIComponent(id)
 return <a href={url}>{label}</a>
}
function Scope({ids,label='Scope'}){
 return <div className="mm-row mm-scope"><span>{label}</span>{ids?.length?[...new Set(ids)].map(id=><RefLink key={id} id={id}/>):'Not specified'}</div>
}
function Tools({id,impact=false}){
 const {index:{m,registry}}=useContext(Context)
 const source=registry.get(id)?.source
 const doc=source&&m.docs?.find(d=>d.path===source||d.file===source)
 return <div className="mm-row mm-actions">
  <a href={relationship(id)}>View relationships</a>
  {impact&&registry.has(id)&&<a href={'?view=Simulation&id='+encodeURIComponent(id)}>Simulate impact</a>}
  {doc?.url&&<a href={doc.url} title={source}>View source</a>}
 </div>
}
function Lineage({d}){
 const {index}=useContext(Context)
 const next=index.replacement(d.id)
 return <>{d.supersedes&&<div className="mm-row">{d.status==='Proposed'?'Proposed replacement for':'Supersedes'} <RefLink id={d.supersedes}/></div>}
 {next&&<div className="mm-row">Superseded by <RefLink id={next}/></div>}</>
}
function Status({d}){
 const {index}=useContext(Context)
 return <div className="mm-row mm-meta"><span>{d.id}</span>{d.status&&<span data-status={d.status}>{d.status}</span>}
  {index.related.has(d.id)&&<span className="mm-warn">Potential conflict</span>}<Time at={d.at}/></div>
}
function Alternative({row:{parent,option},compact}){
 return <div className="mm-option">
  <h3>{option.name||show(option)}</h3>
  <Details fields={{'Why rejected':option.reason||'Reason not recorded',Context:option.context}}/>
  {!compact&&<div className="mm-row">Parent decision <RefLink id={parent.id}/>{parent.status&&<span data-status={parent.status}>{parent.status}</span>}</div>}
 </div>
}
function Decision({d,detail=false}){
 const {index,params}=useContext(Context)
 const {timeline,related}=index
 const events=detail?timeline.filter(e=>e.id===d.id):[]
 return <>
  <Status d={d}/>
  {!detail&&<h3>{d.name}</h3>}
  {detail?<><h3>Rationale</h3><Details fields={{Reason:d.rationale||d.reason||'Not recorded',Context:d.context,Considerations:d.considerations,Consequences:d.consequences,Impact:d.impact,[d.key||'Value']:d.value}}/></>:<p>{d.rationale||d.reason||'No rationale recorded.'}</p>}
  <Scope ids={d.affectedIds}/>
  <Lineage d={d}/>
  {detail&&!!d.alternatives?.length&&<><h3>Rejected alternatives</h3>{d.alternatives.map((option,i)=><Alternative compact key={i} row={{parent:d,option}}/>)}</>}
  <div className="mm-row">
   {!detail&&<RefLink id={d.id}>Quick view</RefLink>}
   {related.has(d.id)&&<a href={memoryURL('24',{search:d.id},params)}>Compare decisions</a>}
  </div>
  {detail&&!!events.length&&<><h3>History</h3>{events.map((e,i)=><div key={i} className="mm-row"><Time at={e.at}/><strong>{e.status}</strong>{(i||e.reason!==d.rationale)?e.reason:null}</div>)}</>}
  <Tools id={d.id} impact/>
 </>
}
function Rule({item:x,detail}){
 return <>
  {!detail&&<h3><RefLink id={x.id}/></h3>}
  <Details fields={{Rule:x.key,Value:x.value,Reason:x.reason}}/>
  <Scope ids={x.affectedIds}/>
  <Tools id={x.id}/>
 </>
}
function Lesson({row:{item:x,finding:f,testId,test,results},detail}){
 const {index:{m}}=useContext(Context)
 const missing=f?.regression?.missing||[]
 return <>
  {!detail&&<h3><RefLink id={x.id}/></h3>}
  {missing.length>0?<p className="mm-warn">Missing regression evidence · {missing.map(diagnostic).join(' · ')}</p>:
   (!test||!results.length)&&<p>Regression evidence unavailable for this scope.</p>}
  <Details fields={{'Root cause':x.rootCause,Fix:f?.fix,Lesson:x.lesson,'Test file':f?.regression?.file||test?.testFile}}/>
  <div className="mm-row"><RefLink id={x.findingId} type="findings"/><RefLink id={testId} type="cases"/></div>
  {!!results.length&&<h4>Latest results by target</h4>}
  {results.map((r,i)=><div key={i} className="mm-result">
   <div><strong>{targetLabel(m,r)||'Target not recorded'}</strong><div>{r.run&&runtimeLabel(r.run)} <Time at={r.run?.at}/></div></div>
   <span data-status={r.result}>{resultLabel(r.result)}</span>
   <div className="mm-row"><RefLink id={r.runId} type="runs"/>{r.run?.evidenceIds?.map(id=><RefLink key={id} id={id} type="evidence">{id}</RefLink>)}</div>
  </div>)}
  <Tools id={x.id}/>
 </>
}
function Conflict({pair}){
 const {index:{details}}=useContext(Context)
 const ids=[...new Set([pair.to,pair.from])]
 const shared=ids.length===2?(details.get(ids[0])?.item.affectedIds||[]).filter(id=>details.get(ids[1])?.item.affectedIds?.includes(id)):[]
 return <>
  <h3 className="mm-warn">Potential conflict · Review required</h3>
  {(pair.kind!=='values'||ids.some(id=>!details.has(id)))&&<p>{pair.reason}</p>}
  <div className="mm-compare">{ids.map(id=>{
   const record=details.get(id),d=record?.item
   if(!d)return <div key={id}>Record unavailable · <RefLink id={id}/></div>
   return <div key={id}>
    <div className="mm-row mm-meta">{id}<span data-status={d.status}>{d.status||'Constraint'}</span></div>
    <h3>{d.name}</h3>
    <Details fields={{[d.key||'Value']:d.value,Reason:d.rationale||d.reason||'Not recorded'}}/>
    {(!shared.length||d.affectedIds?.length!==shared.length)&&<Scope ids={d.affectedIds}/>}
    <RefLink id={id}>{record.type==='constraints'?'View constraint':'View decision'}</RefLink>
    <Tools id={id} impact/>
   </div>
  })}</div>
  {!!shared.length&&<Scope label="Shared scope" ids={shared}/>}
 </>
}
function Event({item:e}){
 const {index}=useContext(Context)
 const d=index.decisions.get(e.id)
 return <div className="mm-event">
  <div><Time at={e.at}/><div>{d?'Decision':'Project event'}</div></div>
  <div><RefLink id={e.id} type="events">{[e.name,e.id].filter(Boolean).join(' · ')}</RefLink>
   {e.reason&&<p>{e.reason}</p>}
   {d&&e.at===d.at&&<Lineage d={d}/>}
   {!d&&<Tools id={e.id}/>}
  </div>
  {e.status&&<span data-status={e.status}>{statusLabel(e.status)}</span>}
 </div>
}
function QuickView({id,close}){
 const {index}=useContext(Context)
 const dialog=useRef(null),record=index.details.get(id)
 useLayoutEffect(()=>{
  const el=dialog.current
  el.showModal()
  return ()=>el.close()
 },[])
 return <dialog ref={dialog} aria-labelledby="mm-title" onCancel={e=>{e.preventDefault();close()}}>
  <header><h2 id="mm-title">{record?.item.name||'Record unavailable'}{record?.type!=='decisions'&&' · '+id}</h2>
   <button onClick={close} aria-label="Close quick view">Close</button></header>
  <div className="mm-body">
   {record?.type==='decisions'&&<Decision d={record.item} detail/>}
   {record?.type==='constraints'&&<Rule item={record.item} detail/>}
   {record?.type==='lessons'&&<Lesson row={record.lesson} detail/>}
   {!record&&<Tools id={id}/>}
  </div>
 </dialog>
}
function Group({id,rows,point}){
 if(!rows?.length)return null
 const titles={19:'Project history',20:'Decisions',22:'Constraints and preferences',23:'Lessons learned',24:'Potential conflicts',screens:'Screen decisions',notes:'Project notes'}
 return <section data-focus={id}>
  <h2 className={point?"gw-sr":undefined}>{titles[id]} · {rows.length}</h2>
  {id==='19'?<article className="mm-timeline">{rows.map((item,i)=><Event key={i} item={item}/>)}</article>:
   id==='notes'?<article><ul>{rows.map((x,i)=><li key={i}>{show(x)}</li>)}</ul></article>:
   rows.map((x,i)=><article key={x.id||i} data-decision={id==='20'?x.id:undefined}>
    {id==='20'&&<Decision d={x}/>}
    {id==='21'&&<Alternative row={x}/>}
    {id==='22'&&<Rule item={x}/>}
    {id==='23'&&<Lesson row={x}/>}
    {id==='24'&&<Conflict pair={x}/>}
    {id==='screens'&&<><a href={'?view=Wireflow&screen='+encodeURIComponent(x.id)}>{x.name}</a><p>{x.decision}</p></>}
   </article>)}
 </section>
}
export function Memory({m}){
 const params=new URLSearchParams(location.search)
 const point=memoryPoint(params.get('point'))
 const topic=topics.find(t=>t.point===point)
 const input=useRef(null),trigger=useRef(null)
 const index=useMemo(()=>memoryIndex(m),[m])
 const [state,set]=useState(()=>readMemory(params,history.state?.memoryFilters))
 const {search,status,until,id,events}=state
 const href=id=>memoryURL(point,{...state,id},params)
 const navigate=target=>memoryURL(target,{search,status:['20','21'].includes(target)?status:''},params)
 const rows=memoryRows(index,point,state)
 const count=Object.values(rows).reduce((a,b)=>a+b.length,0)
 const filtered=!!(search||status||until)
 const totals=[index.timeline.filter(e=>index.decisions.has(e.id)).length,index.sorted.length,index.alternatives.length,m.constraints?.length||0,index.learning.length,index.conflicts.length]
 function update(patch){
  const next={...state,...patch}
  history.replaceState({...history.state,memoryFilters:null,studioOrigin:null},'',memoryURL(point,next,params))
  set(next)
 }
 function open(e,key){
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  if(!id)trigger.current=e.currentTarget
  history[id?'replaceState':'pushState']({...history.state,studioOrigin:null,mmBack:id?history.state?.mmBack:true},'',href(key))
  set({...state,id:key})
 }
 function close(){
  if(history.state?.mmBack)history.back()
  else{update({id:''});requestAnimationFrame(()=>input.current?.focus())}
 }
 useLayoutEffect(()=>{
  function restore(){
   const p=new URLSearchParams(location.search)
   if(!['Memory','Memori'].includes(p.get('view')))return
   const next=readMemory(p,history.state?.memoryFilters)
   set(next)
   if(!next.id)requestAnimationFrame(()=>{(trigger.current||input.current)?.focus({preventScroll:true})})
  }
  window.addEventListener('popstate',restore)
  return ()=>window.removeEventListener('popstate',restore)
 },[])
 return <Context.Provider value={{index,params,href,open}}>
  <section className="home memory">
   <small>DECISIONS &amp; KNOWLEDGE</small>
   <h1>{topic?.name||'Project memory'}</h1>
   <p>{topic?.detail||'Explore past decisions, project constraints, and lessons from earlier fixes.'}</p>
   <nav aria-label="Project memory">
    <a href={navigate('')} aria-current={!point?'page':undefined}>All</a>
    {topics.map((t,i)=><a key={t.point} title={t.name} aria-current={point===t.point?'page':undefined} href={navigate(t.point)}>{labels[i]} <span>{totals[i]}</span></a>)}
   </nav>
   <div className="mm-tools">
    <input ref={input} type="search" aria-label="Search project memory" value={search} placeholder="Search by ID, name or reason" onChange={e=>update({search:e.target.value})}/>
    {['','20','21'].includes(point)&&<select aria-label={point==='21'?'Parent decision status':'Decision status'} value={status} onChange={e=>update({status:e.target.value})}>
     <option value="">{point==='21'?'All parent statuses':'All decision statuses'}</option>
     {statuses.map(s=><option key={s} value={s}>{point==='21'?'Parent · ':''}{s}</option>)}
    </select>}
    {point==='19'&&<select aria-label="Event scope" value={events} onChange={e=>update({events:e.target.value})}><option value="">Decision events</option><option value="all">All events</option></select>}
    {(!point||point==='19')&&<label>Events through (UTC) <input type="date" value={until} onChange={e=>update({until:e.target.value})}/></label>}
    {(filtered||events)&&<button onClick={()=>{update(defaults);input.current.focus()}}>Reset filters</button>}
   </div>
   <div className="mm-row mm-summary">
    <span role="status">{count} {count===1?'result':'results'}</span>
    {point==='21'&&<a href={navigate('20')}>All decisions →</a>}
    {!point&&(status||until)&&<span>Status filters decisions only. The date filters events only.</span>}
   </div>
   {!count&&<p className="mm-empty">{filtered?'No matches. Try a different search or reset the filters.':point==='19'&&!events?'No decision events recorded. Choose All events to include project changes.':topic?'No records for '+topic.name.toLowerCase()+'.':'No project memory recorded.'}</p>}
   {['24','20','21','22','23','19','screens','notes'].map(k=><Group key={k} id={k} rows={rows[k]} point={point}/>)}
   {id&&<QuickView key={id} id={id} close={close}/>}
  </section>
 </Context.Provider>
}

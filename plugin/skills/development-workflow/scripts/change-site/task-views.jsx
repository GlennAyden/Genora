import {useResultWindow,windowGroups} from './result-window.jsx'
import React,{useLayoutEffect,useRef,useState} from 'react'
import {Tag} from './overview.jsx'
import {Progress} from './delivery-home.jsx'
import {recordURL} from './record-links.mjs'
import {TaskSteps} from './task-steps.jsx'
import {PhaseReviews} from './phase-ui.jsx'
import {taskStatus,stepSummary,prerequisites,blockReason,phaseRows,sortFields} from './delivery-model.mjs'

export function TaskFeatures({t,ctx}){
 const {index}=ctx
 const ids=[...index.owners.get(t.id)||[]]
 return !!ids.length&&<div className="task-links">
  {ids.map(id=>index.features.has(id)?
   <a key={id} href={recordURL('features',id)}>{id} · {index.features.get(id).name||'Feature'} →</a>:
   <span key={id}>{id} · Not mapped</span>)}
 </div>
}
export function Blocker({t}){
 return taskStatus(t)==='Blocked'&&<p className="tk-risk">{blockReason(t)||'Blocker reason not recorded.'}</p>
}
function Steps({t}){
 const text=stepSummary(t)
 return text?<details className="tk-steps"><summary aria-label={text+' · '+t.id}>{text}</summary><TaskSteps task={t}/></details>:null
}
function Title({t,ctx}){
 const active=ctx.selected===t.id
 return <>
  <a className="tk-title" aria-haspopup="dialog" aria-expanded={active} href={ctx.href(t.id)} onClick={ctx.inspect}
   aria-label={(t.name||t.id)+' · Quick view · '+t.id} title="Open quick view">
   <span>{t.name||t.id}</span><span aria-hidden="true">→</span>
  </a>
  {ctx.results.matches.has(t.id)&&<small>Matched · {ctx.results.matches.get(t.id)}</small>}
 </>
}
function taskProps(t,ctx){
 return {'data-task':t.id,'aria-current':ctx.selected===t.id?'true':undefined}
}
function TaskCard({t,ctx,road}){
 const status=taskStatus(t),deps=prerequisites(t)
 const count=ctx.index.consumers.get(t.id)?.size
 return <article {...taskProps(t,ctx)} className="dl-task">
  <div>
   <div className="tk-id"><small>{t.id}</small>{road&&<Tag value={status}/>}</div>
   <h3><Title t={t} ctx={ctx}/></h3>
   {!road&&t.milestone!=null&&<small>{t.milestone}</small>}
   <Blocker t={t}/>
  </div>
  <TaskFeatures t={t} ctx={ctx}/>
  <div className="tk-relations">
   {!!deps.length&&<div className="task-links tk-deps"><small>Prerequisites</small>{deps.map(ctx.shortLink)}</div>}
   {!!count&&<small className="tk-effect">Direct dependents · {count}</small>}
  </div>
  <Steps t={t}/>
 </article>
}
function useTaskWindow(key,rows,ctx,size){
 const back=new URLSearchParams(location.search).get('return_task')
 return useResultWindow('tasks:'+key,rows.map(t=>t.id),[ctx.selected,back],'.tk-title',size)
}
function TaskColumn({name,list,ctx}){
 const page=useTaskWindow('board:'+name,list,ctx,16)
 return <div ref={page.ref} className="task-column" data-state={name}>
  <h2><span>{name}</span><span>{list.length}</span></h2>
  {list.slice(0,page.limit).map(t=><TaskCard key={t.id} t={t} ctx={ctx}/>)}
  {page.more}
 </div>
}
export function Board({ctx}){
 return <div className="dl-board">
  {[...ctx.results.groups].map(([name,list])=><TaskColumn key={name} {...{name,list,ctx}}/>)}
 </div>
}
export function Timeline({tasks,ctx}){
 const phases=phaseRows(tasks,ctx.results.rows)
 const [folded,fold]=useState(()=>new Set())
 const page=useTaskWindow('roadmap',phases.flatMap(d=>d.shown),ctx)
 return <><ol ref={page.ref} className="dl-road">
  {windowGroups(phases,page.limit,d=>d.shown).map(([d,shown])=>{
   const title=d.name||'No milestone',open=!folded.has(d.name)
   const target='phase-'+d.number
   return <li key={d.name} data-active={d.active||undefined}>
    <h2><button type="button" aria-controls={target} aria-expanded={open} onClick={()=>{
     const next=new Set(folded)
     if(open)next.add(d.name)
     else next.delete(d.name)
     fold(next)
    }}>
     <span className="tk-stage"><small>Milestone {d.number}</small>{title}</span>
     <span className="tk-meta">{d.active&&<Tag value="In progress"/>}{!!d.blocked&&<span className="tk-risk">{d.blocked} blocked</span>}
     <small>{shown.length} of {d.items.length} shown</small></span>
     <span aria-hidden="true" className="tk-chevron">{open?'−':'+'}</span>
    </button></h2>
    <Progress data={d} label={'Completed · '+title}/>
    <div id={target} hidden={!open}>
     <PhaseReviews m={ctx.m} rows={d.shown} filter={ctx.filter}/>
     <div className="tk-phase-grid">
     {shown.map(t=><TaskCard key={t.id} t={t} ctx={ctx} road/>)}
    </div></div>
   </li>
  })}
 </ol>{page.more}</>
}
export function TaskList({ctx,sort,change}){
 const direction=k=>sort===k?'ascending':sort==='-'+k?'descending':undefined
 const page=useTaskWindow('list',ctx.results.rows,ctx)
 return <><table ref={page.ref} className="dl-list" aria-label="Tasks">
  <thead><tr>{Object.entries(sortFields).map(([k,label])=><th scope="col" key={k} aria-sort={direction(k)}>
   <button onClick={()=>change(sort===k?'-'+k:sort==='-'+k?'':k)}>{label}<span aria-hidden="true">{direction(k)?sort===k?' ↑':' ↓':' ↕'}</span></button>
  </th>)}</tr></thead>
  <tbody>{ctx.results.rows.slice(0,page.limit).map(t=>{
   const deps=prerequisites(t)
   return <tr key={t.id} {...taskProps(t,ctx)}>
    <th scope="row"><small>{t.id}</small><Title t={t} ctx={ctx}/><TaskFeatures t={t} ctx={ctx}/></th>
    <td><Tag value={taskStatus(t)}/><Blocker t={t}/></td>
    <td data-label="Milestone">{t.milestone||'—'}</td>
    <td>{t.steps?.length?<Steps t={t}/>:<span aria-label="No steps">—</span>}</td>
    <td data-label="Dependencies">{deps.length?<div className="task-links">{deps.map(ctx.shortLink)}</div>:'—'}</td>
   </tr>
  })}</tbody>
 </table>{page.more}</>
}
export function DeliveryPanel({item:t,close,children}){
 const panel=useRef()
 useLayoutEffect(()=>{
  const el=panel.current
  // Keep the existing content width on desktops with classic scrollbars.
  const html=document.documentElement
  const gutter=innerWidth-html.clientWidth
  if(gutter>0)html.classList.add('tk-gutter')
  el.showModal()
  return ()=>{el.close();html.classList.remove('tk-gutter')}
 },[])
 return <dialog className="tk-panel" data-inspect={t.id} ref={panel} aria-labelledby="tk-name" onCancel={e=>{e.preventDefault();close()}}
  onClick={e=>{if(e.target===panel.current&&e.clientX<panel.current.getBoundingClientRect().left)close()}}>
  <div className="tk-top"><strong>Quick view · {t.id}</strong><button onClick={close} aria-label="Close quick view">Close</button></div>
  <div className="tk-body">
   {children}
  </div>
 </dialog>
}
export function TaskPanel({t,ctx,close,children}){
 const deps=prerequisites(t)
 return <DeliveryPanel item={t} close={close}>
   <Tag value={taskStatus(t)}/><h2 id="tk-name">{t.name||t.id}</h2>
   {t.milestone&&<small>Milestone · {t.milestone}</small>}
   {typeof t.description==='string'&&<p>{t.description}</p>}
   <Blocker t={t}/>
   <PhaseReviews m={ctx.m} task={t} filter={ctx.filter}/>
   {!!t.steps?.length&&<><h3>{stepSummary(t)}</h3><TaskSteps task={t}/></>}
   {!!deps.length&&<><h3>Prerequisites</h3><div className="task-links">{deps.map(ctx.link)}</div></>}
   {!!ctx.index.owners.get(t.id)?.size&&<><h3>Features</h3><TaskFeatures t={t} ctx={ctx}/></>}
   {children}
 </DeliveryPanel>
}

import {FilterReset,EmptyState} from './studio-ui.jsx'
import React,{useState,useMemo,useLayoutEffect,useRef} from 'react'
import {useResourceFilters} from './resource-filters.jsx'
import {featureRouteScope,scopedRows} from './route-scope.mjs'
import {RouteScope} from './route-scope.jsx'
import {recordURL,relationship,testLink} from './record-links.mjs'
import {Board,TaskList,Timeline,TaskPanel} from './task-views.jsx'
import {roadmap,deliveryURL,deliveryIndex,taskLink,taskStatus,impact,releaseFromTasks,sortFields} from './delivery-model.mjs'
import {Evidence} from './project-panels.jsx'
import {TaskLinks} from './task-trace.jsx'
import {taskTrace} from './task-trace.mjs'

export function useRecordFocus(selected){
 const ref=useRef(null)
 useLayoutEffect(()=>{
  if(history.state?.studioOrigin||!ref.current)return
  ref.current.focus({preventScroll:true})
  ref.current.scrollIntoView({block:ref.current.offsetHeight>innerHeight-160?'start':'center'})
 },[selected])
 return ref
}
export function Proof({m,index,item}){
 return item.evidenceIds?.map(id=>index.evidence.has(id)?<Evidence key={id} m={m} item={index.evidence.get(id)}/>:
  <p key={id}>{id} · {m.content?.staleEvidence?.includes(id)?'Review required':'Evidence not found'}</p>)
}
export function Choice({title,value,list,onChange,label=x=>x}){
 return list.length>1||value?<select aria-label={title} value={value} onChange={e=>onChange(e.target.value)}>
  <option value="">All {title==='Status'?'statuses':title.toLowerCase()+'s'}</option>
  {value&&!list.includes(value)&&<option value={value}>Unavailable · {value}</option>}
  {list.map(x=><option key={x} value={x}>{label(x)}</option>)}
 </select>:null
}
function Related({t,ctx}){
 const {m,index,link}=ctx
 const via=new Map()
 const {affected,cycle}=impact(index,t.id,via)
 const scopes=[...index.owners.get(t.id)||[]].map(id=>m.content?.passports?.[id]?.scope).filter(Boolean)
 const fromFeatures=key=>[...new Set(scopes.flatMap(s=>s[key]||[]))]
 const direct=taskTrace(m).byTask.get(t.id)||[]
 const linkedCases=new Set(direct.filter(row=>row.type==='cases').map(row=>row.id))
 const code=fromFeatures('code'),cases=fromFeatures('cases').filter(id=>!linkedCases.has(id))
 return <div className="dl-related">
  <div><h3>Dependency impact</h3>
  {cycle&&<p role="status">Circular dependency. Review the prerequisites.</p>}
  {!affected.length&&<small>No dependent tasks mapped.</small>}
  {affected.map(id=><div className="tk-path" key={id}><small>{via.get(id)===t.id?'Direct':'Indirect · via '+via.get(id)}</small>{link(id)}</div>)}
  {!!(index.changes.get(t.id)?.size||index.packages.get(t.id)?.size)&&<h3>Related work</h3>}
  {[...index.changes.get(t.id)||[]].map(c=><a key={c.id} href={recordURL('changes',c.id)}>{c.id} · {c.title}</a>)}
  {[...index.packages.get(t.id)||[]].map(r=><a key={r.id} href={ctx.release(r.id)}>{r.id} · {r.name}</a>)}
  </div><div><h3>Code and tests</h3>
  {(!!code.length||!!cases.length)&&<small>Linked through features</small>}
  {code.map(path=><code key={path}>{path}</code>)}
  {cases.map(id=><a key={id} href={testLink('case',id)}>{id} · Test case →</a>)}
  {!code.length&&!cases.length&&!linkedCases.size&&<small>No mapped code or test cases.</small>}
  </div>{m.content?.registry?.entries?.some(x=>x.id===t.id)&&<a href={relationship(t.id)}>View relationships →</a>}
 </div>
}

// Open in place so the board, expanded milestones and scroll position stay intact.
// Plain URLs still work for bookmarks, modified clicks and static exports.
export function useDeliveryPanel(root,key='task'){
 const view=key==='task'?'Tasks':'Releases'
 const backKey='return_'+key
 const [selected,select]=useState(()=>new URLSearchParams(location.search).get(key))
 const opener=useRef(null)
 function restore(id){
  requestAnimationFrame(()=>{
   const target=opener.current?.isConnected?opener.current:
    [...root.current?.querySelectorAll('[data-'+key+']')||[]].find(el=>el.dataset[key]===id)?.querySelector('[aria-haspopup=dialog],.tk-title')
   if(!target)return
   target.focus({preventScroll:true})
   const box=target.getBoundingClientRect()
   if(box.top<64||box.bottom>innerHeight)target.scrollIntoView({block:'center'})
  })
 }
 useLayoutEffect(()=>{
  function sync(){
   const params=new URLSearchParams(location.search)
   const next=params.get(key)
   select(next)
   if(!next&&selected)restore(selected)
  }
  window.addEventListener('popstate',sync)
  return ()=>window.removeEventListener('popstate',sync)
 },[selected])
 useLayoutEffect(()=>{
  const params=new URLSearchParams(location.search)
  const id=params.get(backKey)
  if(key==='release'&&params.has('rel_y')&&selected&&params.get('tab')!=='readiness'&&!history.state?.studioOrigin)
   window.scrollTo(0,Number(params.get('rel_y'))||0)
  if(id&&!selected&&!history.state?.studioOrigin)restore(id)
 },[])
 function inspect(e){
  if(e.ctrlKey||e.shiftKey||e.metaKey||e.altKey||e.button!==0)return
  e.preventDefault()
  opener.current=e.currentTarget
  const to=new URL(e.currentTarget.href)
  if(key==='release')to.searchParams.set('rel_y',String(Math.round(scrollY)))
  history.pushState({deliveryPanel:true},'',to)
  select(new URLSearchParams(location.search).get(key))
 }
 function close(){
  if(history.state?.deliveryPanel&&opener.current){history.back();return}
  history.replaceState({...history.state,studioOrigin:null,deliveryPanel:false},'',deliveryURL(view,{[key]:null,[backKey]:selected,...(key==='release'&&{rel_y:null})},location.search))
  select(null)
  restore(selected)
 }
 return {selected,inspect,close}
}
export function Tasks({m}){
 const filter=featureRouteScope(m)
 const root=useRef()
 const {selected,inspect,close}=useDeliveryPanel(root)
 const [raw,patch,reset,filtered]=useResourceFilters('task',{query:'',milestone:'',status:'',sort:''})
 const layout=new URLSearchParams(location.search).get('task_layout')
 const mode=['list','roadmap'].includes(layout)?layout:'board'
 const state={...raw,status:raw.status?taskStatus({status:raw.status}):''}
 const index=useMemo(()=>deliveryIndex(m),[m])
 const tasks=scopedRows(m.tasks,filter,'tasks')
 const results=roadmap(tasks,mode==='roadmap'?{...state,sort:''}:state,index)
 const {rows,count,statuses}=results
 const scope=new Set(tasks.map(t=>t.id)),visible=new Set(rows.map(t=>t.id))
 const href=id=>taskLink(id,visible,scope,location.search)
 const release=(id,tab)=>releaseFromTasks(location.search,id,tab,!id||!filter||filter.scope.releases?.includes(id))
 function link(id,short=false){
  const item=index.tasks.get(id)
  if(!item)return <span key={id}>{id} · Not mapped</span>
  const context=!scope.has(id)?'Outside feature':!visible.has(id)?'Outside filters':''
  const label=compact=>[id,!compact&&item.name,taskStatus(item),context].filter(Boolean).join(' · ')
  return <a key={id} href={href(id)} title={label(false)}>{label(short)} →</a>
 }
 const ctx={m,index,selected,inspect,link:id=>link(id),shortLink:id=>link(id,true),href,results,release,filter}
 const banner=<RouteScope filter={filter} view="Tasks"/>
 if(filter?.missing)return banner
 const current=visible.has(selected)&&index.tasks.get(selected)
 const sort=state.sort
 return <section ref={root} className="ov dl roadmap">
  <div className="dl-head"><div><small>DELIVERY</small><h1>Roadmap and tasks</h1></div>
   <div className="dl-actions"><a href={release()}>Release history →</a><a href={release(null,'readiness')}>Release readiness →</a></div>
  </div>
  {banner}
  {!!tasks.length&&<div className="dl-head tk-tools"><nav className="dl-tabs" aria-label="Task layout">{['Roadmap','Board','List'].map(x=>
   <a key={x} aria-current={mode===x.toLowerCase()?'page':undefined} href={deliveryURL('Tasks',{task_layout:x.toLowerCase()},location.search)}>{x}</a>)}</nav>
   <span role="status">{count} of {tasks.length} tasks</span></div>}
  {!!tasks.length&&<div className="dl-filters">
   <input type="search" aria-label="Search tasks" placeholder="Search tasks, steps, features or IDs…" value={state.query} onChange={e=>patch({query:e.target.value})}/>
   <Choice title="Status" list={statuses} value={state.status} onChange={status=>patch({status})}/>
   <Choice title="Milestone" list={results.milestones} value={state.milestone} onChange={milestone=>patch({milestone})}/>
   {mode!=='roadmap'&&<select aria-label="Sort tasks" value={sort} onChange={e=>patch({sort:e.target.value})}>
    <option value="">Project order</option>
    {Object.entries(sortFields).map(([k,label])=><React.Fragment key={k}>
     <option value={k}>{label} ↑</option><option value={'-'+k}>{label} ↓</option>
    </React.Fragment>)}
   </select>}
   {(filtered&&(mode!=='roadmap'||state.status||state.query||state.milestone))&&<FilterReset onClick={reset}>Reset</FilterReset>}
  </div>}
  {selected&&!current&&<p className="dl-warning" role="status">{scope.has(selected)?'Selected task hidden by filters':'Task not found in this scope'} · {selected} {index.tasks.has(selected)&&<a href={href(selected)}>Show selected task</a>} <a href={href(null)}>Dismiss</a></p>}
  {!tasks.length?<EmptyState title={filter?'No tasks linked to this feature.':'No tasks yet.'}>
   {filter?'Check the feature links in the plan.':'Record tasks in the delivery plan and refresh Studio.'}
  </EmptyState>:!count&&<EmptyState title={state.status==='Done'&&!state.milestone&&!state.query?'No completed tasks.':'No matching tasks.'} onReset={reset}>Try a different task or milestone.</EmptyState>}
  {!!count&&(mode==='board'?<Board ctx={ctx}/>:mode==='list'?<TaskList ctx={ctx} sort={sort} change={sort=>patch({sort})}/>:<Timeline tasks={tasks} ctx={ctx}/>)}
  <div className="dl-actions"><a href="?view=Delivery">← Delivery</a><a href="?view=Technical&point=33">Technical release checks →</a></div>
  {current&&<TaskPanel t={current} ctx={ctx} close={close}>
   <TaskLinks m={m} task={current}/>
   <Related t={current} ctx={ctx}/>
   {!!current.evidenceIds?.length&&<><h3>Evidence</h3><Proof m={m} index={index} item={current}/></>}
  </TaskPanel>}
 </section>
}

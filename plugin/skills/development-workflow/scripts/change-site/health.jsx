import {CodeLink} from './code-link.jsx'
import {HealthReadiness} from './health-readiness.jsx'
import {ImportPanel} from './import-panel.jsx'
import {RuntimePanel} from './runtime-panel.jsx'
import {PrivacySummary} from './privacy-summary.jsx'
import {useResultWindow,windowGroups} from './result-window.jsx'
import {FilterReset} from './studio-ui.jsx'
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import './health.css'
import {relationship} from './record-links.mjs'
import {healthIndex,healthURL,levels,readHealth,selectHealth} from './health-model.mjs'
import {SourceScope} from './source-scope.jsx'
import {HealthDetail,Status} from './health-detail.jsx'

function Summary({index,state,m}){
 const {rows,blockers,registry}=index
 const group=index.groups.find(g=>g.name===state.area)
 const audit=state.point==='18'
 const recorded=m.content?.health?.checkedAt
 const open=Array.isArray(m.content?.findings)?[...index.findings.values()].filter(x=>x.state==='Open').length:null
 const title=state.area?({Documentation:'Documentation health',Consistency:'Implementation consistency',Architecture:'Architecture health'}[state.area]||state.area+' checks'):audit?'Continuous audit':'Project health'
 return <>
  <div className="hc-intro">
   <div><h1 tabIndex={-1} data-focus={state.point||'14'}>{title}</h1>
    <div className="hc-meta">{group?(group.scope||'Scope not recorded'):<>{rows.length} {rows.length===1?'check result':'check results'}{open!==null&&<> · {open} open project {open===1?'finding':'findings'}{blockers>0&&<> ({blockers} blocking)</>}</>}</>}
     {!audit&&registry.revision&&<> · Revision <code>{registry.revision}</code></>}</div>
   </div>
   <details className="hc-tools"><summary>Quick links</summary><div>
    <a href="#health-reports" onClick={event=>{
     event.currentTarget.closest('details').open=false
     document.getElementById('health-reports')?.focus({preventScroll:true})
    }}>Project reports →</a>
    <a href="?view=Testing">Tests and evidence →</a>
    <a href="?view=Changes">Changes →</a>
    <a href="?view=Features">All features →</a>
   </div></details>
  </div>
  {audit&&<div className="hc-audit">
   <span>Revision <code>{registry.revision||'Unknown'}</code></span>
   <span>Checked {typeof recorded==='string'&&recorded?<time dateTime={recorded}>{recorded}</time>:'· Time unavailable'}</span>
   <span>{!registry.revision?'Revision unavailable':!registry.previous?'No previous index':registry.previous===registry.revision?'Matches previous index':'Changed since previous index'}</span>
   <small>Snapshot only. Changes after this revision are not reflected here.</small>
  </div>}
  {state.area==='Architecture'&&<p className="hc-context">Only inspected files are covered. Skipped files remain unverified. <a href="?view=Technical&point=31">Languages and architecture →</a></p>}
  {state.area==='Documentation'&&<p className="hc-context">Open a result to review the document or missing feature reference. <a href="?view=Documents">Browse documents →</a></p>}
  {!m.content.sourceScope&&!state.area&&!audit&&<p className="hc-context">Several checks can refer to one finding. Verified requires a recorded positive result.</p>}
 </>
}
function Counts({state,selection,update}){
 const {total,counts}=selection
 return <div className="hc-counts" role="group" aria-label="Filter by status">
   {Object.entries({'':'All',...levels}).map(([key,label])=>
    <button key={key} data-level={key} aria-pressed={state.level===key} onClick={()=>update({level:key})}>
     {label} <b>{key?counts[key]:total}</b>
    </button>)}
  </div>
}
function Filters({index,state,update,doc}){
 const search=useRef(null)
 const [editing,edit]=useState(false)
 const [expanded,expand]=useState(false)
 const count=[state.area,state.target].filter(Boolean).length
 const reset=state.level||state.q||state.area||state.target
 const select=(key,label,placeholder,ids,name)=>!!ids.length&&
  <select aria-label={label} value={state[key]} onChange={e=>update({[key]:e.target.value})}>
   <option value="">{placeholder}</option>
   {state[key]&&!ids.includes(state[key])&&<option>{state[key]}</option>}
   {ids.map(id=><option key={id} value={id}>{name(id)}</option>)}
  </select>
 return <div className="hc-filters" data-expanded={expanded}>
  {doc&&!editing&&<button className="hc-document" title={doc.id} onClick={()=>{update({q:''});search.current.focus()}}>
   <span>Document · {doc.title||doc.label||doc.path||doc.id}</span><span aria-hidden="true">×</span><span className="hc-sr">Remove document filter</span>
  </button>}
  <input ref={search} type="search" aria-label="Search checks" placeholder="Search checks, names or IDs…" onFocus={()=>edit(true)} onBlur={()=>edit(false)} value={doc&&!editing?'':state.q} onChange={e=>update({q:e.target.value})}/>
  <button className="hc-toggle" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
   {expanded?'Hide filters':'Filters'}{count?' · '+count:''}
  </button>
  {select('area','Area','All areas',index.groups.map(x=>x.name),id=>id)}
  {select('target','Target','All targets',index.targetIds,index.name)}
  {reset&&<FilterReset returnFocus={search} onClick={()=>update({q:'',target:'',level:'',area:''})}>Clear filters</FilterReset>}
 </div>
}
function Check({row,index,selected,pick}){
 const {level,area,title,id,description,label,platforms,run}=row
 const targets=!run&&platforms.map(index.name).join(', ')
 const subtitle=run?[run.caseId,run.result,run.revision].filter(Boolean).join(' · '):description
 return <button className="hc-item" id={selected?"health-selected":undefined} data-semantic-diff={row.code==='baseline'?'':undefined} data-level={level} data-health-group={area} data-check={row.key}
  aria-expanded={selected} aria-controls={selected?'health-detail':undefined} onClick={()=>pick(row)}>
  <Status level={level}/>
  <span className="hc-body"><strong>{title}</strong>
   {subtitle&&<span>{subtitle}</span>}
   {(id||title!==area)&&<small>{[title!==area&&area,row.doc?.path!==title&&row.doc?.path,id,targets,label!==subtitle&&label].filter(Boolean).join(' · ')}</small>}
  </span>
  <span aria-hidden="true">›</span>
 </button>
}
function Scope({index,state,selection,update}){
 const filtered=!!(state.target||state.level||state.q)
 return <details className="hc-scope" open={state.point==='18'&&!state.area}>
  <summary>Check scope · {index.groups.length} areas</summary>
  <p>{filtered?'Counts reflect the current search, status and target. Selecting an area keeps these filters.':'Each result represents a check. An empty area does not establish verification.'}</p>
  {index.groups.map(({name,scope,items=[]})=>{
   const n=selection.byArea.get(name)||0
   return <div key={name} className="hc-scope-row">
    <div><b>{name}</b><div>{scope||'Scope not recorded'}</div></div>
    <button onClick={()=>update({area:name},true)} aria-label={'View '+name+' · '+n+' results'}>
     {n?'View '+n+(n===1?' result':' results'):items.length?'No matches · View area':'View scope'} →</button>
   </div>
  })}
 </details>
}
function Empty({index,state,m}){
 const group=index.groups.find(g=>g.name===state.area)
 let text='No matching checks. Clear filters to see all results.'
 if(state.area&&!group)text='This check area is unavailable for this project.'
 else if(group&&!group.items?.length){
  if(group.name==='Architecture'&&!m.content?.architecture?.importsChecked)text='No inspected files confirmed. Review the architecture profile and skipped files.'
  else if(group.name==='Documentation'&&!m.docs?.length)text='No indexed documents available to inspect.'
  else text='No findings recorded for this scope. This is not a verified pass.'
 }else if(!index.rows.length)text='No results recorded. Review the check scope.'
 return <p className="hc-empty" role="status">{text}</p>
}
function Semantic({index,health,show}){
 const {baseline,semantic=[]}=health
 const value=v=>v==null?'Not recorded':typeof v==='object'?JSON.stringify(v):String(v)
 const [term,set]=useState(''),[limit,more]=useState(20),search=useRef(null)
 const matches=useMemo(()=>{
  const q=term.trim().toLowerCase()
  return q?semantic.filter(row=>[row.id,row.field,row.before,row.after].some(x=>value(x).toLowerCase().includes(q))):semantic
 },[term,semantic])
 return <details className="hr-diff" id="mapping-changes" data-semantic-diff="" open={show||!!semantic.length}>
  <summary>Contract and mapping changes{baseline?' · '+semantic.length:''}</summary>
  <p>{baseline?<>{semantic.length?'Compared with':'The compared fields match'} the previous index {index.registry.previous||''}. Mapping checks describe the current revision.</>:'No previous contract baseline. Changes cannot be determined.'}</p>
  {!!semantic.length&&<div className="hr-controls">
   <input ref={search} type="search" value={term} aria-label="Search contract and mapping changes" placeholder="ID, field or value" onChange={e=>{set(e.target.value);more(20)}}/>
   {term&&<FilterReset returnFocus={search} onClick={()=>{set('');more(20)}}>Clear</FilterReset>}
   <span role="status">{matches.length} of {semantic.length} changes</span>
  </div>}
  {matches.slice(0,limit).map(({id,field,before,after},i)=><div className="hc-change" key={i}>
   <div>{index.entries.has(id)?<a href={relationship(id)}>{id} · View relationships</a>:<code>{id}</code>}<strong>{field}</strong></div>
   <div><small>Previous</small><code>{value(before)}</code></div>
   <div><small>Current</small><code>{value(after)}</code></div>
  </div>)}
  {matches.length>limit&&<button type="button" onClick={()=>more(n=>n+20)}>Show more changes</button>}
 </details>
}
const fromLocation=()=>readHealth(new URLSearchParams(location.search))
export function Health({m}){
 const index=useMemo(()=>healthIndex(m),[m])
 const [state,set]=useState(fromLocation)
 const selection=useMemo(()=>selectHealth(index,state),[index,state])
 const {visible,blocks,expanded:active,document:doc}=selection
 const audit=state.point==='18'
 const scope=<Scope {...{index,state,selection,update}}/>
 const show=state.area==='Consistency'
 const semantic=(show||m.content?.health?.baseline)&&<Semantic index={index} health={m.content?.health||{}} show={show}/>
 const page=useResultWindow('health',blocks.flatMap(group=>group.map(row=>row.key)),[state.selected],'.hc-item')
 const root=useRef(null),list=page.ref
 useEffect(()=>{
  const sync=()=>set(fromLocation())
  window.addEventListener('popstate',sync)
  return ()=>window.removeEventListener('popstate',sync)
 },[])
 useLayoutEffect(()=>{
  const selected=root.current.querySelector('.hc-item[aria-expanded=true]')
  const back=history.state?.healthReturn
  const link=back&&[...root.current.querySelectorAll('a')].find(x=>x.href===back.href)
  for(const node of [selected,link]){
   for(let group=node?.closest('details');group;group=group.parentElement.closest('details'))group.open=true
  }
  if(back){
   ;(link||selected)?.focus({preventScroll:true})
   window.scrollTo(0,back.y)
  }else if(selected){
   const box=selected.getBoundingClientRect()
   const filters=root.current.querySelector('.hc-filters')
   const top=getComputedStyle(filters).position==='sticky'?filters.getBoundingClientRect().bottom:document.querySelector('.studio-top')?.getBoundingClientRect().bottom||0
   if(box.top<top||box.bottom+140>innerHeight)selected.scrollIntoView({block:'start'})
  }
 },[state])
 function remember(e){
  const a=e.target.closest('a')
  if(!a||e.metaKey||e.ctrlKey||e.shiftKey||a.target==='_blank')return
  history.replaceState({...history.state,healthReturn:{href:a.href,y:scrollY}},'')
 }
 function update(patch,scope=false){
  const next={...state,selected:'',...patch}

  const method=scope||Object.hasOwn(patch,'area')?'pushState':'replaceState'
  history[method]({...history.state,healthReturn:null},'',healthURL(next,new URLSearchParams(location.search)))
  set(next)
  if(scope){
   root.current.querySelector('h1')?.focus({preventScroll:true})
   root.current.scrollIntoView({block:'start'})
  }else if(!Object.hasOwn(patch,'selected')&&list.current&&list.current.getBoundingClientRect().top<0){
   root.current.querySelector('.hc-counts')?.scrollIntoView({block:'start'})
  }
 }
 function pick(row){
  update({selected:row===active?'':row.key})
 }
 function item(row){
  return <React.Fragment key={row.key}>
   <Check {...{row,index,pick}} selected={row===active}/>
   {active===row&&<HealthDetail row={row} index={index} m={m}/>}
  </React.Fragment>
 }
 function dismiss(e){
  if(e.key!=='Escape'||e.defaultPrevented)return
  const quick=e.target.closest('.hc-tools[open]')
  if(quick){
   quick.open=false
   quick.querySelector('summary').focus()
   return
  }
  if(!active||!e.target.closest('.hc-item[aria-expanded=true], #health-detail'))return
  e.preventDefault()
  root.current.querySelector('#health-selected')?.focus({preventScroll:true})
  update({selected:''})
 }
 // Keep keyed sections mounted when rotating. The compact layout puts the
 // filter and first result before the reports, preserving keyboard order.
 const [compact,setCompact]=useState(()=>window.matchMedia('(max-width: 760px)').matches)
 useEffect(()=>{
  const media=window.matchMedia('(max-width: 760px)')
  const sync=()=>{
   const target=document.activeElement
   setCompact(media.matches)
   if(root.current?.contains(target))requestAnimationFrame(()=>{
    if(document.activeElement===document.body&&target.isConnected&&target.getClientRects().length)target.focus({preventScroll:true})
   })
  }
  media.addEventListener('change',sync)
  sync()
  return ()=>media.removeEventListener('change',sync)
 },[])
 const reports=<div key="reports" id="health-reports" tabIndex={-1}>
  <SourceScope m={m}/>
  <HealthReadiness {...{m,index}}/>
  {m.content?.importChecks&&<ImportPanel key={JSON.stringify([m.id,m.content.revision])} m={m}/>}
  {m.schemaVersion===1&&m.content?.integrity?.state==='Not created'&&<p className="hc-meta">No saved index yet. The first comparison needs a baseline. Unchecked items are separate from confirmed issues.</p>}
  <RuntimePanel health={m.runtimeHealth} area="health"/>
  <PrivacySummary sharing={m.sharing} area="health"/>
  <IntegrityReport data={m.content?.registry?.integrity}/>
 </div>
 const results=<React.Fragment key="results">
  {!index.groups.length?<p>No project checks available.</p>:<>
   {audit&&scope}
   {show&&semantic}
   <Counts {...{selection,state,update}}/>
   <Filters {...{index,state,update,doc}}/>
   <div className="hc-summary" role="status">{visible.length} of {index.rows.length} project results · Priority first{state.target?' · Linked checks retain their overall status':''}</div>
   {state.selected&&!active&&<p role="status">The requested check is unavailable for these filters or this revision.</p>}
   {visible.length?<div ref={list} className="hc-list" role="group" aria-label="Check results">
     {windowGroups(blocks,page.limit,group=>group).map(([group,shown])=>group.length===1?item(group[0]):
      <details key="empty-docs" className="hc-bundle">
       <summary>{group.length} documents without descriptions</summary>{shown.map(item)}
      </details>)}
     {page.more}
   </div>:<Empty {...{index,state,m}}/>}
   {!audit&&scope}
  </>}
  {!show&&semantic}
 </React.Fragment>
 return <section ref={root} className="home health" onClickCapture={remember} onKeyDown={dismiss}>
  <Summary {...{index,state,m}}/>
  <CodeLink m={m} area="Health"/>
  {compact?[results,reports]:[reports,results]}
 </section>
}

import {localRequest} from './local-request.mjs'
function IntegrityReport({data}){
 const token=document.querySelector('meta[name="genora-selection"]')?.content
 const [plan,setPlan]=useState(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 async function request(confirm){
  setBusy(true)
  setMessage('')
  try{
   const next=await localRequest(token,{kind:'recovery',...(confirm?{confirm:plan.ticket}:{})})
   if(confirm){
    setPlan(null)
    setMessage('Verified · '+next.filesWritten+' index files written. Refreshing preview…')
   }else setPlan(next)
  }catch{
   setPlan(null)
   setMessage('Recovery could not be completed. Check the source and lock owner, then preview again.')
  }finally{setBusy(false)}
 }
 if(!data)return null
 return <details className="hc-integrity">
  <summary>Data integrity · {data.state}</summary>
  <p>Source revision <code>{data.revision}</code> · {data.action}</p>
  <ul>{data.files.map(f=><li key={f.name}><code>{f.name}</code> · {f.state} {f.revision&&<small>{f.revision}</small>}</li>)}</ul>
  {data.issues.map(x=><p key={x}>{x}</p>)}
  {!!data.moves?.length&&<section>
   <strong>Document moves · review before updating references</strong>
   {data.moves.map(x=><p key={x.id}>{x.state} · {x.from} ({x.package}) → {x.candidates.map(d=>d.path+' ('+d.package+')').join(' or ')}
    {x.suggestedGenoraId&&<> · Confirm the match before setting <code>genoraId: {x.id}</code> in the destination.</>}
    {!!x.links.length&&<> · Related IDs · {x.links.join(', ')}</>}
    {!!x.references.length&&<> · Review links from {x.references.join(', ')}</>}
   </p>)}
  </section>}
  {!!data.removals?.length&&<section>
   <strong>History changes · check the source before sync</strong>
   <p>Save a source checkpoint first. The local index receipt records changes only.</p>
   <ul>{data.removals.map((x,i)=><li key={i}>{x.action} · {x.type} · {x.id} {x.source}</li>)}</ul>
  </section>}
  {token&&data.state!=='Healthy'&&!plan&&<button type="button" disabled={busy} onClick={()=>request(false)}>Preview repair</button>}
  {plan&&<div className="hc-recovery">
   <strong>Recovery preview · {plan.state}</strong>
   <p>Writer · {plan.owner}. {plan.history}</p>
   {plan.reasons.map(x=><p key={x}>{x}</p>)}
   {plan.canRecover?<><p>Preserve previous index files locally, then rebuild from project sources. {plan.planned.join(', ')} {plan.owner==='Stopped'?'Retire the stopped writer’s lock.':''}</p>
    <button type="button" disabled={busy} onClick={()=>request(true)}>Confirm repair</button></>:!plan.reasons.length&&<p>No repair needed.</p>}
   <button type="button" disabled={busy} onClick={()=>setPlan(null)}>Cancel</button>
  </div>}
  <span role="status">{message}</span>
 </details>
}

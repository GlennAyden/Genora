import {FilterReset,SearchField,EmptyState} from './studio-ui.jsx'
import React,{useState,useLayoutEffect} from 'react'
import {metrics,filters,changeURL,selectChanges} from './change-model.mjs'
import {TestSummary} from './feature-results.jsx'

export const dateText=at=>at&&Number.isFinite(Date.parse(at))?new Date(at.slice(0,10)).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):''
export function Progress({g}){
 if(!g.total)return <span className="ch-muted">No active tasks</span>
 return <div className="ch-progress"><span>{g.done} of {g.total} tasks complete</span><progress value={g.done} max={g.total} aria-label="Task progress"/></div>
}
function Tools({items,state,update}){
 const options=k=>[...new Set(items.flatMap(g=>g[k]).filter(Boolean))].sort().map(v=>[v,v])
 const named=k=>[...new Map(items.flatMap(g=>g[k].map(t=>[t.id,t.name+' · '+t.id])))]
 const controls=[['status','Status',options('status')],['scale','Scale',options('scale')],['type','Type',options('type')],
  ['feature','Affected feature',named('affected')],['platform','Platform',named('platforms')],['validation','Validation',options('validation')],
  ['version','Version',options('versions')]].filter(([k,,v])=>v.length||state[k])
 const dates=items.some(g=>g.at)||state.from||state.until
 const active=controls.slice(1).filter(([k])=>state[k]).length+Number(!!state.from)+Number(!!state.until)
 const [more,show]=useState(!!active)
 function select([k,name,values],placeholder=name){
  return <select key={k} aria-label={name} value={state[k]} onChange={e=>update({[k]:e.target.value})}>
   <option value="">{placeholder}</option>
   {state[k]&&!values.some(([v])=>v===state[k])&&<option>{state[k]}</option>}
   {values.map(([id,label])=><option key={id} value={id}>{label}</option>)}
  </select>
 }
 return <>
  <div className="ft-kpis ui-metrics" role="group" aria-label="Filter by change status">
   {Object.entries(metrics).map(([k,label])=><button key={k} data-metric={k} aria-pressed={(state.metric||'all')===k}
    onClick={()=>update({metric:k==='all'||state.metric===k?'':k})}>
    <strong>{items.filter(g=>g.flags[k]).length}</strong><span>{label}</span>
   </button>)}
  </div>
  <div className="ps-actions">
   <SearchField label="Search changes" placeholder="Search by title, ID, feature or file…" value={state.q} onChange={e=>update({q:e.target.value})}/>
   {controls.length>0&&select(controls[0])}
   {(controls.length>1||dates)&&<button aria-controls="ch-more" aria-expanded={more} onClick={()=>show(!more)}>Filters {active||''} {more?'−':'+'}</button>}
   {items.length>1&&select(['sort','Sort',[['oldest','Oldest first'],['attention','Needs attention first'],...(items.some(g=>g.priority)?[['priority','Highest priority']]:[])]],'Latest first')}
   {Object.values(state).some(Boolean)&&<FilterReset className="ps-clear" onClick={()=>update(filters(new URLSearchParams()))}>Reset</FilterReset>}
  </div>
  <div id="ch-more" hidden={!more}>{more&&<div className="ps-actions">
   {controls.slice(1).map(c=>select(c))}
   {dates&&['from','until'].map(k=><label key={k}>{k==='from'?'From':'Through'} <input type="date" value={state[k]} onChange={e=>update({[k]:e.target.value})}/></label>)}
  </div>}</div>
 </>
}

export function List({m,items,unassigned,params}){
 const [state,set]=useState(()=>filters(params))
 const rows=selectChanges(items,state)
 useLayoutEffect(()=>{
  const id=params.get('ch_focus')
  if(!id)return
  const link=[...document.querySelectorAll('.ch-row')].find(a=>a.dataset.change===id)
  link?.focus({preventScroll:true})
  if(link&&params.has('ch_y'))window.scrollTo(0,Number(params.get('ch_y'))||0)
  else link?.scrollIntoView({block:'nearest'})
 },[])
 function update(patch){
  const next={...state,...patch}
  history.replaceState(history.state,'',changeURL(next))
  set(next)
 }
 function remember(e,g){
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  history.replaceState(history.state,'',changeURL(state,null,null,g.id,window.scrollY))
  const link=e.target.closest('a')
  const section=new URL(link.href).searchParams.get('section')
  link.href=changeURL(state,g.id,section,g.id,window.scrollY)
 }
 return <section className="ch-page product-summary ft-content">
  <div className="ch-top"><div><small>PROJECT</small><h1>Changes</h1></div></div>
  {!!items.length&&<>
   <Tools {...{items,state,update}}/>
   <p className="ft-count" role="status">{rows.length} of {items.length} {items.length===1?'change':'changes'}</p>
   {!!rows.length&&<div className="ch-sheet"><table role="table" className="ch-table" aria-label="Changes">
    <thead><tr>{['Change','Status','Task progress','Latest tests','Updated'].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead>
    <tbody>{rows.map(g=>{
     const href=section=>changeURL(state,g.id,section,g.id)
     return <tr key={g.id} onClick={e=>{if(e.target.closest('a'))remember(e,g)}}>
      <td><small>{[g.id,g.type,g.scale].filter(Boolean).join(' · ')}</small>
       <a className="ch-row" data-change={g.id} href={href(g.compact?undefined:'overview')}>{g.title}</a>
       <small>{g.docs.length} {g.docs.length===1?'document':'documents'}{g.priority&&' · '+g.priority+' priority'}</small>
       {g.match&&<small className="ch-match">Matched {g.match}</small>}</td>
      <td data-label="Status"><strong>{g.status||'Not recorded'}</strong>{g.flags.attention&&<a className="ft-risk" href={href('overview')}>Needs attention →</a>}</td>
      <td data-label="Task progress">{g.total?<a href={href('implementation')}><Progress g={g}/></a>:<Progress g={g}/>}</td>
      <td data-label="Latest tests">{g.runs.length?<><TestSummary feature={g} href={href('validation')}/>{['Partial','Unverified'].includes(g.validation)&&<small>{g.validation}</small>}</>:g.validation}</td>
      <td data-label="Updated">{g.at||g.version?<a href={href('history')}>{dateText(g.at)}{g.version&&<small>{g.version}</small>}</a>:'—'}</td>
     </tr>
    })}</tbody>
   </table></div>}
  </>}
  {!rows.length&&(items.length?
   <EmptyState className="ch-empty" title="No matching changes." onReset={()=>update(filters(new URLSearchParams()))}>Try another title, ID or file.</EmptyState>:
   <EmptyState className="ch-empty" title="No changes yet." href="?view=Documents" action="Open documents">{m.schemaVersion===1?'For an agreed change, update the owning domain. For substantial work, add Proposal, Plan and Review in changes/<id>/ and reopen the source.':'Add a change note to the project and refresh Studio.'}</EmptyState>)}
  {!!unassigned.length&&<div className="ch-sheet ch-pad"><h2>Project notes</h2>{unassigned.slice().reverse().map(i=><p key={i}>{m.history[i]}</p>)}</div>}
 </section>
}

import {countLabel} from './ui-status.mjs'
import {FilterReset,RouteNotice} from './studio-ui.jsx'
import React,{memo,useState,useEffect,useRef,useMemo,useCallback,useLayoutEffect} from 'react'
import {statusLabel} from './ui-status.mjs'
import {statuses as status,pendingReview,reviewState} from './review-state.mjs'
import {reviewFilters,reviewLocation,groupsFor,matches,reviewCounts,checkGroups,adjacent,sourceHref} from './review-filters.mjs'
import {reviewSession} from './review-draft.mjs'
import {DraftTools,DraftSources,Guidelines} from './review-panels.jsx'
import {productReturn} from './product-return.mjs'
import './review.css'
const groups={
 "Visi dan riset": "Vision and research",
 "Bisnis dan metrik": "Business and metrics",
 "Persyaratan": "Requirements",
 "Arsitektur informasi": "Information architecture",
 "Interaksi dan UX": "Interaction and UX",
 "Sistem desain": "Design system",
 "Arsitektur sistem": "System architecture",
 "Integrasi": "Integration",
 "Keamanan aplikasi": "Application security",
 "Kualitas kode": "Code quality",
 "Perencanaan": "Planning",
 "Kolaborasi": "Collaboration",
 "Infrastruktur": "Infrastructure",
 "CI/CD dan rilis": "CI/CD and releases",
 "Strategi QA": "QA strategy",
 "Pengujian fungsi": "Functional testing",
 "Pengujian kualitas": "Quality testing",
 "Observability dan SRE": "Observability and SRE",
 "Insiden dan pemulihan": "Incidents and recovery",
 "Pemeliharaan dan FinOps": "Maintenance and FinOps"
}
const groupName=g=>groups[g]||g.replace(/^Modul · /,'Module · ')


function References({note}){
 const links=[...new Set(note.match(/https?:\/\/[^\s<>"']+/gi)||[])]
 return links.length?<div className="rv-refs">{links.map((url,i)=><a key={url} target="_blank" rel="noopener noreferrer" href={url} title={url}>Reference {i+1} ↗</a>)}</div>:null
}
const StatusOptions=()=>status.map(s=><option key={s} value={s}>{statusLabel(s)}</option>)
const Check=memo(function Check({item,entry,revision,update,pinned,activate}){
 const {id,text}=item
 const state=reviewState(entry,revision)
 const note=useRef(null)
 const [error,showError]=useState(false)
 return <article data-check={id} onFocus={()=>activate(id)} aria-labelledby={'rv-'+id}>
  <div>
   <a className="rv-id" title="Permanent link to this check" href={'?view=Review&rv_check='+encodeURIComponent(id)+'#review-list'}>{id}</a>
   <h3 id={'rv-'+id}>{item.label||text}</h3>
   {state===pendingReview&&<small>Previously {statusLabel(entry.state)} · revision {entry.revision}</small>}
  </div>
  <div className="entry">
   <textarea rows={2} ref={note} aria-label={'Evidence '+id} placeholder="Evidence, reference, finding or reason"
    aria-invalid={error||undefined} aria-describedby={error?'rv-error-'+id:undefined}
    value={entry?.note||''} onChange={e=>{showError(false);update(id,{note:e.target.value})}}/>
   <select aria-label={'Status '+id} value={state} onChange={e=>{
    const valid=update(id,{state:e.target.value})
    showError(!valid)
    if(!valid)note.current.focus()
   }}>
    {state===pendingReview&&<option disabled value={pendingReview}>{statusLabel(pendingReview)}</option>}
    <StatusOptions/>
   </select>
   {pinned&&<span className="rv-pinned">This check no longer matches the current status filter. It stays visible while you edit the note.</span>}
   {entry?.note&&<References note={entry.note}/>}
   {error&&<span role="alert" id={'rv-error-'+id}>Add evidence, a finding, or a reason before setting the status.</span>}
  </div>
 </article>
})

const blank={domain:'',standard:'',group:'',q:'',state:''}
function Matrix({standards,domains,items,filters,counts,filter}){
 const {domain,standard}=filters
 const [column,setColumn]=useState("")
 return <details className="rv-matrix" id="standards">
  <summary><span id="standar"/>Cross-domain standards <small>{standard||standards.length+' standards'}</small></summary>
  <p>Passed / applicable across the project. Choose a standard or one domain intersection.</p>
  <label className="rv-column">Show domain
   <select value={column} onChange={e=>setColumn(e.target.value)}>
    <option value="">All domains</option>{domains.map(d=><option key={d}>{d}</option>)}
   </select>
  </label>
  <div className="rv-table" tabIndex={0} role="region" aria-label="Standards by domain">
   <table><thead><tr><th>Standard · All domains</th>{domains.map(d=><th key={d}>{d}</th>)}</tr></thead>
    <tbody>{standards.map(s=>{
     const rows=items.filter(x=>x.standard===s)
     const score=list=>{const c=counts(list);return c.total?c.passed+' / '+c.total:'N/A'}
     return <tr key={s}><th><button aria-pressed={standard===s} onClick={()=>filter({standard:s===standard?'':s,group:''})}>{s} <small>{score(rows)}</small></button></th>
      {domains.map(d=>{
       const list=rows.filter(x=>x.domain===d)
       const current=domain===d&&standard===s
       return <td key={d} data-muted={!!column&&column!==d}><button disabled={!list.length} aria-pressed={current} aria-label={s+' · '+d+' · '+score(list)}
        onClick={()=>filter({...blank,domain:d,standard:s})}><span className="rv-domain-name" aria-hidden="true">{d}</span>{list.length?score(list):'—'}</button></td>
      })}
     </tr>
    })}</tbody>
   </table>
  </div>
 </details>
}

function Checklist({model,items,standards,library,experienceBack}){
 const {domains,revision}=model
 const index=useMemo(()=>new Map(items.map(x=>[x.id,x])),[items])
 const session=useMemo(()=>reviewSession(model,index),[model,index])
 const [draft,setDraft]=useState(session.snapshot)
 const {checks,failed,writing,message,conflicts}=draft
 const conflictCount=Object.keys(conflicts).length,exportCount=Object.keys(checks).length
 const [resolve,setResolve]=useState(false)
 const file=useRef(null),list=useRef(null),head=useRef(null)
 useLayoutEffect(()=>session.subscribe(setDraft),[session])
 useEffect(()=>{
  if(!conflictCount)setResolve(false)
  if(!failed&&!writing&&!conflictCount)return
  const warn=e=>{e.preventDefault();e.returnValue=true}
  addEventListener('beforeunload',warn)
  return ()=>removeEventListener('beforeunload',warn)
 },[failed,writing,conflictCount])
 const params=new URLSearchParams(location.search)
 const read=()=>reviewFilters(new URLSearchParams(location.search),{domains,standards,items,library})
 const [filters,setFilters]=useState(read)
 const [unavailable,dismiss]=useState(()=>['domain','rv_standard','rv_group','rv_status','rv_topic','rv_check']
  .filter((key,i)=>key==='rv_check'?params.has(key)&&!index.has(params.get(key)):params.get(key)&&!filters[['domain','standard','group','state','topic'][i]])
  .map(key=>params.get(key)||key).join(', '))
 const {domain,standard,group,q,state,topic}=filters
 const [active,setActive]=useState(()=>index.get(params.get('rv_check'))?.id||'')
 const [editing,edit]=useState('')
 const [finished,finish]=useState(false)
 const [jump,setJump]=useState(null)
 const [showFilters,toggle]=useState(false)
 const guide=library.find(t=>t.id===topic)
 const filter=useCallback(patch=>{
  if(!Object.hasOwn(patch,'topic')){
   setActive('');edit('');finish(false)
  }
  setFilters(previous=>({...previous,...patch}))
 },[])
 const current=x=>reviewState(checks[x.id],revision)
 const counts=rows=>reviewCounts(rows,checks,revision)
 const scope=useMemo(()=>items.filter(i=>matches(i,{...filters,state:''},'',groupName(i.group))),[items,filters])
 const pinned=state&&editing&&reviewState(checks[editing],revision)!==state?editing:''
 const sections=useMemo(()=>checkGroups(scope.filter(x=>!state||pinned===x.id||current(x)===state)),[scope,checks,pinned,state])
 const rows=useMemo(()=>sections.flatMap(section=>section.items),[sections])
 const focusId=rows.some(x=>x.id===active)?active:''
 const selected=focusId||rows[0]?.id
 const next=step=>adjacent(rows,selected,step,checks,revision)
 const previous=next(-1),following=next(1),unchecked=adjacent(rows,focusId,'unchecked',checks,revision)
 const summary=counts(scope)
 const byState=new Map()
 for(const item of scope){
  const s=current(item)
  if(!byState.has(s))byState.set(s,[])
  byState.get(s).push(item)
 }
 const priority=[status[3],pendingReview,status[1]].find(s=>byState.has(s))
 const priorityRow=byState.get(priority)?.[0]
 const values=Object.entries(blank).map(([key])=>[key,filters[key]]).filter(([,v])=>v)
 const docs=domain?model.docs.filter(x=>x.key===domain.toLowerCase()):[]
 const origin=productReturn(params)?.view
 const originExperience=experienceBack&&new URLSearchParams(params.get('xp_from')).get('view')
 const activate=useCallback(id=>{setActive(id);session.focus(id)},[session])
 function move(id){
  if(id){setActive(id);toggle(false)}
  setJump({id})
 }
 useLayoutEffect(()=>{
  const url=reviewLocation(location.href,filters)
  if(focusId)url.searchParams.set('rv_check',focusId)
  else url.searchParams.delete('rv_check')
  if(url.href!==location.href)history.replaceState(history.state,'',url)
 },[filters,focusId])
 useLayoutEffect(()=>{
  function anchor(){
   if(location.hash==='#standar'||location.hash==='#standards'){
    const el=document.getElementById('standards')
    el.open=true;el.scrollIntoView()
   }else if(location.hash==='#review-list')head.current.scrollIntoView()
  }
  const restore=()=>{
   edit('');setFilters(read())
   const id=new URLSearchParams(location.search).get('rv_check')
   if(index.has(id))move(id)
   else{setActive('');anchor()}
  }
  if(history.state?.studioOrigin?.mode!=='Review'){
   if(focusId)move(focusId)
   else anchor()
  }
  addEventListener('hashchange',anchor);addEventListener('popstate',restore)
  return ()=>{removeEventListener('hashchange',anchor);removeEventListener('popstate',restore)}
 },[])
 useLayoutEffect(()=>{
  if(!jump)return
  const group=jump.id&&sections.find(s=>s.items.some(item=>item.id===jump.id))
  if(group)changePanel(group.key,true)
  setJump(null)
  const article=jump.id&&document.getElementById('rv-'+jump.id)?.closest('article')
  if(article){
   article.closest('details').open=true
   article.querySelector('textarea').focus({preventScroll:true})
   article.scrollIntoView({block:'center'})
  }else{
   head.current.focus({preventScroll:true})
   head.current.scrollIntoView({block:'start'})
  }
 },[jump])
 const rowRef=useRef(rows)
 rowRef.current=rows
 const update=useCallback((id,patch)=>{
  if(!session.edit(id,patch))return false
  edit('note' in patch?id:'')
  if(patch.state&&state&&patch.state!==state){
   const before=rowRef.current
   const i=before.findIndex(x=>x.id===id)
   const target=before[i+1]||before[i-1]
   finish(!target)
   session.focus('')
   move(target?.id)
  }
  return true
 },[session,state])
 const filtersKey=JSON.stringify([domain,standard,group,state,q])
 const [panels,setPanels]=useState(null)
 const opened=panels?.key===filtersKey?panels.open:new Set([sections[0]?.key])
 const setAll=open=>setPanels({key:filtersKey,open:new Set(open?sections.map(s=>s.key):[])})
 function changePanel(id,show){
  setPanels(prev=>{
   const current=prev?.key===filtersKey?prev.open:new Set([sections[0]?.key])
   if(current.has(id)===show)return prev
   const next=new Set(current)
   if(show)next.add(id)
   else next.delete(id)
   return {key:filtersKey,open:next}
  })
 }
 const changeState=s=>{filter({state:s===state?'':s});move()}
 const recheck=()=>changeState(pendingReview)
 const nav=(id,label)=><button disabled={!id} onClick={()=>move(id)}>{label}</button>
 return <section className="audit" aria-labelledby="review-title" onBlur={e=>{if(e.target.closest('article')&&!e.target.closest('article').contains(e.relatedTarget))session.focus('')}}>
  <div className="rv-heading">
   <h1 id="review-title">Review</h1>
   <div className="rv-actions">
    {!!library.length&&<button onClick={()=>filter({topic:library[0].id})}>Guidelines</button>}
    <button aria-describedby="rv-save-status" disabled={!!conflictCount||writing} onClick={()=>file.current.click()}>Import JSON</button>
    <input id="file" type="file" accept=".json" ref={file} hidden onChange={e=>{session.prepare(e.target.files[0]);e.target.value=''}}/>
    {!!conflictCount&&<button className="rv-conflict" onClick={()=>setResolve(true)}>Resolve changes · {conflictCount}</button>}
    <button className="export" onClick={session.download} aria-describedby="rv-export-info">{conflictCount?'Export my draft':'Export project draft'}</button>
   </div>
  </div>
  <DraftSources draft={draft} session={session}/>
  <div id="rv-export-info" className="rv-scope">Export includes {countLabel(exportCount,'project entry','project entries')} across all filters.{!!conflictCount&&' Only your version of unresolved entries will be included.'}</div>
  {unavailable&&<RouteNotice href="?view=Review" action="All checks" onDismiss={()=>dismiss('')}>Some review filters or checks are unavailable. Showing the remaining scope. Requested · {unavailable}</RouteNotice>}
  <div className="rv-scope"><strong>{countLabel(scope.length,'check')}</strong> · {scope.length&&scope.every(x=>!checks[x.id])?'Not checked yet · No results recorded':summary.passed+' of '+summary.total+' applicable passed'} · {domain||'All domains'}{standard&&' / '+standard}{group&&' / '+groupName(group)}{q&&' / Search results'}</div>
  <div className="rv-metrics ui-metrics" role="group" aria-label="Status in this scope">
   {[status[3],pendingReview,status[1],status[0],status[2],status[4]].map(s=>
    <button key={s} data-status={s} aria-pressed={state===s} onClick={s===pendingReview?recheck:()=>changeState(s)}>
     <b>{byState.get(s)?.length||0}</b>{s===pendingReview?'Recheck':statusLabel(s)}
    </button>)}
  </div>
  {priorityRow&&<div className="rv-priority">
   <span><b>{statusLabel(priority)}</b> · {priorityRow.id} · {priorityRow.label||priorityRow.text}</span>
   <button onClick={()=>{filter({state:priority});move(priorityRow.id)}}>Review next →</button>
  </div>}
  <details className="rv-domains" open={innerWidth>=1250}>
   <summary>Domain progress <small>Project totals</small></summary>
   <div className="cards" role="group" aria-label="Review by domain">
    {domains.map(d=>{
     const groupItems=items.filter(x=>x.domain===d)
     const {passed,total,stale}=counts(groupItems)
     const needs=groupItems.filter(x=>current(x)===status[3]).length
     const left=groupItems.filter(x=>current(x)===status[0]).length
     return <button key={d} aria-pressed={domain===d} onClick={()=>filter({domain:domain===d?'':d,group:''})}>
      <b>{d}</b><progress aria-hidden="true" value={passed} max={total||1}/>
      <span>{total?passed+' / '+total+' passed':'Not applicable'}</span>
      <small>{left} unchecked{needs>0&&' · '+needs+' to fix'}{stale>0&&' · '+stale+' to recheck'}</small>
     </button>
    })}
   </div>
  </details>
  <Matrix {...{standards,domains,items,filters,counts,filter}}/>
  <div className="rv-list" ref={list}>
   <div className="rv-heading">
    <h2 id="review-list" ref={head} aria-live="polite" tabIndex={-1}>{domain||'All domains'} · {countLabel(rows.length,'check')}</h2>
    {values.length>0&&<FilterReset onClick={()=>filter(blank)}>Clear filters</FilterReset>}
   </div>
   {!!domain&&<div className="rv-docs">
    {origin!==domain&&originExperience!==domain&&<a href={'?view='+encodeURIComponent(domain)}>Back to {domain} →</a>}
    {docs.length?docs.map(d=><a key={d.url} href={sourceHref(d.url,filters,focusId,params)}>View source · {d.title} →</a>):'No separate documents for this domain yet.'}
   </div>}
   <div className="rv-toolbar">
    <div className="rv-actions rv-nav">
     <button className="rv-toggle" aria-expanded={showFilters} onClick={()=>toggle(!showFilters)}>Filters{values.length?' · '+values.length:''}</button>
     {nav(previous,'Previous')}{nav(following,'Next')}{nav(unchecked,'Next unchecked')}
     <span className="rv-position">{selected||'No checks'}</span>
    </div>
    <div className="rv-controls" data-show={showFilters}>
     <div className="rv-filters">
      <input type="search" placeholder="Search by ID, topic, or check" aria-label="Search checks" value={q} onChange={e=>filter({q:e.target.value})}/>
      <select aria-label="Group" value={group} onChange={e=>filter({group:e.target.value})}>
       <option value="">All subcomponents</option>
       {groupsFor(items,filters).map(g=><option key={g} value={g}>{groupName(g)}</option>)}
      </select>
      <select aria-label="Filter status" value={state} onChange={e=>filter({state:e.target.value})}>
       <option value="">All statuses</option><StatusOptions/><option value={pendingReview}>{statusLabel(pendingReview)}</option>
      </select>
     </div>
     {!!values.length&&<div className="rv-chips">{values.map(([key,v])=>{
      const label=key==='state'?statusLabel(v):key==='group'?groupName(v):v
      return <button key={key} aria-label={'Remove '+label} onClick={()=>filter({[key]:''})}>{label} ×</button>
     })}</div>}
    </div>
    <div className="rv-save" id="rv-save-status" role={failed||conflictCount?'alert':'status'}>
     {conflictCount?'Conflicting edits. Resolve changes beside Export my draft.':message||'Draft stored in this browser · Export a copy to keep it.'}
     {failed&&<><button onClick={session.flush}>Retry save</button><button onClick={session.download}>Export JSON</button></>}
    </div>
   </div>
   {!rows.length&&<p className="rv-empty">{finished?'All matching checks reviewed.':state===pendingReview&&!summary.stale?'No earlier revisions to recheck in this scope.':'No matching checks. Try clearing a filter.'}</p>}
   {sections.length>1&&<div className="rv-actions rv-all"><button onClick={()=>setAll(true)}>Expand all</button><button onClick={()=>setAll(false)}>Collapse all</button></div>}
   <div key={filtersKey} className="rv-groups">
    {sections.map(section=>{
     const {passed,total}=counts(section.items)
     const show=opened.has(section.key)||!!jump?.id&&section.items.some(x=>x.id===jump.id)
     return <details key={section.key} className="rv-group" open={show}
      onToggle={e=>{if(e.target===e.currentTarget&&e.currentTarget.open!==show)changePanel(section.key,e.currentTarget.open)}}>
      <summary>{!domain&&section.domain+' / '}{groupName(section.name)} <small>{passed} / {total} passed</small></summary>
      {show&&section.items.map(item=><Check key={item.id} {...{item,revision,activate,update}} entry={checks[item.id]} pinned={pinned===item.id}/>)}
     </details>
    })}
   </div>
  </div>
  {guide&&<Guidelines {...{library,filter}} topic={guide}/>}
  <DraftTools {...{session,draft,revision}} open={resolve} close={()=>setResolve(false)}/>
 </section>
}

export function Review({model,experienceBack}){
 const [catalog,setCatalog]=useState()
 const [attempt,retry]=useState(0)
 useEffect(()=>{
  let alive=true
  const url=new URL('assets/review-catalog.js',location.href)
  if(attempt)url.searchParams.set('retry',String(attempt))
  import(url.href).then(({default:data})=>{if(alive)setCatalog(data)}).catch(()=>{if(alive)setCatalog(null)})
  return ()=>{alive=false}
 },[attempt])
 if(catalog===null)return <section className="home" role="alert"><h1>Review unavailable</h1><p>The checklist could not be loaded. Retry or rebuild the static export.</p><button onClick={()=>{setCatalog(undefined);retry(x=>x+1)}}>Retry</button></section>
 if(!catalog)return <section role="status">Loading the review checklist…</section>
 return <Checklist model={model} experienceBack={experienceBack} {...catalog}/>
}

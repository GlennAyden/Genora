import {SearchField,EmptyState} from './studio-ui.jsx'
import React,{useRef,useState,useLayoutEffect,useMemo} from 'react'
import {useDocumentIndex,IndexNotice} from './document-index.jsx'
import {documentHealthURL,prepare,readState,searchDocuments,groupDocuments,readerURL,libraryURL,relations} from './document-search.mjs'
import {productReturn} from './product-return.mjs'
import {ExportPanel} from './export-panel.jsx'
import './documents.css'

function Filters({catalog,state,update,reset,search}){
 const items=catalog.items
 const collections=['Project','Changes','Other'].filter(k=>items.some(d=>d.collection===k)||state.collection===k)
 const unique=xs=>[...new Set(xs.filter(Boolean))].sort()
 const fields=[['domain','Domain'],['type','Type'],['feature','Feature'],['health','Health'],['updated','Last updated']].map(([k,label])=>{
  const values=unique(items.flatMap(d=>k==='feature'?d.features:d[k]))
  return [k,label,values.map(v=>[v,k==='feature'?[catalog.features[v],v].filter(Boolean).join(' · '):v])]
 }).filter(([k,,options])=>state[k]||options.length&&(k!=='health'||options.some(([v])=>v!=='Unknown')))
 const count=fields.filter(([k])=>state[k]).length
 const [show,toggle]=useState(count>0)
 function select([k,label,options],empty=label){
  return <select key={k} aria-label={label} value={state[k]} onChange={e=>update({[k]:e.target.value})}>
   <option value="">{empty}</option>
   {state[k]&&!options.some(([v])=>v===state[k])&&<option>{state[k]}</option>}
   {options.map(([v,name])=><option key={v} value={v}>{name}</option>)}
  </select>
 }
 return <>
  <div className="dl-collections" role="group" aria-label="Document collections">
   {['',...collections].map(k=><button key={k} aria-pressed={state.collection===k} onClick={()=>update({collection:k})}>
    {k||'All'} <span>{k?items.filter(d=>d.collection===k).length:items.length}</span>
   </button>)}
  </div>
  <div className="ps-actions">
   <SearchField inputRef={search} label="Search documents" value={state.q} placeholder="Search titles, text, IDs or files…" onChange={e=>update({q:e.target.value})}/>
   {!!fields.length&&<button aria-expanded={show} aria-controls="dl-filters" onClick={()=>toggle(!show)}>Filters {count||''} {show?'−':'+'}</button>}
   {items.length>1&&select(['group','Group by',[['domain','By domain'],['type','By type'],['none','No groups']]],'By collection')}
   {items.length>1&&select(['sort','Sort',[['title','Title A–Z'],...(items.some(d=>d.updated)?[['updated','Latest first']]:[])]],'Project order')}
   {Object.values(state).some(Boolean)&&<button className="ps-clear" onClick={reset}>Reset</button>}
  </div>
  <div id="dl-filters" hidden={!show}>{show&&<div className="ps-actions">{fields.map(f=>select(f))}</div>}</div>
 </>
}
function Details({d,catalog}){
 const [message,set]=useState('')
 const health=documentHealthURL(d)
 async function copy(){
  try{await navigator.clipboard.writeText(d.id);set('Copied')}catch{set('Select the ID above to copy it.')}
 }
 return <details className="dl-details">
  <summary aria-label={'Details for '+d.title}>Details</summary>
  <div><code>{d.path}</code><code>{d.id}</code>
   <button onClick={copy}>Copy ID</button> <span role="status">{message}</span>
   {d.updated&&<p>Updated · {d.updated}</p>}
   {d.revision&&<p>Content hash · {d.revision}</p>}
   <p>Health · {d.health}</p>
   {d.reasons?.map(x=><p key={x}>{x}</p>)}
   {health&&<a href={health}>Open Health →</a>}
   {relations(d,catalog).map(([kind,name,href])=><a href={href} key={href}>{kind} · {name} ↗</a>)}
  </div>
 </details>
}
function Library({catalog,index}){
 const search=useRef(null)
 const origin=productReturn(new URLSearchParams(location.search))
 const [state,set]=useState(()=>readState(new URLSearchParams(location.search)))
 const rows=useMemo(()=>searchDocuments(catalog.items,state),[catalog,state])
 const groups=groupDocuments(rows,state.group)
 useLayoutEffect(()=>{
  const p=new URLSearchParams(location.search)
  const link=[...document.querySelectorAll('[data-doc-id]')].find(a=>a.dataset.docId===p.get('doc_focus'))
  if(!link)return
  link.focus({preventScroll:true})
  if(p.has('doc_y'))window.scrollTo(0,Number(p.get('doc_y'))||0)
  else link.scrollIntoView({block:'nearest'})
 },[])
 function update(change){
  const next={...state,...change}
  history.replaceState(history.state,'',libraryURL(next,null,null,origin))
  set(next)
 }
 function reset(){
  update(readState(new URLSearchParams()))
  search.current?.focus()
 }
 function remember(e,d){
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
  history.replaceState(history.state,'',libraryURL(state,d.id,window.scrollY,origin))
  e.currentTarget.href=readerURL(d,state,window.scrollY,origin)
 }
 if(!catalog.items.length)return <p>No project documents yet.</p>
 return <>
  <IndexNotice state={index} onRetry={()=>search.current?.focus()}/>
  <Filters {...{catalog,state,update,reset,search}}/>
  <p className="ft-count" role="status">{rows.length} of {catalog.items.length} {catalog.items.length===1?'document':'documents'}</p>
  {!rows.length&&<EmptyState className="ps-empty" title="No matching documents." onReset={reset}>Try a shorter phrase or another ID.</EmptyState>}
  {groups.map(({label,rows:group,change},i)=><div className="dl-group" key={label+i}>
   {label&&<h2>{change?<a href={'?view=Changes&change='+encodeURIComponent(change.id)}>{group.length===1&&group[0].type==='Note'?'Change · '+change.id:label} ↗</a>:label} <small>{group.length}</small></h2>}
   <div className="dl-grid">
    {group.map(d=><div className="dl-entry" key={d.id}>
     <a className="doc-card dl-link" data-doc-id={d.id} href={readerURL(d,state,null,origin)} onClick={e=>remember(e,d)}>
      <b lang={d.lang}>{d.title||d.label}</b>
      {d.reason&&d.reason!=='Title'&&!(change&&d.reason==='Change')&&<span className="dl-hit">{[d.reason,d.heading,d.snippet].filter(Boolean).join(' · ')}</span>}
     </a>
     <span className="dl-type">{d.type}</span>
     <span className="dl-context">{change?d.file:d.change?<a href={'?view=Changes&change='+encodeURIComponent(d.change.id)}>{d.change.id}</a>:
      d.domain&&d.domain!==d.title?<a href={'?view='+encodeURIComponent(d.domain)}>{d.domain}</a>:d.file}</span>
     <span className="dl-flag">{d.health!=='Unknown'&&<span title={d.reasons?.join(' · ')}>{d.health}</span>}</span>
     <Details {...{d,catalog}}/>
    </div>)}
   </div>
  </div>)}
 </>
}
export function Documents({m}){
 const index=useDocumentIndex()
 const catalog=useMemo(()=>index.catalog||(index.unavailable&&prepare({items:(m.docs||[]).map(d=>({...d,type:'Document',collection:d.change?'Changes':'Other',health:'Unknown',features:[]}))})),[index.catalog,index.unavailable,m])
 return <section className="product-summary ft-content dl-page">
  <small>PROJECT</small><h1>Documents</h1>
  <ExportPanel sharing={m.sharing}/>
  {catalog?<Library catalog={catalog} index={index}/>:<IndexNotice state={index}/>}
 </section>
}

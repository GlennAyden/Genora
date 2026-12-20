import React,{useMemo,useState} from 'react'
import {readCode} from './code-view.mjs'
import {searchCode,codeLanguage} from './code-search.mjs'
import {codePaths} from './code-paths.mjs'

function Query({flow,initial,onFocus}){
 const index=useMemo(()=>readCode(flow),[flow])
 const [q,set]=useState(initial==='*'?'':initial||''),[dest,choose]=useState('')
 const [mode,modeSet]=useState('structure'),[direction,follow]=useState('forward')
 const [offset,page]=useState(0)
 const visible=useMemo(()=>new Set(flow.nodes.map(n=>n.id)),[flow])
 const [filters,filter]=useState({})
 const options=useMemo(()=>Object.fromEntries([['language',codeLanguage],['entity',n=>n.kind],['in-product',n=>n.products?.length?n.products:n.product]]
  .map(([k,get])=>[k,[...new Set(index.nodes.flatMap(get).filter(Boolean))].sort()])),[index])
 const changeFilter=(k,v)=>{page(0);filter({...filters,[k]:v})}
 const result=useMemo(()=>q||Object.values(filters).some(Boolean)?searchCode(index,q,{...filters,limit:12,offset}):
  {matches:index.nodes.slice(offset,offset+12),total:index.nodes.length},[index,q,offset,filters])
 const [targetOffset,pageTarget]=useState(0)
 const target=useMemo(()=>dest&&searchCode(index,dest,{limit:8,offset:targetOffset}),[index,dest,targetOffset])
 const changeTarget=id=>{pageTarget(0);choose(id)}
 const n=result.selected
 const trace=useMemo(()=>n&&target?.selected&&codePaths(index,n.id,target.selected.id,{mode,direction}),[index,n,target,mode,direction])
 const pick=id=>{page(0);filter({});set(id)}
 const location=n=>[n.products?.join(', ')||n.product,n.path&&(n.path+(n.line?':'+n.line:'')),n.origin].filter(x=>x&&x!=='undefined').join(' · ')
 return <div className="gc-search">
  <div className="gc-bar">
   <label>Find code<input type="search" value={q} placeholder="ID, file or symbol" onChange={e=>{page(0);set(e.target.value)}}/></label>
   <label>Path target<input type="search" value={dest} placeholder="ID, file or symbol" onChange={e=>changeTarget(e.target.value)}/></label>
   <label>Path type<select value={mode} onChange={e=>modeSet(e.target.value)}>
    <option value="related">All connections</option><option value="structure">Structure</option><option value="execution">Execution</option>
   </select></label>
   <label>Trace direction<select value={direction} onChange={e=>follow(e.target.value)}>
    <option value="forward">Forward</option><option value="reverse">Reverse</option>
   </select></label>
  </div>
  <details><summary>Filter code{Object.values(filters).some(Boolean)?' · Active':''}</summary>
   <div className="gc-bar">
    <label>File or directory<input value={filters.location||''} onChange={e=>changeFilter('location',e.target.value)}/></label>
    {Object.entries(options).map(([key,values])=><label key={key}>{{language:'Language',entity:'Kind','in-product':'Product'}[key]}
     <select value={filters[key]||''} onChange={e=>changeFilter(key,e.target.value)}>
      <option value="">All</option>{values.map(v=><option key={v}>{v}</option>)}
     </select></label>)}
    <button type="button" onClick={()=>{page(0);filter({})}}>Clear filters</button>
   </div>
  </details>
  <p role="status">{result.total} matches · {index.edges.length} static links · {index.revision.slice(0,12)} · No runtime verification</p>
  {n?<div>
   <strong>{n.label}</strong> · {n.id} · {location(n)}
   {!!result.unresolved?.length&&<details data-code-unresolved="">
    <summary>Unresolved calls · {result.unresolved.length+result.unresolvedOmitted}</summary>
    {result.unresolved.map((issue,i)=><div key={i}>
     <p>Line {issue.line}, column {issue.column} · {issue.reason}</p>
     {issue.candidateIds?.map(id=><button type="button" key={id} onClick={()=>pick(id)}>Candidate · {id}</button>)}
     {issue.candidatesTruncated&&<small>Candidate list truncated.</small>}
    </div>)}
    {!!result.unresolvedOmitted&&<p>{result.unresolvedOmitted} more in the scan report.</p>}
   </details>}
   {visible.has(n.id)&&<button type="button" onClick={()=>onFocus(n.id)}>Show on canvas</button>}
   {dest&&!target.selected&&<div>{target.total?'Choose a target':'Target not found in scope'}
    {target.matches.map(t=><button type="button" key={t.id} onClick={()=>changeTarget(t.id)}>{t.label} · {location(t)} · {t.id}</button>)}
    {targetOffset>0&&<button type="button" onClick={()=>pageTarget(targetOffset-8)}>Previous targets</button>}
    {target.next&&<button type="button" onClick={()=>pageTarget(target.next)}>More targets</button>}</div>}
   {trace&&<div data-code-path=""><p>{trace.status} · {trace.scope} {trace.truncated?'Partial result. Narrow the query.':''}</p>
    {trace.paths.map((p,i)=><div key={i}><strong>{p.nodes.map(x=>x.guard||x.label).join(direction==='reverse'?' ← ':' → ')}</strong> · Weakest evidence · {p.weakest}
     <details><summary>Trace links · {p.steps.length}</summary>
      {p.walk.map(({at,next,via,orientation,step})=><div key={step}>
       <button type="button" onClick={()=>pick(at)}>{at}</button> {orientation} · {via} {direction==='reverse'?'←':'→'} <button type="button" onClick={()=>pick(next)}>{next}</button>
       {p.steps[step].evidence?.[0]&&<small>{p.steps[step].evidence[0].path} · {p.steps[step].evidence[0].line}</small>}
      </div>)}
     </details>
     {p.alternatives.length>0&&<p>Other branches · {p.alternatives.map(a=>a.target).join(', ')}</p>}</div>)}</div>}
   {['incoming','outgoing'].map(side=><div key={side}><h3>{side==='incoming'?'Callers and incoming links':'Destinations'}</h3>
    {result[side].map((e,i)=><button type="button" key={i} onClick={()=>pick(e.peer.id)}>
     {e.kind} · {e.peer.label} · {location(e.peer)}{e.evidence?.length?' · '+e.evidence.length+' sites':''}</button>)}
    {!result[side].length&&'None in scope'}
    {!!result[side+'Omitted']&&<small> +{result[side+'Omitted']} more. Search the peer ID or narrow the scope.</small>}</div>)}
  </div>:<div>{result.matches.map(t=><button type="button" key={t.id} onClick={()=>pick(t.id)}>{t.label} · {location(t)}</button>)}
   {offset>0&&<button type="button" onClick={()=>page(offset-12)}>Previous matches</button>}
   {offset+12<result.total&&<button type="button" onClick={()=>page(offset+12)}>More matches</button>}</div>}
  {!!index.limits.length&&<details><summary>Code scope · {index.limits.length}</summary>{index.limits.map((s,i)=><p key={i}>{s}</p>)}</details>}
 </div>
}
export function CodeBrowser({flow,initial,onFocus}){
 const [open,show]=useState(!!initial)
 if(!flow?.code?.rows?.length)return null
 return <details className="gc-browser" open={open} onToggle={e=>show(e.currentTarget.open)}>
  <summary>Code relationships · {flow.code.rows.length} objects</summary>
  {open&&<Query {...{flow,initial,onFocus}}/>}
 </details>
}

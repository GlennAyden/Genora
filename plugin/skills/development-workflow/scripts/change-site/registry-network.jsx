import React,{useLayoutEffect,useMemo,useRef,useState} from 'react'
import {lazyGraph} from './lazy-graph.jsx'
import {destinationFor} from './navigation.mjs'
import {paths,typeOf,trace,matches} from './registry-model.mjs'
import {registryURL,registryTab} from './registry-tools.mjs'
import {experienceReturn} from './experience-navigation.jsx'
import {relationship} from './record-links.mjs'

const fieldName=value=>String(value||'Reference').replace(/Ids?$/,'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,s=>s.toUpperCase())
function Direction({model,id,p,incoming}){
 const items=(incoming?model.incoming:model.outgoing).get(id)
 return <div data-direction={incoming?'incoming':'outgoing'}>
  <h3>{incoming?'Referenced by':'References'} · {items.length}</h3>
  {!items.length&&<p>No relationships recorded.</p>}
  {items.map(({from,to,field},i)=>{
   const key=incoming?from:to,row=model.index.get(key)
   return <div className="rg-line" key={i}>
    {row?<a data-related-id={key} href={registryURL(p,key)}>{row.name||key}{row.name&&row.name!==key&&<code> · {key}</code>}</a>:
     <span>{key} · Reference not found</span>}
    <small title={field}>{fieldName(field)}{row&&' · '+typeOf(row)}</small>
   </div>
  })}
 </div>
}
export function Inspector({model,id,p}){
 const ref=useRef()
 const row=model.index.get(id)
 const back=registryURL(p),origin=experienceReturn(p)
 const close=()=>origin?location.replace(origin.href):location.assign(back)
 const dest=row&&destinationFor(row,model.m)
 const [direction,set]=useState('both')
 useLayoutEffect(()=>{
  const panel=ref.current
  panel.showModal()
  return ()=>panel.close()
 },[])
 const features=[...new Set([...model.incoming.get(id)||[],...model.outgoing.get(id)||[]].map(l=>l.from===id?l.to:l.from).filter(k=>k!==id&&model.index.get(k)?.type==='features'))]
 return <dialog className="rg-inspector" aria-labelledby="rg-record-title" ref={ref} onCancel={e=>{e.preventDefault();close()}}>
  <div className="rg-close">{origin&&<a href={origin.href}>{origin.label}</a>}<a href={back}>{p.has('rg_focus')?'← Back to results':'← All entities'}</a>
   <button aria-label="Close inspector" onClick={close}>×</button>
  </div>
  <div data-entity-detail={id}>
   <small>{row?typeOf(row):'Entity'} · {id}</small>
   <h2 id="rg-record-title">{row?.name||id}</h2>
   {!row?<p role="status">{model.delta.removed?.includes(id)?'Removed in this revision.':'ID not found in the index.'}</p>:<>
    <div className="rg-path">
     {paths(row).map(path=>model.docs.get(path)?<a href={model.docs.get(path)} key={path}>Open source · {path} ↗</a>:<code key={path}>{path}</code>)}
    </div>
    <div className="rg-actions">
     {dest&&dest!==relationship(id)&&!paths(row).some(path=>model.docs.get(path)===dest)&&<a href={dest}>{row.type==='features'?'Open feature passport':'Open record'}</a>}
     <a href={registryTab(p,'02',id)}>Focus in graph</a>
     <a href={'?view=Simulation&id='+encodeURIComponent(id)}>Simulate impact</a>
    </div>
    {!!features.length&&<p>Feature passport · {features.map(k=><a key={k} href={destinationFor(model.index.get(k),model.m)}>{k} </a>)}</p>}
    <details><summary>Technical details · {model.state(id)}</summary>
     <dl><dt>Content hash</dt><dd><code>{row.hash||'Unavailable'}</code></dd>
      <dt>Relationship fingerprint</dt><dd><code>{row.fingerprint||'Unavailable'}</code></dd></dl>
    </details>
    <div className="rg-actions" role="group" aria-label="Relationship direction">
     {['both','in','out'].map((k,i)=><button key={k} aria-pressed={direction===k} onClick={()=>set(k)}>{['Both','Incoming','Outgoing'][i]}</button>)}
    </div>
    {direction!=='out'&&<Direction {...{id,p,model}} incoming/>}
    {direction!=='in'&&<Direction {...{id,p,model}}/>}
   </>}
  </div>
 </dialog>
}

const MapView=lazyGraph(()=>import('./registry-graph.jsx'),'relationship graph')

export function Network({model,s,update,link}){
 const candidates=model.rows.filter(x=>model.degree(x.id)&&matches(model,x,s))
 const center=s.center||candidates[0]?.id
 const valid=model.index.has(center)
 const walk=useMemo(()=>valid?trace(model,{...s,center}):null,[model,s,center,valid])
 const options=(key,label,list)=><label>{label}<select value={s[key]} onChange={e=>update({[key]:key==='depth'?Number(e.target.value):e.target.value})}>
  {list.map(([k,v])=><option key={k} value={k}>{v}</option>)}
 </select></label>
 const targets=model.rows.filter(row=>row.type==='targets')
 const [showFilters,toggleFilters]=useState(()=>!matchMedia('(max-width: 800px)').matches)
 const filtered=s.dir!=='both'||s.depth!==1||s.type||s.platform
 return <div className="rg-box">
  <div className="rg-filters">
   <label>Focus on<select value={center||''} onChange={e=>update({center:e.target.value})}>
    {!valid&&<option value={center||''}>{center||'Select an entity'}</option>}
    {model.rows.map(x=><option key={x.id} value={x.id}>{x.id} · {x.name||typeOf(x)}</option>)}
   </select></label>
   <button className="rg-toggle" aria-expanded={showFilters} aria-controls="rg-choices" onClick={()=>toggleFilters(!showFilters)}>{showFilters?'Hide filters':filtered?'Filters · active':'Filters'}</button>
   <div className="rg-choices" id="rg-choices" hidden={!showFilters}>
   {options('dir','Direction',[['both','Both'],['in','Incoming'],['out','Outgoing']])}
   {options('depth','Depth',[1,2,3].map(d=>[d,d+' '+(d===1?'level':'levels')]))}
   {options('type','Related type',[['','All types'],...model.types])}
   {!!targets.length&&options('platform','Platform',[['','All platforms'],...targets.map(r=>[r.id,r.name||r.id])])}
   <button onClick={()=>update({type:'',platform:'',dir:'both',depth:1})}>Reset graph filters</button>
   </div>
  </div>
  {!valid?<p role="status">{center?'Focus ID not found · '+center:'Select a focus or return to List to review filters.'}</p>:<>
   <p role="status">{walk.matches.size} matches · {walk.edges.length} references
    {walk.ids.length>walk.matches.size+1&&' · Includes connecting records'}
    {walk.ids.length>70&&' · First 70 nodes shown. All references are listed below.'}
    {s.platform&&' · Explicit platform mappings only.'}
   </p>
   <MapView key={JSON.stringify(s)} {...{model,walk,center,link,fieldName}}/>
   <details className="rg-file"><summary>Reference list · {walk.edges.length}</summary>
    {walk.edges.map(({from,to,field},i)=><div key={i} className="rg-line">
     {model.index.has(from)?link(model.index.get(from)):from}<small>{fieldName(field)} →</small>
     {model.index.has(to)?link(model.index.get(to)):to}
    </div>)}
   </details>
  </>}
 </div>
}

import React,{useId,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {integrationLink} from './engineering-route.mjs'
import {operationTitle} from './engineering-map.jsx'
import {Trace} from './engineering-trace.jsx'
import './full-stack.css'

const list=v=>Array.isArray(v)?v:[]
const text=v=>typeof v==='string'?v:''
const label=o=>o.name||o.id
const mapped=items=>new Map(items.map(item=>[item.id,item]))
const fields=row=>list(row.columns).filter(c=>c&&text(c.name))

function OperationPath({m,model,state,operation:op}){
 const steps=list(op.executionPath).filter(step=>step&&text(step.kind)&&text(step.label))
 const records={entityId:mapped(model.entities),serviceId:mapped(model.services),operationId:mapped(model.endpoints)}
 const overview=[['Trigger',op.trigger],['Request',op.request],['Authentication',op.authentication],
  ['Access',op.access],['Validation',op.validation],['Handler',op.handler],['Source',op.source],
  ['Dependencies',op.dependencies],['Response',op.response],['Errors',op.errors]].filter(([,v])=>text(v))
 const callers=model.endpoints.filter(other=>other!==op&&list(other.executionPath).some(step=>step?.operationId===op.id))
 return <section className="eng-box stack-path" aria-label="Operation path">
  <div className="eng-heading"><h2>Operation path</h2>
   <a href={integrationLink(state,{tab:'contracts',id:op.id})}>{operationTitle(op)} →</a>
  </div>
  {steps.length?<><p>Documented steps · Runtime behavior and branch outcomes require separate evidence.</p>
   <ol>{steps.map((step,i)=><li key={i} data-stack-step={step.kind}>
    <div className="stack-kind">{step.kind}{text(step.action)&&<b>{step.action}</b>}</div>
    <div><strong>{step.label}</strong>
     {(text(step.from)||text(step.to))&&<div className="stack-lineage">{text(step.from)||'Unknown source'} → {text(step.to)||'Unknown destination'}</div>}
     {text(step.source)&&<code>{step.source}</code>}
     <div className="stack-references">{Object.entries(records).map(([key,index])=>{
      const id=text(step[key])
      if(!id)return null
      const ref=index.get(id),operation=key==='operationId'
      return ref?<a key={key} href={integrationLink(state,{tab:operation?'architecture':'data',id})}>
       {operation?operationTitle(ref):label(ref)} →</a>:<small key={key}>{id} · Unavailable in this scope</small>
     })}</div>
    </div>
   </li>)}</ol>
  </>:<><p>No step sequence recorded. The contract provides these details where available.</p>
   {!!overview.length&&<dl>{overview.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}</>}
  {!!callers.length&&<div className="eng-links"><small>Referenced by</small>{callers.map(row=>
   <a key={row.id} href={integrationLink(state,{tab:'architecture',id:row.id})}>{operationTitle(row)} →</a>)}</div>}
  <Trace m={m} ids={[op.id]} target={state.target}/>
 </section>
}

// Show one hop at a time. Every edge is a recorded column reference.
// A missing target stays in the text view and never becomes a synthetic table.
function relations(entities,focus){
 const lookup=mapped(entities)
 const keys=new Map(entities.map(r=>[r.id,new Set(fields(r).map(c=>c.name))]))
 const rows=[],neighbours=new Map()
 for(const source of entities)for(const col of fields(source)){
  if(!text(col.references))continue
  const [id,key]=col.references.split('.')
  if(source!==focus&&id!==focus.id)continue
  const target=lookup.get(id),valid=keys.get(id)?.has(key)
  const side=id===source.id?'self':source===focus?'out':'in'
  rows.push({source,field:col.name,target,id,key,side,valid})
  if(!valid||side==='self')continue
  const neighbour=side==='in'?source:target
  if(!neighbours.has(neighbour.id))neighbours.set(neighbour.id,{row:neighbour,side})
 }
 return {rows,neighbours:[...neighbours.values()]}
}

function TableCard({row,state,focus,pick}){
 const columns=fields(row)
 const primary=new Set(list(row.primaryKey))
 return <div className="stack-entity" data-stack-entity={row.id} data-center={focus===row}>
  <div className="stack-entity-title">
   <a href={integrationLink(state,{tab:'data',id:row.id})}>{label(row)} →</a>
   {focus!==row&&<button type="button" onClick={()=>pick(row.id)} aria-label={'Focus '+label(row)}>Focus</button>}
  </div>
  {columns.length?columns.map(c=><div key={c.name} data-field={c.name}>
   <strong>{c.name}</strong><span>{text(c.type)}</span>
   <small>{[primary.has(c.name)&&'PK',text(c.references)&&'FK'].filter(Boolean).join(' ')}</small>
  </div>):<p>Columns not recorded</p>}
 </div>
}

function routes(layer,rows){
 const base=layer.getBoundingClientRect()
 if(!base.width||!base.height)return []
 const sx=layer.offsetWidth/base.width,sy=layer.offsetHeight/base.height
 const ports=new Map()
 for(const table of layer.querySelectorAll('[data-stack-entity]')){
  const rect=table.getBoundingClientRect()
  const fields=new Map()
  for(const field of table.querySelectorAll('[data-field]')){
   const r=field.getBoundingClientRect()
   fields.set(field.dataset.field,Math.round(((r.top+r.bottom)/2-base.top)*sy))
  }
  ports.set(table.dataset.stackEntity,{left:(rect.left-base.left)*sx,right:(rect.right-base.left)*sx,fields})
 }
 const paths=[]
 for(const {source,field,id,key,valid} of rows){
  const a=ports.get(source.id),b=ports.get(id)
  if(!a||!b||!valid)continue
  const y=a.fields.get(field),v=b.fields.get(key)
  if(y==null||v==null)continue
  const forward=a.left<b.left,self=a===b
  const x=self||forward?a.right:a.left
  const u=self||!forward?b.right:b.left
  // Elbows run only in the two gutters. Reverse links get their own lane.
  const mid=self?x+18:(x+u)/2+(forward?-7:7)
  const path=self&&y===v?'M'+x+' '+(y-6)+'H'+mid+'V'+(y+6)+'H'+u:'M'+x+' '+y+'H'+mid+'V'+v+'H'+u
  paths.push(path)
 }
 return paths
}
function Diagram({focus,rows,group,state,pick,expanded}){
 const layer=useRef(),frame=useRef(),drag=useRef()
 const marker='fk'+useId().replace(/[^a-z0-9]/gi,'')
 const [size,measure]=useState({w:0,h:0,viewport:0,limit:0,paths:[]})
 const [manual,zoom]=useState(null)
 const fit=size.w?Math.min(1,size.viewport/size.w,size.limit/size.h):1
 const scale=manual??fit
 useLayoutEffect(()=>{
  const el=layer.current,area=frame.current
  function sync(){
   measure({w:el.offsetWidth,h:el.offsetHeight,viewport:area.clientWidth,limit:area.clientHeight,paths:routes(el,rows)})
  }
  sync()
  const observer=new ResizeObserver(sync)
  observer.observe(el);observer.observe(area)
  return ()=>observer.disconnect()
 },[rows,group])
 function setScale(value){
  const area=frame.current
  const x=(area.scrollLeft+area.clientWidth/2)/scale
  const y=(area.scrollTop+area.clientHeight/2)/scale
  zoom(value)
  requestAnimationFrame(()=>{
   if(!area.isConnected)return
   area.scrollTo(value?x*value-area.clientWidth/2:0,value?y*value-area.clientHeight/2:0)
  })
 }
 const card=row=><TableCard key={row.id} row={row} {...{state,focus,pick}}/>
 const side=key=>{
  const items=group.filter(r=>r.side===key)
  return items.length?<div className="stack-wing">{items.map(r=>card(r.row))}</div>:null
 }
 return <>
  <div className="stack-tools">
   <button type="button" aria-label="Zoom out" onClick={()=>setScale(Math.max(Math.min(fit,.1),scale/1.3))} disabled={scale<=Math.min(fit,.1)}>−</button>
   <output aria-label="Diagram zoom">{Math.round(scale*100)}%</output>
   <button type="button" aria-label="Zoom in" onClick={()=>setScale(Math.min(3,scale*1.3))} disabled={scale>=3}>+</button>
   <button type="button" onClick={()=>setScale(null)}>Fit</button>
   <button type="button" onClick={()=>setScale(1)}>100%</button>
  </div>
  <div className="stack-surface" ref={frame} tabIndex={0} role="region" aria-label="Entity diagram. Drag or use arrow keys to pan."
   data-expanded={expanded} onPointerDown={e=>{
    if(e.button||e.pointerType==='touch'||e.target.closest('a,button'))return
    const node=e.currentTarget
    drag.current=[e.clientX+node.scrollLeft,e.clientY+node.scrollTop]
    node.setPointerCapture(e.pointerId)
   }} onPointerMove={e=>{
    if(!drag.current||!e.currentTarget.hasPointerCapture(e.pointerId))return
    e.currentTarget.scrollTo(drag.current[0]-e.clientX,drag.current[1]-e.clientY)
   }} onLostPointerCapture={()=>{drag.current=null}}>
   <div className="stack-extent" style={{width:size.w*scale,height:size.h*scale}}>
    <div className="stack-layer" ref={layer} style={{transform:'scale('+scale+')'}}>
     {side('in')}{card(focus)}{side('out')}
     <svg className="stack-lines" aria-hidden="true">
      <defs><marker id={marker} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="6" markerHeight="6" orient="auto"><polygon points="0,0 8,4 0,8" fill="var(--link)"/></marker></defs>
      {size.paths.map((d,i)=><path data-fk="" d={d} key={i} stroke="var(--link)" strokeWidth="1.75" fill="none" markerEnd={'url(#'+marker+')'}/>)}
     </svg>
    </div>
   </div>
  </div>
 </>
}

const perPage=8
function DataMap({model,state,operation}){
 const {entities}=model
 const panel=useRef(),[expanded,expand]=useState(false)
 const [selected,select]=useState(null),[page,go]=useState(0)
 const byId=useMemo(()=>mapped(entities),[entities])
 const focus=byId.get(selected)||list(operation?.entityIds).map(id=>byId.get(id)).find(Boolean)||entities[0]
 const {rows,neighbours}=useMemo(()=>relations(entities,focus),[entities,focus])
 const last=Math.max(0,Math.ceil(neighbours.length/perPage)-1),current=Math.min(page,last)
 const group=useMemo(()=>neighbours.slice(current*perPage,(current+1)*perPage),[neighbours,current])
 const pick=id=>{go(0);select(id)}
 const consumers=model.related(focus.id).endpoints
 useLayoutEffect(()=>{
  if(expanded)panel.current.showModal()
  else panel.current.close()
 },[expanded])
 const content=<>
  <div className="eng-heading"><h2>Entity relationships</h2>
   <button type="button" onClick={()=>expand(!expanded)}>{expanded?'Exit full screen':'Full screen'}</button>
  </div>
  <div className="stack-tools">
   <label>Focus data entity <select aria-label="Focus data entity" value={focus.id} onChange={e=>pick(e.target.value)}>
    {entities.map(o=><option key={o.id} value={o.id}>{label(o)} · {o.id}</option>)}
   </select></label>
   {last>0&&<>
    <button type="button" disabled={!current} onClick={()=>go(current-1)}>Previous</button>
    <span>{current+1} of {last+1}</span>
    <button type="button" disabled={current===last} onClick={()=>go(current+1)}>Next</button>
   </>}
  </div>
  <p>PK · Primary key &nbsp; FK · Foreign key &nbsp; Arrows point to referenced columns. Focus a table to follow its direct links.</p>
  <Diagram key={JSON.stringify([focus.id,current])} {...{focus,rows,group,state,pick,expanded}}/>
  {rows.length?<details className="stack-edges"><summary>Column references · {rows.length}</summary>
   <ul>{rows.map(({source,field,target,id,key,valid},i)=><li key={i}>
    <code>{label(source)}.{field} → {target?label(target):id}.{key}</code>
    {!valid&&<strong> · Unresolved in this scope</strong>}
   </li>)}</ul>
  </details>:<p>No foreign keys recorded for this entity in the current scope.</p>}
  <div className="eng-links"><small>Linked operations</small>
   {consumers.length?consumers.map(o=><a key={o.id} href={integrationLink(state,{tab:'architecture',id:o.id})}>{operationTitle(o)} →</a>):<span>None recorded in this scope</span>}
  </div>
 </>
 return <section className="eng-box stack-data" aria-label="Data model">
  {!expanded&&content}
  <dialog ref={panel} className="stack-wide" aria-label="Entity relationships" onCancel={()=>expand(false)}>{expanded&&content}</dialog>
 </section>
}

export function StackMap({m,model,state={}}){
 const operation=state.id?model.endpoints.find(op=>op.id===state.id):model.endpoints[0]
 if(!operation&&!model.entities.length)return null
 return <div className="stack-map">
  {operation&&<OperationPath {...{m,model,state,operation}}/>}
  {!!model.entities.length&&<DataMap key={operation?.id||''} {...{model,state,operation}}/>}
 </div>
}

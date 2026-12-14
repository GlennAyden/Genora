import {RuntimePanel} from './runtime-panel.jsx'
import {StoragePanel} from './storage-panel.jsx'
import {DomainHeader} from './studio-ui.jsx'
import React,{useLayoutEffect,useRef,useState} from 'react'
import {ManualReview} from './product.jsx'
import {Guides} from './guidance.jsx'
import {Time} from './studio-time.jsx'
import {caption,records} from './product-data.mjs'
import {relationship} from './record-links.mjs'
import {pendingReview,statuses} from './review-state.mjs'
import {statusKey} from './review-filters.mjs'
import {useViewState} from './view-state.jsx'
import {operationsModel,recordHref,instructions,matches} from './operations-model.mjs'
import './operations.css'

const levels={issue:'Issue',review:'Needs review',verified:'Verified',unknown:'Unknown'}
function Tag({value}){
 return <span className="op-tag" data-state={value}>{levels[value]||value}</span>
}
function Context({technical}){
 return <article className="op-context"><h2>Technical checks</h2>
  {[[35,'Monitoring'],[34,'Environments'],[36,'Security and compliance']].map(([point,label])=>{
   const items=technical.get(point)||[]
   const first=items.find(x=>x.level==='issue')||items.find(x=>x.level==='review')
   return <div key={point}><a href={'?view=Technical&point='+point}>{label} →</a>
    <div className="op-inline">{Object.keys(levels).map(level=>{
     const count=items.filter(x=>x.level===level).length
     return count?<span key={level}><Tag value={level}/> {count}</span>:null
    })}{!items.length&&'Not assessed'}</div>
    {first&&point!==35&&<p>{point===34?first.message:first.message.split(' · ').slice(0,2).join(' · ')}</p>}
   </div>
  })}
 </article>
}
function Entry({row:x,name,link,onToggle}){
 const valid=x.check?.matchingEvidence
 return <details className="op-entry" data-record={x.id} onToggle={e=>onToggle(x.id,e.currentTarget.open)}>
  <summary>
   <span className="op-name">{caption(x)}</span><Tag value={x.status}/>
   <span className="op-meta">{name(x.serviceId)||'Service unknown'} · {name(x.environmentId)||'Environment unknown'} · {x.owner||'Unassigned'} · {x.at?<Time at={x.at}/>:'Time unknown'}</span>
  </summary>
  <div className="op-body">
   <div className="op-inline">{[x.id,x.serviceId,x.environmentId,x.monitorId].filter(Boolean).map(id=><span key={id}>{link(id,id===x.id?id:name(id))}</span>)}<a href={recordHref(x.id)}>Permalink</a></div>
   <dl>
    <dt>Recovery guide</dt><dd>{x.runbook||'Not recorded'}{x.inherited&&' (from '+x.monitorId+')'}</dd>
    {x.incident&&<><dt>Recovery</dt><dd>{x.recovery||'Not recorded'}</dd></>}
    <dt>Evidence</dt><dd>{x.evidenceIds?.length?x.evidenceIds.map(id=><div key={id}>{link(id)} · {valid?valid.includes(id)?'Matching':'No match':'Not assessed'}</div>):'None linked'}</dd>
    <dt>Technical check</dt><dd><Tag value={x.check?.level||'unknown'}/> {x.action}</dd>
   </dl>
  </div>
 </details>
}
function Filter({label,value,options,change,name}){
 return <label>{label}<select value={value} onChange={e=>change(e.target.value)}>
  <option value="">All</option>
  {options.map(id=><option key={id} value={id}>{name(id)}</option>)}
 </select></label>
}
function Attention({rows,name}){
 const [all,show]=useState(false)
 if(!rows.length)return null
 return <article className="op-attention"><h2>Requires attention · {rows.length}</h2>
  {(all?rows:rows.slice(0,4)).map(x=><a key={x.id} href={recordHref(x.id)}>
   <Tag value={x.status}/><span><strong>{x.action}</strong><small>{x.id} · {name(x.serviceId)||caption(x)} · {name(x.environmentId)||'Environment unknown'} · {x.owner||'Unassigned'}</small></span><span>→</span>
  </a>)}
  {rows.length>4&&<button onClick={()=>show(!all)} aria-expanded={all}>{all?'Show fewer':'Show all '+rows.length}</button>}
 </article>
}
export function Operations({m,docs,review,prompt,copy,notice}){
 const {rows,attention,metrics,technical}=operationsModel(m)
 const indexed=records(m.content?.registry?.entries)
 const labels=records([...(m.services||[]),...(m.environments||[]),...rows])
 const name=id=>caption(labels.get(id))||id
 const link=(id,label=name(id))=>indexed.has(id)?<a href={relationship(id)}>{label}</a>:label
 const values=key=>[...new Set(rows.map(x=>x[key]).filter(Boolean))]
 const [service,setService]=useViewState('op_service',values('serviceId'))
 const [env,setEnv]=useViewState('op_env',values('environmentId'))
 const [status,setStatus]=useViewState('op_status',values('status'))
 const [group,setGroup]=useViewState('op_group',metrics.map(x=>x.id))
 const [record,setRecord]=useViewState('op_record')
 const [active,activate]=useState(record)
 const [copied,remember]=useState('')
 const selected=rows.find(x=>x.id===record)
 const filters={service,env,status,group}
 const conflict=selected&&!matches(selected,filters)
 const visible=conflict?rows:rows.filter(x=>matches(x,filters))
 const current=visible.find(x=>x.id===active)
 const next=attention.find(x=>conflict||matches(x,filters))
 const text=instructions(prompt,visible,current||next,[service,env,status,group])
 const list=useRef(null)
 function reset(next=''){
  setGroup(next);setEnv('');setStatus('');setService('');setRecord('');activate('')
 }
 useLayoutEffect(()=>{
  if(!selected)return
  if(conflict){setGroup('');setEnv('');setStatus('');setService('')}
  if(history.state?.studioOrigin?.mode==='Operations')return
  const panel=Array.from(list.current.querySelectorAll('[data-record]')).find(x=>x.dataset.record===record)
  if(!panel)return
  panel.open=true
  const frame=requestAnimationFrame(()=>{
   panel.querySelector('summary').focus({preventScroll:true})
   panel.scrollIntoView({block:'center'})
  })
  return ()=>cancelAnimationFrame(frame)
 },[record])
 function onToggle(id,open){
  if(open)activate(id)
  else{
   if(id===record)setRecord('')
   activate(old=>old===id?'':old)
  }
 }
 const filter=(label,value,key,set)=><Filter {...{label,value}} options={values(key)} name={key==='status'?x=>x:name} change={v=>{setRecord('');activate('');set(v)}}/>
 const reviewURL=state=>review.href+'&rv_status='+statusKey(state)+'#review-list'
 return <section className="product-brief op-home">
  <DomainHeader number={6} title="Operations" description="Recorded project data · Live polling is off. Times are local.">{m.operations&&<p>{m.operations}</p>}</DomainHeader>
  <div className="op-metrics ui-metrics">{metrics.map(x=><button key={x.id} aria-pressed={group===x.id} disabled={x.count===null} onClick={()=>{
   reset(group===x.id?'':x.id)
   requestAnimationFrame(()=>{list.current.focus({preventScroll:true});list.current.scrollIntoView({block:'start'})})
  }}><strong>{x.count??'—'}</strong>{x.label}{x.count===null&&<small>Not recorded</small>}</button>)}</div>
  <div className="op-grid">
   <div className="op-stack">
    <Attention rows={attention} name={name}/>
    <article ref={list} tabIndex={-1} className="op-list">
     <div className="op-head"><h2>Service activity</h2>{(service||env||status||group||record)&&<button onClick={()=>reset()}>Clear filters</button>}</div>
     {record&&!selected&&<p role="status">Record unavailable in this version. Check the link or browse the list.</p>}
     {!!rows.length&&<>
      <div className="op-filters">{filter('Service',service,'serviceId',setService)}{filter('Environment',env,'environmentId',setEnv)}{filter('Status',status,'status',setStatus)}</div>
      <p role="status">{metrics.find(x=>x.id===group)?.label||'All records'} · {visible.length} of {rows.length}</p>
     </>}
     {!rows.length&&<p>No monitors or incidents recorded. Add service, environment, owner and alert details to the Operations source, then refresh Studio.</p>}
     {!!rows.length&&!visible.length&&<p>No records match these filters.</p>}
     {[false,true].map(isIncident=>{
      const items=visible.filter(x=>x.incident===isIncident)
      return items.length?<React.Fragment key={String(isIncident)}><h3>{isIncident?'Incidents':'Monitors'} · {items.length}</h3>
       {items.map(row=><Entry key={row.id} {...{row,name,link,onToggle}}/>)}</React.Fragment>:null
     })}
    </article>
    {m.recovery&&<article><h2>Recovery</h2>
     <p>Service health · {m.recovery.health||'Not assessed'}</p>
     <p>Alerts · {m.recovery.alerts||'Not recorded'}</p>
     <p>Runbook · {m.recovery.runbook||'Not recorded'}</p>
    </article>}
    <Guides m={m} domain="Operations"/>
   </div>
   <div className="op-stack">
    <Context technical={technical}/>
    <RuntimePanel health={m.runtimeHealth} area="operations"/>
    <StoragePanel m={m}/>
    <ManualReview {...review} domain="Operations" recheck={reviewURL(pendingReview)} inReviewHref={reviewURL(statuses[1])}/>
    <article className="op-docs"><h2>Documents</h2>{docs.map(d=><a key={d.url} href={d.url}>View source · {d.title} →</a>)}{!docs.length&&<p>No Operations document in this version. Use the project’s existing source or the implementation guide.</p>}</article>
    <article className="pb-prompt"><h2>Continue in Codex</h2><p>{text}</p><button onClick={()=>{remember(text);copy(text)}}>Copy instructions</button> <span role="status">{copied===text&&notice}</span></article>
   </div>
  </div>
 </section>
}

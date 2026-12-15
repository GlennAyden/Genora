import {reviewLink} from './navigation.mjs'
import React from 'react'
import {named,names} from './canvas-model.mjs'
import {statusLabel} from './ui-labels.mjs'
import {handoff,fields,labels} from './handoff.mjs'
import {Readiness,Values,fieldLabel} from './guidance.jsx'
import {screenLink} from './experience-model.mjs'
import {integrationLink,screenMapping} from './engineering-route.mjs'
import {operationTitle} from './engineering-map.jsx'
import {Trace} from './engineering-trace.jsx'

function Related({state,tab,items,label}){
 if(!items.length)return null
 return <div className="eng-links"><small>{label}</small>
  {items.map(x=><a key={x.id} href={integrationLink(state,{tab,id:x.id})}>
   {tab==='contracts'?operationTitle(x):x.name||x.id} →</a>)}
 </div>
}

function Record({state,item,tag,subtitle,title,children}){
 const open=state.id===item.id
 return <div className="eng-box eng-record" data-open={open} data-eng-id={item.id}>
  <a className="eng-row" aria-expanded={open} href={integrationLink(state,{id:open?'':item.id})}>
   <small>{tag} · {item.id}</small>
   <strong>{title||item.name||item.id}</strong>
   <code>{subtitle}</code><span aria-hidden="true">{open?'−':'+'}</span>
  </a>
  {open&&<div className="eng-body">{children}</div>}
 </div>
}

export function Contracts({m,model,state}){
 const actions=new Map(model.screens.flatMap(s=>[...s.actions||[],...s.operations||[]].filter(a=>a.id).map(a=>[a.id,s.name+' → '+a.label])))
 return <>
  <h2>Operations and contracts</h2>
  {!model.endpoints.length&&<p>{m.endpoints?.length?'No matching operations.':'No operations mapped yet.'}</p>}
  {model.endpoints.map(x=>{
   const r=model.related(x.id)
   const op=operationTitle(x)
   return <Record key={x.id} state={state} item={x} tag={[x.kind?.toUpperCase()||'Operation',statusLabel(x.state)].filter(Boolean).join(' · ')}
    title={op} subtitle={x.name!==op?x.name:x.trigger}>
    <Values data={{...x,features:names(m.features,x.featureIds),criteria:x.criterionIds?.join(', '),
     actions:x.actionIds?.filter(id=>!state.target&&!state.screen||actions.has(id)).map(id=>actions.get(id)||id).join(', ')}}
     names={{features:'Features',criteria:'Criteria',actions:'Screen actions',source:'Source',handler:'Handler',contract:'Contract',access:'Access',errors:'Errors',trigger:'Trigger',provider:'Provider',authentication:'Authentication',request:'Request',response:'Response',validation:'Validation',version:'Version',dependencies:'Dependencies'}}/>
    <Related state={state} tab="implementations" items={r.implementations} label="Consumers"/>
    {!r.implementations.length&&<p>No consumers mapped in this scope.</p>}
    <Related state={state} tab="handoff" items={r.screens} label="Linked screens"/>
    <Related state={state} tab="data" items={r.services} label="Service"/>
    <Related state={state} tab="data" items={r.entities} label="Data entity"/>
    <Related state={state} tab="contracts" items={r.endpoints} label="Linked operation"/>
    {!!x.serviceId&&!r.services.length&&<p>Service reference · {x.serviceId}</p>}
    <a href={integrationLink(state,{tab:'architecture',id:x.id})}>Show on map →</a>
    <Trace m={m} ids={[x.id]} target={state.target}/>
   </Record>
  })}
 </>
}

export function Services({m,model,state}){
 const items=[...model.services,...model.entities]
 return <><h2>Services &amp; data</h2>
 {!items.length&&<p>No services or data entities mapped in this scope.</p>}
 {items.map(x=>{
  const r=model.related(x.id)
  return <Record key={x.id} item={x} state={state} tag={model.services.includes(x)?'Service':'Data entity'}
   subtitle={r.endpoints.length+' linked '+(r.endpoints.length===1?'operation':'operations')}>
   {x.source&&<code>{x.source}</code>}
   {x.columns?.map(c=><p key={c.name}><code>{c.name}</code> · {c.type}{x.primaryKey?.includes(c.name)&&' · PK'}{typeof c.nullable==='boolean'&&(c.nullable?' · Nullable':' · Required')}{c.references&&' → '+c.references}</p>)}
   <Values data={{...x,indexes:x.indexes?.join(', '),constraints:x.constraints?.join(', ')}} names={{relationship:'Relationships',indexes:'Indexes',constraints:'Constraints',migration:'Migration',backup:'Recovery'}}/>
   <Related state={state} tab="contracts" items={r.endpoints} label="Operations"/>
   <Related state={state} tab="data" items={r.services} label="Related services"/>
   <Related state={state} tab="data" items={r.entities} label="Related entities"/>
   <Related state={state} tab="implementations" items={r.implementations} label="Consumers"/>
   <Trace m={m} ids={[x.id]} target={state.target}/>
  </Record>
 })}
 </>
}

export function Implementations({m,model,state}){
 const groups=new Map()
 for(const x of model.implementations){
  if(!groups.has(x.featureId))groups.set(x.featureId,[])
  groups.get(x.featureId).push(x)
 }
 return <>{!groups.size&&<p>No implementations in this scope.</p>}
 {[...groups].map(([feature,rows])=><div key={feature||'unassigned'}>
  <h2>{named(m.features,feature)||'Unassigned feature'}</h2>
  <div className="eng-compare">{rows.map(x=>{
   const r=model.related(x.id),platform=m.targets?.find(t=>t.id===x.platformId)
   return <article data-eng-id={x.id} data-open={state.id===x.id} tabIndex={-1} key={x.id}>
    <small>{x.id} · {platform?.name||x.platformId} · {platform?.technology}</small>
    <h3>{x.name}</h3>
    <Values data={{...x,native:x.nativeApis?.join(', '),...x.storage}} names={{source:'Code',trigger:'Trigger',native:'System APIs',lifecycle:'App lifecycle',location:'Storage',offline:'Offline',sync:'Sync',conflict:'Conflicts'}}/>
    {x.permissions?.map((p,i)=><p key={i}><strong>{p.name}</strong> · {p.purpose} · If denied · {p.denied}</p>)}
    <Related state={state} tab="handoff" items={r.screens} label="Screens"/>
    <Related state={state} tab="contracts" items={r.endpoints} label="Operations"/>
    <Related state={state} tab="data" items={r.services} label="Services"/>
    <Trace m={m} ids={[x.id]} target={x.platformId}/>
   </article>
  })}</div>
 </div>)}</>
}

const actionLabels={...labels,to:'Destination'}
const gaps=(items,labels)=>items.length>0&&<p className="gap">Unmapped · {items.map(k=>fieldLabel(labels[k]||k)).join(', ')}</p>
export function Handoff({m,model,state}){
 const info=handoff(m)
 const screens=new Map(info.screens.map(s=>[s.id,s]))
 const count=info.missing.length+Object.values(info.readiness).reduce((n,x)=>n+x.missing.length,0)
 return <>
  <h2>{m.screens.length?'Frontend handoff':'Implementation readiness'}</h2>
  <p>These links come from project documents. Confirm the code and test evidence before relying on an integration.</p>
  {m.screens.length>0&&!model.screens.length&&<p>No screens in this scope.</p>}
  {model.screens.map(screen=>{
   const x=screens.get(screen.id)
   const context=state.screen===x.id?{device:state.device,state:state.state,variant:state.variant}:{}
   const {direct,links,sources,handlers}=screenMapping(screen,model.bindings,model.implementations)
   const actions=[...screen.actions||[],...screen.operations||[]]
   const platform=m.targets?.find(t=>t.id===(screen.platformId||links[0]?.platformId))
   const web=platform?.platform==='web'||(!platform&&m.capabilities?.includes('web')&&!m.capabilities?.includes('mobile'))
   return <Record key={x.id} item={x} state={state} tag={platform?.name||'Screen'} subtitle={x.route||(web?'Web route not mapped':platform?.technology||x.requirement)}>
    {x.requirement&&<p>{x.requirement}</p>}
    <p>Screen source · <code>{x.source||'No direct file recorded'}</code></p>
    {!!sources.length&&<p>Implementation code · <code>{sources.join(' · ')}</code></p>}
    <p>Action handlers mapped · {handlers}</p>
    <Related state={state} tab="implementations" items={links} label="Implementations"/>
    <a href={screenLink('Design',x.id,context)}>Open design →</a>
    {direct.map(b=><div className="operation" key={b.id}>
     <h3>{b.id} · {b.actionId||'Screen'}</h3><Values data={b} names={{source:'Frontend source',handler:'Handler'}}/>
     <Related state={state} tab="contracts" items={model.related(b.id).endpoints.filter(op=>!actions.some(action=>
      action.endpointId===op.id||action.id&&op.actionIds?.includes(action.id)))} label="Bound operations"/>
    </div>)}
    {!x.operations.length&&<p>No actions recorded yet.</p>}
    {x.operations.map((a,j)=>{
     const action=actions[j]
     const targets=model.endpoints.filter(t=>t.id===action.endpointId||action.id&&t.actionIds?.includes(action.id))
     return <div className="operation" key={action.id||j}>
      <h3>{a.label}{a.to?' → '+named(m.screens,a.to):''}</h3>
      <Related state={state} tab="contracts" items={targets} label="Operations"/>
      <Values data={a} names={labels}/>
      {gaps(a.missing,actionLabels)}
     </div>
    })}
    <Trace m={m} ids={[x.id]} target={state.target}/>
   </Record>
  })}
  <details className="eng-box eng-readiness">
   <summary>Project readiness · {count?count+' documentation fields unmapped':'Review evidence'}</summary>
   <p>Project-wide documentation gaps are separate from test failures. Screen filters do not change these totals.</p>
   <Values data={info.architecture} names={fields}/>
   {!!info.missing.length&&<p>Architecture descriptions needed · {info.missing.map(k=>fieldLabel(fields[k])).join(', ')}</p>}
   <Readiness info={info}/>
  </details>
  <div className="eng-links"><a href="?view=Engineering#engineering-help">Engineering guides →</a><a href={reviewLink('Engineering')}>Review Engineering →</a></div>
 </>
}

import React from 'react'
import {Button,Row,Empty,Records,Details,useWorkspace} from './workspace-ui.jsx'
import {labels,label,link} from './workspace-route.mjs'
import {designLink,selectable,scope,variantName} from './workspace-design-model.mjs'
import {Picture} from './workspace-design-thumbnail.jsx'

export function usageOf(d,section,r){
 const named=d.components.filter(c=>c.name===r.name)
 return d.screens.filter(selectable).filter(s=>section==='Components'?
  !!r.id&&s.componentIds.includes(r.id)||named.length===1&&s.components.includes(r.name):
  section==='Assets'?r.owners?.includes(s.id):d.components.some(c=>c.tokenNames.includes(r.name)&&s.componentIds.includes(c.id)))
}
export function useDesignTools(){
 const {open,params,data}=useWorkspace(),d=data.design
 const screens=d.screens.filter(selectable)
 function canvas(s,patch){
  return designLink('Canvas',s?.id,{mode:params.get('mode'),flow:params.get('flow'),role:params.get('role'),...patch})
 }
 function zoom(s,reset=false){
  const targets=screens.filter(t=>t.actions.some(a=>a.to))
  const mode=reset?{}:Object.fromEntries(['mode','flow','role'].map(k=>[k,params.get(k)]))
  const scale=Number(params.get('scale'))||1
  open('Zoom & pan',<div className="gd-overlay"><p>Scroll the map to explore its connections.</p>
  <div className="gd-mini">{targets.map(t=><Row title={label(t)} key={t.id}
   detail={t.actions.map(a=>a.label+' → '+(label(screens.find(r=>r.id===a.to))||a.to||'Unavailable')).join(' · ')}
   href={canvas(t,{flow:null})}/>)}</div>
  <footer>{[['Zoom out',Math.max(.5,scale-.25)],['Zoom in',Math.min(2,scale+.25)],['Fit all','fit']].map(([name,value])=>
   <Button key={name} href={designLink('Canvas',s?.id,{...mode,scale:value})}>{name}</Button>)}
   <Button href={designLink('Canvas')}>Reset layout</Button>
   {s&&<Button href={designLink('Prototype',s.id,{flow:mode.flow})}>Run flow</Button>}</footer></div>)
 }
 function connections(s,list=screens){
  const actions=list.flatMap(t=>t.actions.map(a=>({from:t,action:a,to:list.find(r=>r.id===a.to)})))
  open('All connections',<div className="gd-overlay"><p>Arrows follow recorded actions. Return paths use a second color.</p><div>
  {actions.map(({from,action:a,to},i)=><Row key={i} title={label(from)+' → '+(label(to)||a.to||'Unavailable')}
   detail={labels([a.label,a.device,a.state])} href={to?designLink('Prototype',to.id,{start:from.id,trail:from.id,device:a.device,state:a.targetState}):null}
   onClick={to?undefined:()=>open('Action',<Details record={a}/>)}/>)}{!actions.length&&<Empty/>}</div>
  <footer><Button href={canvas(s,{mode:'Sitemap'})}>Sitemap</Button><Button href={canvas(s,{mode:'Wireflow'})}>Wireflow</Button></footer></div>)
 }
 function scenarios(s,exceptions=false){
  const states=s?.views.filter(v=>!exceptions||v.state&&v.state!=='Default')||[]
  const journeys=d.flows.filter(f=>screens.some(t=>t.id===f.startId))
  open(exceptions?'Exceptions':'Scenarios',<div className="gd-overlay"><p>{label(s)||'No screen available'}　/　Choose a recorded journey or condition.</p>
  <div>{!exceptions&&(journeys.length?journeys.map(f=><Row key={f.id} title={label(f)} detail={label(screens.find(t=>t.id===f.startId))} href={designLink('Prototype',f.startId,{flow:f.id})}/>):
   screens.filter(t=>t.actions.length).map(t=><Row key={t.id} title={label(t)} detail={labels(t.actions)} href={designLink('Prototype',t.id)}/>))}
   {states.map((v,i)=><Row key={'variant-'+i} title={variantName(v)} detail={v.device}
    href={designLink('Prototype',s.id,{...Object.fromEntries(params),...scope(v)})}/>)}
   {!states.length&&<Empty>No matching variants.</Empty>}</div>
  <footer><Button href={designLink('Canvas',s?.id)}>Canvas</Button><Button href={link('Quality','Runtimes')}>Runtimes</Button></footer></div>)
 }
 const assets=designLink('Library',null,{section:'Assets'})
 function usage(){
  open('Usage map',<div className="gd-overlay"><p>Components and source coverage</p><div>
   {screens.map(s=><Row key={s.id} title={label(s)} detail={labels(s.components)||s.route} href={designLink('Specification',s.id)}/>)}
   {!screens.length&&<Empty>No linked screens.</Empty>}</div>
   <footer><Button href={assets}>Shared assets</Button><Button href={designLink('Library',null,{section:'Components'})}>Component map</Button>
   <Button href={link('Architecture')}>Architecture</Button></footer></div>)
 }
 function assetGroup(title,rows){
  open(title,<Records rows={rows.map(r=>({...r,name:label(r)||r.path}))} select={r=>open(label(r),<>{r.preview&&<Picture src={r.preview}/>}<Details record={r}/></>)}/>)
 }
 function groups(){
  const folders=screens.map(t=>[label(t),d.assets.filter(r=>r.owners?.includes(t.id))])
  folders.push(['Shared components',d.assets.filter(r=>!screens.some(s=>r.owners?.includes(s.id)))])
  open('Group files',<div className="gd-overlay"><p>{d.assets.length} files</p>
   <div>{folders.map(([title,rows],i)=><Row key={i} title={title} detail={rows.length+' files'} onClick={()=>assetGroup(title,rows)}/>)}</div>
   <footer><Button href={assets}>Show files</Button><Button onClick={usage}>Usage</Button></footer></div>)
 }
 function integrity(){
  const missing=d.assets.filter(a=>a.missing)
  open('Integrity',<><Row title="Missing references" detail={missing.length+' recorded'} onClick={()=>assetGroup('Missing references',missing)}/>
   <Row title="Unresolved targets" detail={screens.filter(s=>s.missingTargets.length).length+' screens'} href={link('Quality','Health')}/>
   <Row title="Assets" href={assets}/></>)
 }
 return {zoom,connections,scenarios,usage,groups,integrity}
}

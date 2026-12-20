import React from 'react'
import {Button,Panel,Row,Select,Empty,Details} from './workspace-ui.jsx'
import {Paged} from './workspace-releases-shared.jsx'
import {choices,sameEnvironment,releaseName} from './workspace-operations-scope.mjs'
import {link,labels} from './workspace-route.mjs'

function configuration(a,b){
 if(!a.keysAvailable||!b.keysAvailable)return 'Unknown'
 const keys=new Set(b.keys)
 const diff=a.keys.filter(key=>!keys.has(key))
 return diff.length?diff.length+' only here':a.keys.length===keys.size?'Same names':'No additional names'
}
function Compare({ctx}){
 const {d,env,selected,change,state,data,path,open}=ctx
 const a=selected||d.environments[0],b=env.get(state.op_compare)||env.get(a?.compareTo)||d.environments.find(x=>x!==a)
 if(!a||!b)return <Panel title="Compare environments"><Empty>Two available environments are required.</Empty></Panel>
 function entry(x,other,key){
  const builds=data.releases.history.filter(r=>sameEnvironment(d.environments,x,r))
  const record=builds.length===1||builds.length>1&&builds[0].at&&builds[1].at&&Date.parse(builds[0].at)>Date.parse(builds[1].at)?builds[0]:null
  const links={Version:record&&releaseName(record),Build:record?.build,Evidence:record?.verified?'Verified':record?.level}
  if(Object.hasOwn(links,key)){
   if(record)return <a href={link('Releases','Distribution',record.id,{section:key==='Evidence'?'Verification':'Builds & artifacts'})}>{links[key]||'Unknown'}　↗</a>
   if(builds.length)return <button onClick={()=>open('Builds',<Paged rows={builds}>{r=><Row key={r.id} title={releaseName(r)} note={r.build} href={link('Releases','Distribution',r.id)}/>}</Paged>)}>Choose build　↗</button>
   return 'Unknown'
  }
  if(key==='Configuration')return <a href={path('Environments','Configuration',x.id)}>{configuration(x,other)}　↗</a>
  if(key==='Runtime')return <a href={link('Quality','Runtimes',null,{env:x.name,target:x.platformId})}>Check evidence　↗</a>
  if(key==='Service availability')return <a href={path('Monitoring','Services',null,{op_env:x.id,op_service:null})}>Recorded checks　↗</a>
  return 'No snapshot'
 }
 return <Panel title="Compare environments">
 <div className="gw-bar"><Select label="Left environment" value={a.id} options={choices(d.environments)} onChange={id=>change({op_env:id,op_compare:b.id})}/>
 <Button onClick={()=>change({op_env:b.id,op_compare:a.id})}>Swap</Button>
 <Select label="Right environment" value={b.id} options={choices(d.environments)} onChange={id=>change({op_env:a.id,op_compare:id})}/></div>
 {a===b?<Empty>Choose two different environments.</Empty>:<>
 <div className="wo-compare wo-cols"><span>Field</span><span>{a.name}</span><span>{b.name}</span></div>
 {['Version','Build','Evidence','Configuration','Runtime','Schema','Service availability'].map(k=><div key={k} className="wo-compare"><span>{k}</span><span>{entry(a,b,k)}</span><span>{entry(b,a,k)}</span></div>)}
 <small>Unknown fields cannot be compared. Configuration compares names only.</small></>}
 </Panel>
}
export function Environments({ctx}){
 const {d,path,section,env,item,selected,open,data}=ctx
 if(section==='Compare')return <Compare ctx={ctx}/>
 const active=item?env.get(item):selected
 if(item&&!active)return <Panel><Row title="Environment unavailable" href={path('Environments')}/></Panel>
 const rows=active?[active]:d.environments
 if(!active&&section==='Environments')return <div className="gw-stack wo-inventory">
 <h2>Project environments</h2>
 <div className="wo-cards">{d.environments.slice(0,3).map(e=>{
  const builds=data.releases.items.filter(r=>sameEnvironment(d.environments,e,r))
  const platform=data.project.targets.find(t=>t.id===e.platformId)
  return <a key={e.id} className="gw-panel" href={path('Environments',section,e.id,{op_env:e.id,op_service:null})}>
  <small>Environment</small><h2>{e.name}</h2><span>{labels([platform?.name,builds.length===1?builds[0].build||releaseName(builds[0]):builds.length?builds.length+' builds':'No build linked'])}</span>
  <b>Inspect environment　→</b></a>
 })}</div>
 <Panel title="Environment comparison" action={<a href={path('Environments','Compare')}>Compare　↗</a>}>
 <div className="wo-line wo-cols">{['Scope','Record','State','Source','Detail'].map(t=><span key={t}>{t}</span>)}</div>
 <Paged rows={d.environments} state={d.availability.environments}>{e=>{
  const builds=data.releases.items.filter(r=>sameEnvironment(d.environments,e,r))
  const current=builds.length===1?builds[0]:null
  const platform=data.project.targets.find(t=>t.id===e.platformId)
  return <a className="wo-line" key={e.id} href={path('Environments',section,e.id,{op_env:e.id,op_service:null})}>
  <strong>{e.name}</strong><span>{current?[platform?.name,releaseName(current)].filter(Boolean).join(' '):builds.length?builds.length+' builds':'No build linked'}</span>
  <span>{current?.status||e.level||'Not assessed'}</span><span>{current?.build||'Project record'}</span><span>View　→</span></a>
 }}</Paged>
 <a className="wo-line" href={link('Settings','Diagnostics')}><strong>Local preview</strong><span>Genora Studio</span><span>Session only</span><span>Diagnostics</span><span>View　→</span></a></Panel></div>
 return <Panel title={section} action={active?<a href={path('Environments',section,null,{op_env:null})}>All environments</a>:null}>
 <Paged rows={rows} state={d.availability.environments}>{e=>{
  const deployments=data.releases.items.filter(r=>sameEnvironment(d.environments,e,r))
  const platform=data.project.targets.find(t=>t.id===e.platformId)
  return <div key={e.id} className="wo-env">
   <Row title={e.name} detail={labels([platform?.name,platform?.technology])} note={e.level} href={path('Environments','Compare',null,{op_env:e.id,op_compare:e.compareTo})}/>
   {section==='Configuration'?<Row title="Configuration keys" detail={e.keysAvailable?e.keys.length+' names':'Not available'} onClick={()=>open(e.name,<><small>Names only</small>{e.keys.map(k=><Row key={k} title={k}/>)}{!e.keys.length&&<Empty/>}</>)}/>:
   section==='Infrastructure'?<><Details record={{target:platform?.name||'Not recorded',technology:platform?.technology}}/><Row title="Services" href={path('Monitoring','Services',null,{op_env:e.id,op_service:null})}/></>:
   <div className="gw-bar"><Button href={path('Environments','Configuration',e.id)}>Configuration</Button><Button href={path('Environments','Infrastructure',e.id)}>Infrastructure</Button><Button onClick={()=>open('Linked builds',<Paged rows={deployments}>{r=><Row key={r.id} title={releaseName(r)} note={r.build} href={link('Releases','Distribution',r.id)}/>}</Paged>)}>{deployments.length} builds</Button></div>}
  </div>
 }}</Paged></Panel>
}

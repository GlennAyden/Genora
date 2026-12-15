import {RuntimePanel} from './runtime-panel.jsx'
import {SupplyPanel} from './supply-panel.jsx'
import {FilterReset} from './studio-ui.jsx'
import React,{useLayoutEffect,useMemo,useRef,useState} from 'react'
import './technical.css'
import {RouteScope} from './route-scope.jsx'
import {technicalGroups,technicalSelection,topicURL,levels} from './technical-model.mjs'
import {CheckRow,Languages,Level,references} from './technical-records.jsx'

const actions={
 31:[['Architecture','Health&point=16'],['Health','Health']],
 32:[['Testing','Testing']],33:[['Release history','Releases']],
 35:[['Open Operations','Operations']]
}
const filters=['tech_q','tech_status','tech_env','tech_platform','target']
function Filters({p,model,m,update}){
 const {point,all}=model
 const targets=new Map(all.filter(x=>x.platformId).map(x=>[x.platformId,x.platform]))
 if(point==='32')for(const t of m.targets||[])targets.set(t.id,t.name||t.id)
 const env=new Map(all.filter(x=>x.environment).map(x=>[x.environment,x.environment]))
 function select(key,label,options){
  const value=p.get(key)||''
  if(!options.has(value)&&value)options.set(value,value)
  if(!options.size)return null
  return <select value={value} aria-label={label} onChange={e=>update(key,e.target.value)}>
   <option value="">All {label==='Status'?'statuses':label.toLowerCase()+'s'}</option>
   {[...options].map(([id,name])=><option key={id} value={id}>{name}</option>)}
  </select>
 }
 return <div className="te-filters">
  <input type="search" aria-label="Search checks" placeholder="Search checks or IDs" value={p.get('tech_q')||''} onChange={e=>update('tech_q',e.target.value)}/>
  {point&&select('tech_status','Status',new Map(Object.entries(levels)))}
  {select(point==='32'?'target':'tech_platform','Target',targets)}
  {select('tech_env','Environment',env)}
  {filters.some(k=>p.get(k)&&!(k==='target'&&point!=='32'))&&<FilterReset type="button" onClick={()=>update()}>Reset</FilterReset>}
 </div>
}
function results(rows,refs,id){
 const groups=new Map()
 for(const r of rows){
  const x=r.data
  const key=r.area||(r.point===35&&x.id?(!x.incident?'Monitors':x.status==='Recovered'?'Recovery':x.priority===0?'Active incidents':'Other incidents'):'')
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(r)
 }
 return [...groups].map(([key,list])=><React.Fragment key={key}>
  {key&&<h3>{key}</h3>}
  {list.map(r=><CheckRow key={r.key} r={r} refs={refs} selected={id===r.key}/>)}
 </React.Fragment>)
}
import {platformMatrix} from './platform-matrix.mjs'
import {integrationLink} from './engineering-route.mjs'
function Matrix({m}){
 const matrix=useMemo(()=>platformMatrix(m),[m])
 if(!matrix.targets.length)return null
 return <details className="te-matrix">
  <summary>Platform matrix · {matrix.targets.length} targets · {matrix.unresolved.length} need runtime review</summary>
  <p>{matrix.scope}</p>
  <div>{matrix.targets.map(row=><section key={row.id} data-target-row={row.id}>
   <h3><a href={integrationLink({tab:row.features.length?'implementations':'architecture',target:row.id})}>{row.name} →</a></h3>
   <p>{row.platform} · {row.technology}</p>
   <strong>{row.state}</strong>
   <p>{row.passed} of {row.total} required results passed · {row.evidence.length} distribution records</p>
   <p>{row.architecture?row.architecture.checked+' files checked · '+row.architecture.skipped+' skipped · '+row.architecture.missing+' missing':'Architecture not assessed'}</p>
   <p>{row.features.length} features · {row.screens.length} screens · {row.permissions} permissions</p>
   {!!row.tests.length&&<details><summary>Test environments</summary>
    <ul>{row.tests.map((test,i)=><li key={i}>{[test.id,test.device,test.environment,test.result,'Runtime '+test.runtime].filter(Boolean).join(' · ')}</li>)}</ul>
   </details>}
  </section>)}</div>
 </details>
}
export function Technical({m}){
 const [p,set]=useState(()=>new URLSearchParams(location.search))
 const groups=useMemo(()=>technicalGroups(m),[m])
 const refs=useMemo(()=>references(m),[m])
 const model=technicalSelection(m,groups,p)
 const {point,rows,counts,filter,all,selected,history:older}=model
 const id=p.get('tech_id'),root=useRef(null)
 const url=n=>topicURL(p,n)
 const missed=id&&![...rows,...older].some(r=>r.key===id)
 function update(key,value){
  const next=new URLSearchParams(p)
  if(!key)for(const k of filters)next.delete(k)
  else if(value)next.set(key,value)
  else next.delete(key)
  if(key==='target'||!key&&point==='32')next.delete('tech_runtime')
  next.delete('tech_id')
  history.replaceState({...history.state,studioOrigin:null},'','?'+next)
  set(next)
 }
 useLayoutEffect(()=>{
  if(history.state?.studioOrigin?.mode==='Teknis')return
  const inventory=p.get('inventory')==='1'&&root.current.querySelector('details.te-supply')
  if(inventory){
   inventory.open=true
   inventory.querySelector('summary').focus({preventScroll:true})
   inventory.scrollIntoView({block:'center'})
   return
  }
  const row=root.current.querySelector('[data-selected]')
  const node=row||root.current.querySelector(point?'h2':'h1')
  if(row?.closest('details'))row.closest('details').open=true
  node?.focus({preventScroll:true})
  if(row)row.scrollIntoView({block:'center'})
 },[])
 const byTopic=point?selected:[...selected].sort((a,b)=>rows.findIndex(r=>r.point===a.point)-rows.findIndex(r=>r.point===b.point))
 const first=new URLSearchParams(p)
 if(rows.length)first.set('tech_id',rows[0].key)
 const active=p.get('tech_status')
 const clear=new URLSearchParams(p)
 for(const k of ['target','tech_runtime','tech_id'])clear.delete(k)
 return <section ref={root} className="home technical">
  <div className="te-title"><h1 tabIndex={-1}>Technical &amp; Operations</h1>
   <small title={m.content?.revision}>Revision {String(m.content?.revision||'').slice(0,10)||'unknown'}</small></div>
  {(!point||Number(point)===32)&&<Matrix m={m}/>}
  <nav aria-label="Technical sections">{[{name:'All checks'},...groups].map(g=><a key={g.name} href={url(g.point)} aria-current={(point||'')===String(g.point||'')?'page':undefined}>{g.name}</a>)}</nav>
  <select className="te-picker" aria-label="Technical topic" value={point||''} onChange={e=>location.assign(url(e.target.value))}>
   <option value="">All checks</option>{groups.map(g=><option key={g.point} value={g.point}>{g.name}</option>)}
  </select>
  {point!=='32'&&p.has('target')&&<p role="status">Target selection only applies to runtime checks. <a href={url(32)}>Open target →</a></p>}
  {!point&&<div className="te-counts">{Object.keys(levels).map(k=><button type="button" key={k} aria-pressed={active===k} onClick={()=>update('tech_status',active===k?'':k)}>
    <Level level={k}/><strong>{counts[k]}</strong>
   </button>)}</div>}
  {(all.length>0||filters.some(k=>p.has(k))||point==='32')&&<Filters m={m} model={model} p={p} update={update}/>}
  <RouteScope filter={filter} view="Technical" clear={'?'+clear}/>
  {missed&&<p role="status">Requested record unavailable in this scope. <a href={url(point)}>Show topic</a></p>}
  {!point&&<p role="status">Current checks · {rows.length} across {new Set(rows.map(x=>x.point)).size} of {groups.length} topics. Earlier runs excluded.
   {rows[0]&&<> <a href={'?'+first}>{rows[0].level==='issue'?'Investigate issues':'Inspect results'} →</a></>}</p>}
  {!point&&!rows.length&&!older.length&&<p>No matching checks. {all.length?'Adjust or reset the filters.':'No technical data available.'}</p>}
  {(!point||point==='36')&&<RuntimePanel health={m.runtimeHealth} area="technical"/>}
  {(!point||point==='36')&&<SupplyPanel inventory={m.sharing?.supply}/>}
  {byTopic.map(g=>{
   const list=rows.filter(x=>x.point===g.point)
   if(!point&&!list.length&&!(g.point===32&&older.length))return null
   return <section key={g.point} id={'te-'+g.point} data-technical={g.point}>
    <div className="te-title">
     <h2 tabIndex={-1} data-focus={g.point}>{point?g.name:<a href={url(g.point)}>{g.name} →</a>}</h2>
     <div className="te-inline">{actions[g.point]?.map(([label,to])=><a key={to} href={'?view='+to}>{label} →</a>)}</div>
    </div>
    <p>{g.scope}</p>
    {!list.length&&!filter?.missing&&<p role="status">{!g.items.length?'No data available for this check.':older.length?'No matching current results.':'No matching checks. Adjust or reset the filters.'}</p>}
    {!!list.length&&(g.point===31?<Languages rows={list} id={id}/>:results(list,refs,id))}
    {g.point===32&&!!older.length&&<details open={!!p.get('tech_q')||older.some(x=>x.key===id)}>
     <summary>Earlier runs · {older.length}</summary>{results(older,refs,id)}
    </details>}
   </section>
  })}
 </section>
}

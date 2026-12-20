import {FilterReset,SearchField,EmptyState} from './studio-ui.jsx'
import React,{useMemo,useState,useLayoutEffect} from 'react'
import {caption} from './product-data.mjs'
import {distinct} from './feature-model.mjs'
import {outcome} from './feature-results.jsx'
import {targetLabel} from './project-panels.jsx'
import {statusLabel} from './ui-status.mjs'
import {recordURL,relationship} from './record-links.mjs'
import {productReturn} from './product-return.mjs'
import {TaskOrigins} from './task-trace.jsx'
import {readRequirements,requirementsModel,requirementsURL,selectRequirements} from './requirements-model.mjs'
import './requirements.css'

const label=x=>[x.id,caption(x)!==x.id&&caption(x)].filter(Boolean).join(' · ')
const metrics=[
 ['all','Requirements','total'],['missing','Without criteria','withoutCriteria'],
 ['unverified','Unverified criteria','unverified'],['verified','Verified criteria','verified']
]

function Controls({data,state,update}){
 const select=(key,name,items,ids)=><select aria-label={name} value={state[key]} onChange={e=>update({[key]:e.target.value})}>
  <option value="">{'All '+name.toLowerCase()+'s'}</option>
  {distinct([...ids,state[key]]).map(id=><option key={id} value={id}>{caption(items.get(id))||id}</option>)}
 </select>
 return <>
  <div className="ft-kpis ui-metrics" role="group" aria-label="Filter requirements and criteria">
   {metrics.map(([gap,title,key])=><button key={gap} data-gap={gap} aria-pressed={(state.gap||'all')===gap}
    onClick={()=>update({gap:gap==='all'||gap===state.gap?'':gap})}>
    <strong>{data[key]}</strong><span>{title}</span>
   </button>)}
  </div>
  <div className="ps-actions">
   <SearchField label="Search requirements" placeholder="Search requirements, criteria or linked IDs…" value={state.q} onChange={e=>update({q:e.target.value})}/>
   {select('feature','Feature',data.features,data.features.keys())}
   {select('role','Role',data.roles,data.rows.flatMap(x=>x.roleIds))}
   {(data.unmapped>0||state.gap==='unmapped')&&<button data-gap="unmapped" aria-pressed={state.gap==='unmapped'}
    onClick={()=>update({gap:state.gap==='unmapped'?'':'unmapped'})}>Unmapped · {data.unmapped}</button>}
   {(state.q||state.role||state.feature||state.gap)&&<FilterReset className="ps-clear" onClick={()=>update({q:'',role:'',feature:'',gap:''})}>Reset</FilterReset>}
  </div>
 </>
}
function Findings({m,items}){
 return items.map(issue=><p className="rq-issue" key={issue.id}>
  <a href={recordURL('findings',issue.id)}>{label(issue)}</a>
  <span>{[issue.state,issue.state==='Open'&&issue.blocking&&'Blocking',targetLabel(m,issue)].filter(Boolean).join(' · ')}</span>
 </p>)
}
function Test({m,item}){
 const {test,current,issues,status}=item
 return <div className="rq-test">
  <p><a href={recordURL('cases',test.id)}>{label(test)}</a>
   {!current.length?<span>{statusLabel(status)||'No result recorded'}</span>:status==='Berkas belum terkonfirmasi'&&<span>{statusLabel(status)}</span>}
  </p>
  {current.map((r,i)=><div key={i} className="rq-result" data-result={r.result}>
   <span>{[targetLabel(m,r),r.required===false&&'Optional'].filter(Boolean).join(' · ')||'Target not recorded'}</span>
   <strong>{outcome([r])}</strong>
   {r.runId&&<a href={recordURL('runs',r.runId)}>{r.runId}</a>}
   {r.evidence.map(id=><a key={id} href={relationship(id)}>{id} · {m.content?.evidenceState?.[id]||'Unconfirmed'}</a>)}
   {r.runId&&!r.evidence.length&&<span>No evidence linked</span>}
  </div>)}
  <Findings m={m} items={issues}/>
 </div>
}
function Criterion({m,ac}){
 return <div className="rq-criterion" data-criterion={ac.id}>
  <div className="rq-label">
   <a href={relationship(ac.id)}>{ac.id}</a>
   <span>{ac.text||ac.name}</span>
   <b data-verified={ac.verified}>{ac.verified?'Verified':'Unverified'}</b>
  </div>
  <Findings m={m} items={ac.issues}/>
  <TaskOrigins m={m} id={ac.id}/>
  {!ac.tests.length&&<p>No test case mapped</p>}
  {ac.tests.map(test=><Test key={test.test.id} m={m} item={test}/>)}
 </div>
}
function Requirement({m,row,state,update}){
 const {req,items,visible,issues}=row
 const expanded=state.id===req.id
 const controls='rq-detail-'+encodeURIComponent(req.id)
 const count=items.filter(ac=>ac.verified).length
 return <div className="rq-item" onKeyDown={e=>{
   if(expanded&&e.key==='Escape'&&!e.defaultPrevented){
    e.currentTarget.querySelector('.rq-toggle').focus({preventScroll:true})
    update({id:''})
   }
  }}>
  <button className="rq-toggle" data-requirement={req.id} aria-expanded={expanded} aria-controls={expanded?controls:undefined}
   onClick={()=>update({id:expanded?'':req.id})}>
   <span>{req.id}</span>
   <strong>{req.text||req.name}</strong>
   <span data-verified={items.length>0&&count===items.length}>{items.length?count+' / '+items.length+' verified':'No criteria'}</span>
   <span aria-hidden="true">{expanded?'−':'+'}</span>
  </button>
  {expanded&&<div className="rq-detail" id={controls}>
   <div className="rq-subhead">
    <strong>Acceptance criteria{items.length>visible.length?' · '+visible.length+' of '+items.length+' shown':''}</strong>
    <a href={relationship(req.id)}>View relationships →</a>
   </div>
   <Findings m={m} items={issues}/>
   <TaskOrigins m={m} id={req.id}/>
   {!items.length&&<p>No acceptance criteria mapped to {req.id}.</p>}
   {visible.map(ac=><Criterion key={ac.id} m={m} ac={ac}/>)}
  </div>}
 </div>
}
function Unlinked({m,selection,state,update}){
 const {orphanCriteria,unlinkedCases}=selection
 if(!orphanCriteria.length&&!unlinkedCases.length)return null
 const expanded=state.orphans==='1'||!!state.q||!!state.gap
 const shown=state.orphans!=='0'&&expanded
 return <div className="rq-group">
  <button aria-expanded={shown} className="rq-orphans" onClick={()=>update({orphans:shown?'0':'1'})}>
   Unlinked criteria and test cases · {orphanCriteria.length+unlinkedCases.length} {shown?'−':'+'}
  </button>
  {shown&&<div className="rq-detail">
   {!!orphanCriteria.length&&<strong>Criteria without a matching requirement</strong>}
   {orphanCriteria.map(ac=><Criterion key={ac.id} ac={ac} m={m}/>)}
   {!!unlinkedCases.length&&<strong>Tests without a matching criterion</strong>}
   {unlinkedCases.map(item=><Test key={item.test.id} item={item} m={m}/>)}
  </div>}
 </div>
}
export function Requirements({model:m}){
 const data=useMemo(()=>requirementsModel(m),[m])
 const [state,setState]=useState(()=>readRequirements(new URLSearchParams(location.search)))
 const selection=useMemo(()=>selectRequirements(data,state),[data,state.q,state.gap,state.feature,state.role])
 const {groups,total,criteria,unlinkedCases}=selection
 const missing=state.id&&![...groups.values()].some(rows=>rows.some(row=>row.req.id===state.id))
 useLayoutEffect(()=>{
  if(!state.id||new URLSearchParams(location.search).has('product_focus'))return
  const button=document.querySelector('.rq-toggle[aria-expanded=true]')
  button?.focus({preventScroll:true})
  button?.scrollIntoView({block:'nearest'})
 },[])
 function update(patch){
  const filter=Object.keys(patch).some(key=>!['id','orphans'].includes(key))
  const next={...state,...(filter?{id:'',orphans:''}:{}),...patch}
  const parent=productReturn(new URLSearchParams(location.search))
  history.replaceState(history.state,'',requirementsURL(next,parent))
  setState(next)
 }
 const filtered=state.q||state.feature||state.role||state.gap
 return <div className="ft-content rq-content">
  <Controls {...{data,state,update}}/>
  <p role="status" className="ft-count">{total} of {data.total} {data.total===1?'requirement':'requirements'} · {criteria} of {data.totalCriteria} {data.totalCriteria===1?'criterion':'criteria'}</p>
  {missing&&<p className="ps-empty" role="status">Requirement unavailable in this selection · {state.id} <button onClick={()=>update({id:''})}>Dismiss</button></p>}
  {!total&&!criteria&&!unlinkedCases.length&&(filtered?
   <EmptyState className="ps-empty" title="No matching requirements." onReset={()=>update({q:'',feature:'',role:'',gap:''})}>Try another criterion or feature.</EmptyState>:
   <EmptyState className="ps-empty" title="No requirements mapped yet." href="?view=Product" action="View product brief">Link requirements to features in Product.</EmptyState>)}
  {[...groups].map(([id,rows])=>{
   const f=data.features.get(id)
   return <div key={id===null?'unmapped':'feature-'+id} className="rq-group" data-rq-feature={id}>
    <div className="rq-head">
     <h2>{f?caption(f):'Requirements without a matching feature'}</h2>
     {f&&<a href={recordURL('features',id)} aria-label={'Open Feature Passport · '+label(f)}>Open Feature Passport →</a>}
    </div>
    {f&&<div className="rq-meta"><span>{id}</span>
     {f.roleIds?.map(role=><a key={role} href={relationship(role)}>{caption(data.roles.get(role))||role}</a>)}
    </div>}
    {f?.rules&&<p className="rq-rule"><b>Business rules</b> · {f.rules}</p>}
    {rows.map(row=><Requirement key={row.req.id} {...{m,row,state,update}}/>)}
   </div>
  })}
  <Unlinked {...{m,selection,state,update}}/>
  <div className="ft-related">
   <a className="ps-map" href="?view=Features">Feature inventory · {data.features.size} →</a>
   {!!m.screens?.length&&<a href="?view=ScreenMap">Screen inventory · {m.screens.length} →</a>}
   <a href="?view=Documents">Documents · {m.docs?.length||0} →</a>
   <a href="?view=Memory">Decisions and history →</a>
  </div>
 </div>
}

import {SearchField} from './studio-ui.jsx'
import {filteredScreens} from './experience-model.mjs'
import {Requirements} from './requirements.jsx'
import {BackToProduct,useProductNavigation} from './product-navigation.jsx'
import {statusLabel} from './ui-labels.mjs'
import {caption,coverage,completedScreens,featuresOf} from './product-data.mjs'
import React,{useState,useLayoutEffect} from 'react'
import {useViewState} from './view-state.jsx'
import './product-summary.css'
import {selectedTool} from './directory.mjs'
import {Candidates} from './feature-candidates.jsx'
import {FeatureList} from './feature-list.jsx'
import {distinct} from './feature-model.mjs'

const icons={
 screens:'M3 4h18v13H3z M8 21h8 M12 17v4',
 people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0 M16 4a3.5 3.5 0 0 1 0 7 M18 14a5 5 0 0 1 4 5v2',
 docs:'M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6 M9 16h5',
 done:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7.5 12l3 3 6-6',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
 arrow:'M5 12h14 M13 6l6 6-6 6',
}
function Icon({name}){
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>
}
const statusOf=x=>x.status||'Perlu definisi'
function Metrics({screens,roles,docs,features,model}){
 const typed=features.length>0||!screens.length
 const done=typed?coverage(model):completedScreens(screens)
 return <dl className="ps-metrics">
  {[['screens',typed?'Features':'Screens',typed?features.length:screens.length],['people','Roles',roles.length],['docs','Documents',docs.length],['done',typed?'Verified criteria':'Completed with evidence',done]].map(([icon,label,value])=>
   <div key={icon}><dt><span className={'ps-icon ps-'+icon}><Icon name={icon}/></span>{label}</dt>
    <dd>{value}{icon==='done'&&!typed&&<small> / {screens.length}</small>}</dd></div>)}
 </dl>
}
function Filter({label,value,options,onChange}){
 return <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
  <option value="">All {label==='Status'?'statuses':'roles'}</option>
  {options.map(option=><option key={option} value={option}>{label==='Status'?statusLabel(option):option}</option>)}
 </select>
}
export function ScreenInventory({screens,open}){
 const roles=distinct(screens.flatMap(s=>s.roles||[]))
 const search='Search screens or criteria'
 const [query,setQuery]=useViewState('rq_screen_q')
 const [role,setRole]=useViewState('rq_screen_role',roles)
 const [status,setStatus]=useViewState('rq_screen_status',distinct(screens.map(statusOf)))
 useLayoutEffect(()=>{
  const id=history.state?.inventoryFocus
  if(id)Array.from(document.querySelectorAll('.ps-item[data-screen]')).find(b=>b.dataset.screen===id)?.focus({preventScroll:true})
 },[])
 const rows=filteredScreens({screens},{q:query,role,status})
 const filtered=!!(query.trim()||role||status)
 const reset=()=>{setQuery('');setRole('');setStatus('')}
 if(!screens.length)return <p className="ps-empty">No screens mapped yet.</p>
 return <>
  <div className="ps-actions">
   <SearchField label={search} placeholder={search+'…'} value={query} onChange={e=>setQuery(e.target.value)}/>
   {roles.length>0&&<Filter label="Roles" value={role} options={roles} onChange={setRole}/>}
   <Filter label="Status" value={status} options={distinct(screens.map(statusOf))} onChange={setStatus}/>
   {filtered&&<button className="ps-clear" onClick={reset}>Reset</button>}
   <span role="status">{rows.length} of {screens.length} {screens.length===1?'screen':'screens'}</span>
  </div>
  {!rows.length?<p className="ps-empty">No matching screens. Try another search or reset the filters.</p>:
  <div className="ps-list">
   <div className="ps-head" aria-hidden="true"><span>No.</span><span>Screen</span><span>Roles</span><span>Acceptance criteria</span><span>Status</span></div>
   <ol>{rows.map((x,i)=><li key={x.id}>
    <button className="ps-item" data-screen={x.id} onClick={()=>{
     history.replaceState({...history.state,inventoryFocus:x.id},'')
     open(x.id)
    }} title={'Open Wireflow · '+x.name}>
     <span className="ps-index" aria-hidden="true">{String(i+1).padStart(2,'0')}</span>
     <strong>{x.name}</strong>
     <span className="ps-who">{x.roles?.join(', ')||'All roles'}</span>
     <span className="ps-criteria">{x.requirement||'Not recorded'}</span>
     <span className="ps-status" data-state={statusOf(x)}>{statusLabel(statusOf(x))}</span>
     <Icon name="arrow"/>
    </button>
   </li>)}</ol>
  </div>}
 </>
}

export default function ProductSummary({model,go,pick,direct}){
 const screens=model.screens,features=featuresOf(model)
 const roles=distinct([...(model.roles||[]).map(caption),...screens.flatMap(x=>x.roles||[])])
 const open=id=>{pick(id);go('Wireflow')}
 const legacy=!features.length&&!!screens.length&&(direct||(!model.requirements?.length&&!model.criteria?.length))
 const heading=direct?(selectedTool('Features')?.name||'Features'):'Requirements'
 const ref=useProductNavigation(!direct?'Requirements':null)

 return <section ref={ref} className="product-summary" aria-labelledby="ps-title">
  {!direct&&<BackToProduct/>}
  <div className="ps-intro">
   <div><h1 id="ps-title">{heading}</h1>{!direct&&<p>{model.description||model.title}</p>}</div>

  </div>
  {direct&&<Candidates model={model}/>}
  {!direct&&!legacy?<Requirements model={model} open={open}/>:direct&&features.length>0?<FeatureList {...{model,open}}/>:<>
   {(!direct||legacy)&&<Metrics screens={screens} roles={roles} docs={model.docs} features={features} model={model}/>}
   {!features.length&&<p className="ps-note" data-focus={direct?'07 08 09':undefined}>{direct?'No features mapped yet. ':'No structured requirements mapped yet. '}{legacy?'Available screens are listed below. ':''}<a href="?view=Product">View product brief →</a>{model.schemaVersion===1&&direct&&<> · <a href="?view=Product&pb_help=1">Map a feature in product.md →</a></>}</p>}
   {legacy&&<><h2>Screen inventory · {screens.length}</h2><ScreenInventory screens={screens} open={open}/></>}
  </>}
  {(direct||legacy)&&<div className="ft-related">
   {screens.length>0&&<a href="?view=ScreenMap">Screen inventory · {screens.length} →</a>}
   <a href="?view=Memory">Decisions and history →</a>
  </div>}
 </section>
}

import React,{useState,useMemo,useEffect} from 'react'
import {link,label} from './workspace-route.mjs'
import {useWorkspace,Button,Panel,Metrics,Pager,Empty,Icon} from './workspace-ui.jsx'
import {tabs,initial,readFilters,featureList,featureIcon,filters,property,route,size} from './workspace-features-model.mjs'
import {Badge,Preview,Passport} from './workspace-features-detail.jsx'
import {useFeatureActions,FeatureControls} from './workspace-features-controls.jsx'
import {Relations} from './workspace-features-relations.jsx'

function Heading({ctx,active,passport}){
 const {data}=useWorkspace(),{path,query,selected,actions}=ctx
 const nav=<div role="navigation" aria-label="Features sections">{tabs.map(t=><a key={t} aria-current={!passport&&active===t?'page':undefined} href={path(t)}>{t}</a>)}</div>
 return <><div className={'gw-head'+(passport?' wf-head':'')}><div><h1>{passport?'Feature Passport':'Features'}</h1>
 <small>{passport?['Features',selected?.id,label(selected)].filter(Boolean).join('　/　'):data.project.title+'　/　'+active}</small></div>
 {passport&&nav}<div className="gw-bar"><Button onClick={actions.handoff}>Handoff <span>↗</span></Button><Button href={link('Quality','Review')}>Review <span>↗</span></Button></div></div>
 {!passport&&<div className="gw-tabs">{nav}
 {active===tabs[0]&&<div className="gw-bar"><Button onClick={actions.advanced}>Advanced</Button>
 <Button onClick={actions.group}>{query.group?actions.groups.find(r=>r[0]===query.group)?.[1]:'Group by'}</Button>
 <Button onClick={actions.devices}>Devices</Button></div>}</div>}</>
}
function FeatureList({ctx,update,change,rows}){
 const {data,open}=useWorkspace(),d=data.features
 const {path,query,platforms}=ctx
 const {q,platform,stage,filter,group,role}=query
 const filtered=!!(q||platform||stage||filter||role)
 const start=query.offset<rows.length?query.offset:0
 const quick=f=>open('Quick view',<Preview f={f} ctx={ctx}/>)
 const reset=()=>update(initial)
 const counts=useMemo(()=>Object.keys(filters).slice(0,3).map(k=>{
  const items=d.items.filter(filters[k])
  const note=k==='Needs review'?'Review feature status':k==='Verified'?items.length?'Verified features':'No verified features':
   items.length&&items.length<=2?items.map(label).join(' and '):'Review code mapping'
  return [items.length,k,note]
 }),[d])
 const unavailable=['pending','unavailable'].includes(d.availability.items)
 const metric=(k,n,note)=>[unavailable?'—':n,k,note,()=>change('filter')(k)]
 const n=d.suggestions.length
 return <div className="gw-stack gw-feature-list">
 {filtered?<div className="gw-panel gw-between wf-applied"><div><h3>{filter||'Filtered features'}</h3><small>{rows.length} of {d.items.length} features　/　Open a row or inspect its Quick view.</small></div>
 <Button onClick={ctx.actions.more}>Change filter</Button><Button aria-label="Clear filters" onClick={reset}>×</Button></div>:<Metrics current={!group&&query.sort==='id'&&!start?'All features':null} items={[[unavailable?'—':d.items.length,'All features',data.product.requirements.filter(r=>r.linked).length+' linked requirements',reset],
 ...counts.map(([n,k,note])=>metric(k,n,note))]}/>}
 <FeatureControls ctx={ctx} change={change}/>
 <Panel css="wf-table" title="Feature list" action={<a href={path('Dependencies')}>View relationships　↗</a>}>
 <div role="table" aria-label="Feature list">
 <div role="row" className="gw-frow gw-th">{['Feature','ID','Platform','Requirements','Tests','Status','Preview'].map(k=><span role="columnheader" key={k}>{k}</span>)}</div>
 {rows.slice(start,start+size).map((f,i)=><React.Fragment key={f.ambiguous||!f.id?i:f.id}>
 {group&&(!i||property(rows[start+i-1],group)!==property(f,group))&&<h3>{property(f,group)||'Not recorded'}</h3>}
 <div role="row" className="gw-frow">
 <div role="cell"><a href={f.id&&!f.ambiguous?path('Passport',f.id):undefined}><span className="gw-chip"><Icon name={featureIcon(f)} size={20}/></span>
 <span>{label(f)||'Name unavailable'}<small>{f.description||f.outcome||f.scope}</small></span></a></div>
 <span role="cell">{f.id||'—'}</span><span role="cell">{platforms(f)||'—'}</span>
 <span role="cell">{f.requirementIds.length} linked</span>
 <span role="cell">{!f.caseIds.length&&['pending','unavailable'].includes(d.availability.testing)?'—':f.caseIds.length+(f.caseIds.length===1?' case':' cases')}</span>
 <span role="cell"><Badge feature={f}/></span><div role="cell"><Button onClick={()=>quick(f)}>Quick view <Icon name="i" size={12}/></Button></div></div></React.Fragment>)}
 </div>
 {!rows.length&&(d.items.length?<div className="gw-between"><Empty>No matching features</Empty><Button onClick={reset}>Show all</Button></div>:<Empty state={d.availability.items}/>)}
 <Pager start={start} set={offset=>{update({...query,offset});document.querySelector('.wf-table')?.scrollIntoView({block:'start'})}} total={rows.length} size={size}/></Panel>
 {!!n&&<Panel css="gw-tint wf-proposal"><div className="gw-between"><div className="gw-bar"><span>↗</span><div>
 <h3>{n} suggested mapping{n===1?'':'s'}</h3><small>Review {n===1?d.suggestions[0].key:'the proposed matches'} before linking to a feature.</small></div></div>
 <Button kind="primary" href={path('Suggested mappings')}>Review proposal <span>↗</span></Button></div></Panel>}</div>
}
export default function Features(){
 const {data,tab,item,params,go}=useWorkspace(),{features:d,project}=data
 const [query,set]=useState(()=>readFilters(params))
 useEffect(()=>set(readFilters(params)),[params])
 function update(next){
  set(next)
  // Keep keystrokes out of the Back stack. The current list URL restores all filters after returning from a record.
  history.replaceState(history.state,'',route(next))
 }
 const change=key=>value=>update({...query,[key]:value,offset:0})
 const targets=useMemo(()=>new Map(project.targets.map(t=>[t.id,label(t)])),[project])
 const byId=useMemo(()=>new Map(d.items.filter(f=>f.id&&!f.ambiguous).map(f=>[f.id,f])),[d])
 const selected=byId.get(item)
 const path=(tab,id,section)=>route(query,tab,id,section)
 const active=tabs.includes(tab)?tab:tabs[0],passport=tab==='Passport'
 const ctx={path,go,query,update,targets,byId,selected,platforms:f=>f.targetIds.map(k=>targets.get(k)||k).join(' + ')}
 ctx.actions=useFeatureActions(ctx)
 return <><Heading {...{ctx,active,passport}}/>
 {passport?selected?<Passport f={selected} ctx={ctx}/>:<Panel title="Feature unavailable" action={<a href={path()}>All features ↗</a>}><Empty>Check the source ID.</Empty></Panel>:
 active===tabs[0]?<FeatureList ctx={ctx} update={update} change={change} rows={featureList(d.items,query)}/>:<Relations key={active} ctx={ctx} active={active}/>}</>
}

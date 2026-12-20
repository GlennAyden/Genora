import React from 'react'
import {link,label,unique} from './workspace-route.mjs'
import {useWorkspace,Button,Row,Empty,Details,Records} from './workspace-ui.jsx'
import {initial,featureList} from './workspace-features-model.mjs'

const sorts=[['id','Sort by ID'],['name','Name A–Z'],['requirements','Most requirements'],['status','Status']]
const groups=[['','No grouping','Reset table'],['stage','Lifecycle','Stage of the primary work item'],['status','Verification','Current review status']]
export function useFeatureActions(ctx){
 const {data,open,close}=useWorkspace()
 const {query,path,update,targets,byId}=ctx,d=data.features
 const platforms=unique([query.platform,...d.items.flatMap(f=>f.targetIds)]).map(k=>[k,targets.get(k)||k])
 const stages=unique([query.stage,...d.items.map(f=>f.stage)]).map(k=>[k,k])
 const roles=unique([query.role,...d.items.flatMap(f=>f.roleIds)]).map(k=>[k,label(data.product.roles.find(r=>r.id===k))||k])
 const apply=patch=>{update({...query,...patch,offset:0});close()}
 const choice=(key,values,title,hint,reset,extra)=>{
  open(title,<div className="wf-picker"><p>{hint}</p>
  {values.map(([id,name,detail])=>{
   const n=detail?null:featureList(d.items,{...initial,[key]:id}).length
   return <Row key={id} title={name} detail={detail||n+(n===1?' feature':' features')} note={query[key]===id?'Selected':null} onClick={()=>apply({[key]:id})}/>
  })}
  {reset&&<Row title={reset} detail="Clear this filter" onClick={()=>apply({[key]:''})}/>}{extra}</div>)
 }
 const platform=()=>choice('platform',platforms,'Platform','Filter by the targets declared on the feature.','All platforms')
 const stage=()=>choice('stage',stages,'Stage and status','Inspect the stage of active work or review a feature status.','All stages',
  <><Row title="Lifecycle stages" detail="Group by the primary work item" onClick={()=>apply({group:'stage'})}/>
   {['In progress','Needs review','Verified'].map(k=><Row key={k} title={k} detail="Feature status" onClick={()=>apply({filter:k})}/>)}</>)
 const role=()=>choice('role',roles,'User role','Filter by the roles linked to a feature.','All roles')
 const group=()=>choice('group',[groups[1],groups[2],groups[0]],'Group by','Group records using a single dimension.')
 const sort=()=>choice('sort',sorts.map(([k,v])=>[k,k==='id'?'ID order':v,k==='requirements'?'Descending count':'Ascending order']),'Sort features','Choose the order of the feature table.',null,<Row title="Group by" detail="Lifecycle or verification" onClick={group}/>)
 const filter=(title,values)=>choice('filter',values.map(k=>[k,k]),title,'Choose a filter for the current list.','All features')
 const advanced=()=>open('Advanced filters',<div className="wf-picker wf-wide"><p>Choose a feature set or group the current list.</p>
 <div className="wf-options"><Row title="User role" detail="Filter by the linked role" onClick={role}/>
 <Row title="Dependencies" detail="Feature links and missing records" onClick={()=>filter('Dependencies',['With dependencies','With consumers'])}/>
 <Row title="Evidence" detail="Review test gaps and mapping gaps" onClick={()=>filter('Evidence',['Unmapped code','Test gaps','No tests','No evidence','With evidence'])}/>
 {platforms.map(([id,name])=><Row key={id} title={name+' + Needs review'} detail="Review feature status" onClick={()=>apply({platform:id,filter:'Needs review'})}/>)}
 <Row title="By lifecycle" detail="Group by linked work" onClick={()=>apply({group:'stage'})}/>
 <Row title="By verification" detail="Review feature status" onClick={()=>apply({group:'status'})}/></div>
 <div className="wf-footer"><Button href={link('Quality','Health')}>Open issues</Button><Button kind="selected" onClick={()=>apply(initial)}>Clear filters</Button>
 <Button onClick={stage}>Stage</Button><Button onClick={sort}>Sort</Button></div></div>)
 const more=()=>open('More filters',<div className="wf-picker wf-wide">
 <div className="gw-bar"><Button onClick={role}>Role</Button><Button onClick={group}>Group by</Button><Button onClick={advanced}>Advanced ›</Button></div>
 <p>Choose a result or open Advanced for role, dependency or grouping options.</p>
 {[['Status','filter',['Needs review','Verified','In progress','Blocked']],['Platform','platform',platforms],
 ['Evidence','filter',['Unmapped code','Test gaps','No tests','No evidence','With evidence']],['Work and decisions','filter',['Planned work']],
 ['Sort by','sort',sorts]].map(([title,key,choices])=><div className="wf-rule" key={title}><span>{title}</span><div className="gw-bar">
 {choices.map(x=>{const [id,v]=Array.isArray(x)?x:[x,x];return <Button key={id} kind={query[key]===id?'selected':''} onClick={()=>apply({[key]:id})}>{v}　↗</Button>})}
 {key==='platform'&&!choices.length&&<Empty>No declared platforms</Empty>}
 {title==='Work and decisions'&&<Button href={link('Knowledge','Project Memory')}>Open decisions　↗</Button>}</div></div>)}
 <div className="wf-footer"><Button kind="primary" onClick={()=>apply(initial)}>Clear filters</Button><Button href={path('Dependencies')}>Dependencies</Button><Button href={path('Lifecycle')}>Lifecycle</Button></div></div>)
 const devices=()=>open('Features　/　Viewports',<div className="wf-picker"><p>Review the responsive layout at these viewport sizes.</p><div className="wf-device">
 {['Desktop','Tablet','Mobile'].map((v,i)=><div key={v}><div style={{aspectRatio:['1440/1024','820/1024','390/844'][i]}}/><b>{v}</b><small>{['1440 × 1024','820 × 1024','390 × 844'][i]}</small></div>)}</div>
 <div className="wf-footer"><Button onClick={close}>Return to Features</Button><Button href={link('Settings','Developer Tools')}>Developer Tools ↗</Button></div></div>)
 const handoff=()=>open('Feature handoff',<div className="wf-picker wf-wide"><p>Choose one feature to scope the review. No handoff is sent.</p>
 <div className="wf-options"><Records rows={[...byId.values()].map(f=>({...f,description:[f.id,f.outcome||f.description].filter(Boolean).join('　/　')}))}
 select={f=>open('Feature handoff',<div className="wf-picker"><h3>{label(f)}</h3><Details record={{feature:f.id,stage:f.stage,scope:f.scope,requirements:f.requirementIds,screens:f.screenIds,tests:f.caseIds,revision:data.project.revision}}/>
 <Row title="Open Passport" href={path('Passport',f.id)}/><Row title="Choose a feature" onClick={handoff}/></div>)}/></div>
 <div className="wf-footer"><Button href={link('Knowledge','Handoff')}>Project handoff</Button><Button href="?view=Integration&eng_tab=handoff">Context Builder</Button></div></div>)
 return {platform,stage,group,sort,more,advanced,devices,handoff,groups,sorts}
}
export function FeatureControls({ctx,change}){
 const {query,targets,actions,update}=ctx
 const {q,platform,stage,filter,sort,role}=query
 const sortLabel=actions.sorts.find(([k])=>k===sort)?.[1]
 return <><div className="gw-controls">
 <input aria-label="Search features" type="search" placeholder="Search by name or feature ID..." value={q} onChange={e=>change('q')(e.target.value)}/>
 {[[targets.get(platform)||platform||'All platforms',actions.platform],[stage||'All stages',actions.stage],[filter||'More filters',actions.more],[sortLabel,actions.sort]].map(([name,click],i)=>
 <Button key={i} aria-haspopup="dialog" onClick={click}><span>{name}</span></Button>)}</div>
 {role&&<div className="gw-bar wf-filter-bar"><Button onClick={()=>change('role')('')}>{role} ×</Button></div>}</>
}

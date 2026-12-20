import React from 'react'
import {link,label,labels} from './workspace-route.mjs'
import {useWorkspace,Panel,Button,Row,Details,Records,Empty,Meter,Icon} from './workspace-ui.jsx'
import {status,featureIcon,sections} from './workspace-features-model.mjs'

export function Badge({feature}){
 const value=status(feature)
 return <span className="gw-chip wf-status" data-value={value}>{value}</span>
}
const count=(n,noun)=>n+' '+noun+(n===1?'':'s')
const progress=f=>f.progress.percent==null?'Not assessed':f.progress.done+'/'+f.progress.total+' tasks'
export function Preview({f,ctx}){
 const {data}=useWorkspace(),{path,platforms}=ctx
 const valid=f.id&&!f.ambiguous
 const tasks=data.overview.tasks.filter(t=>f.taskIds.includes(t.id))
 const heading=f.description||label(f)||'Feature unavailable'
 const subtitle=[f.outcome,f.problem,f.scope,tasks[0]?.name].find(v=>v&&v!==heading)
 const actions=[
  ['Status',status(f),f.id,'Overview'],
  ['Scope',platforms(f)||'Not recorded',count(f.requirementIds.length,'requirement'),'Requirements'],
  ['Work',label(tasks[0])||'No related tasks',f.stage,'Delivery'],
  ['Tests',count(f.caseIds.length,'recorded case'),count(f.evidenceIds.length,'evidence record'),'Validation'],
  ['Source','Inspect impact','Relationship graph',null]]
 return <div className="wf-preview">
 <small className="wf-eyebrow">{[f.id,label(f),'Quick view'].filter(Boolean).join('　/　')}</small>
 <h2>{heading}</h2><p>{subtitle||'Review the recorded scope and evidence.'}</p>
 {!valid?<Empty>Cannot open a unique feature record. Check the feature ID in the source.</Empty>:<>
 {actions.map(([name,primary,extra,section])=><a key={name} href={section?path('Passport',f.id,section):link('Architecture','Impact',f.id)}>
 <b>{name}</b><span>{primary}</span><small>{extra}</small><Icon name="i" size={13}/></a>)}
 {f.progress.percent!=null&&<Meter percent={f.progress.percent}/>}
 <div className="gw-between"><b className="wf-eyebrow">Related views</b><small>{progress(f)}</small></div>
 <div className="wf-footer"><Button kind="primary" href={path('Passport',f.id)}>Open Passport　↗</Button>
 <Button href={path('Dependencies',f.id)}>Dependencies　↗</Button><Button href={path('Lifecycle',f.id)}>Lifecycle　↗</Button></div></>}
 </div>
}

function Engineering({f}){
 const {data}=useWorkspace(),{nodes,edges,duplicateIds}=data.architecture
 const duplicates=new Set(duplicateIds||[])
 const byId=new Map(nodes.filter(n=>!duplicates.has(n.id)).map(n=>[n.id,n]))
 const operations=f.endpointIds.filter(id=>byId.has(id))
 const first=operations[0]
 const related=first?edges.filter(e=>e.from===first&&byId.has(e.to)).map(e=>byId.get(e.to)):[]
 const entity=related.find(n=>['table','entity'].includes(n.kind))
 const service=related.find(n=>n.kind==='service')
 const product=link('Product','Users & Roles')
 const arch=(tab,id)=>link('Architecture',tab,id)
 const roles=data.product.roles.filter(r=>f.roleIds.includes(r.id))
 return <Panel title="Engineering" css="wf-engineering" action={<a href={arch(null,f.id)}>Relationship graph　↗</a>}>
 <p>Distinguish recorded links from candidates. Check the source before using a dependency as evidence.</p>
 <div className="wf-flow">{[['Feature',label(f),arch(null,f.id)],['Connection',label(byId.get(first)),arch('Backend',first)],
  ['Data / evidence',label(entity),arch('Database',entity?.id)]].map(([k,v,url])=>
  <a key={k} href={url} className="wf-node"><small>{k}</small>{v||'Not recorded'}</a>)}</div>
 <div className="wf-options">
 <Row title="Service" detail={label(service)||'No linked service'} href={arch('Backend',service?.id||first)}/>
 <Row title="Operation" detail={label(byId.get(first))||'No recorded operation'} href={arch('Backend',first)}/>
 <Row title="Data" detail={label(entity)||'No recorded entity'} href={arch('Database',entity?.id)}/>
 <Row title="Trace" detail="Follow implementation" href={arch('Full-stack',first||f.id)}/>
 <Row title="Access" detail={labels(roles)||'No recorded roles'} href={product}/>
 <Row title="Check" detail="Verify source links" href={link('Quality','Import & integrity')}/>
 </div>
 {operations.slice(1).map(id=><Row key={id} title={label(byId.get(id))} note={id} href={arch('Backend',id)}/>)}
 {!!(f.code.length||f.implementationIds.length||f.moduleIds.length)&&<Details record={{implementations:f.implementationIds,code:f.code,modules:f.moduleIds}}/>}
 <div className="wf-footer"><Button href={link('Features','Dependencies',f.id)}>Dependencies</Button>
 <Button href={arch('Impact',f.id)}>Impact analysis</Button><Button href={arch('Inventory',f.id)}>Inventory</Button></div></Panel>
}
function RecordSection({section,f,ctx,tasks}){
 const {data,open}=useWorkspace()
 const rows=(ids,source,href)=>ids.length?ids.map(id=>{
  const record=source.find(r=>r.id===id&&!r.ambiguous)
  return <Row key={id} title={record?.text||label(record)||id} note={record?id:null} href={record?href(id):null}/>
 }):<Empty/>
 const missing=data.features.unresolved.filter(r=>r.featureId===f.id)
 const evidence=link('Quality','Cases & evidence',null,{feature:f.id})
 const view={
  Requirements:()=> <><Panel title="Requirements">{rows(f.requirementIds,data.product.requirements,id=>link('Product','Requirements',id))}</Panel>
   <Panel title="Rules and criteria"><Details record={{rules:f.rules,goals:f.goalIds,roles:f.roleIds}}/>
   <Records rows={data.product.criteria.filter(c=>c.linked&&f.criterionIds.includes(c.id)).map(c=>({...c,name:c.text||c.name}))}/></Panel></>,
  Experience:()=> <><Panel title="Screens">{rows(f.screenIds,data.design.screens,id=>link('Design','Preview',id))}</Panel>
   <Panel title="Journey and prototype"><Details record={{assets:f.assetIds,users:f.users,scope:f.scope}}/>
   {f.screenIds.map(id=><Row key={id} title={id} note="Prototype" href={link('Design','Prototype',id)}/>)}</Panel></>,
  Engineering:()=> <Engineering f={f}/>,
  Delivery:()=> <><Panel title="Related work"><Records rows={tasks} select={t=>open(label(t),<Details record={t}/>)}/><Row title="Open roadmap" href="?development=roadmap"/></Panel>
   <Panel title="Readiness"><Details record={{stage:f.stage,progress:progress(f),...f.readiness,risks:f.risks}}/><Row title="Lifecycle" href={ctx.path('Lifecycle',f.id)}/></Panel></>,
  Validation:()=> <><Panel title="Tests and evidence" action={<a href={evidence}>Cases & evidence ↗</a>}>{rows(f.caseIds,data.quality.cases,id=>link('Quality','Cases & evidence',id,{feature:f.id}))}</Panel>
   <Panel title="Verification"><Details record={{verification:f.verification||'Not assessed',verified:f.verified,evidence:f.evidenceIds,runs:f.runIds}}/></Panel></>,
  History:()=> <><Panel title="Decisions and documents">{rows(f.decisionIds,data.product.decisions,id=>link('Knowledge','Project Memory',id))}
   {rows(f.documentIds,data.knowledge.documents,id=>link('Knowledge','Reader',id))}</Panel>
   <Panel title="History & releases"><Details record={{review:f.reviewStatus,stage:f.stage,risks:f.risks}}/><Row title="Release history" href={link('Releases','Versions')}/></Panel></>,
  Timeline:()=> <Panel title="Stage history"><Records rows={data.features.events.filter(e=>f.eventIds.includes(e.id)).map(e=>({...e,description:labels([e.at,e.fromStage,e.toStage])}))} select={e=>open(label(e),<Details record={e}/>)}/></Panel>
 }
 return <><div className="wf-duo">{view[section]()}</div>{!!missing.length&&<Panel title="Unresolved references"><Records rows={missing.map(x=>({name:x.id,description:x.field,status:x.reason}))}/></Panel>}</>
}
export function Passport({f,ctx}){
 const {data,params,open}=useWorkspace(),{path,byId,platforms}=ctx
 const chosen=params.get('section'),section=sections.includes(chosen)?chosen:sections[0]
 const href=s=>path('Passport',f.id,s)
 const back=()=>history.state?.workspace?history.back():ctx.go(section==='Overview'?path():href('Overview'))
 const tasks=data.overview.tasks.filter(t=>f.taskIds.includes(t.id))
 const cards=[
  ['Requirements',count(f.requirementIds.length,'requirement')+' · rules and criteria','Open requirements'],
  ['Experience',count(f.screenIds.length,'screen')+' · journey and prototype','Explore screens'],
  ['Engineering','Code, API, data and permissions','Inspect architecture'],
  ['Delivery',count(tasks.length,'task')+' · work and blockers','View progress'],
  ['Validation',count(f.caseIds.length,'recorded case')+' · '+count(f.evidenceIds.length,'evidence record'),'Check evidence'],
  ['History','Decisions, documents and versions','Review history']]
 return <div className="gw-stack wf-pass">
 <div role="navigation" aria-label="Passport sections" className="wf-sections"><small>Passport</small>{sections.map(s=><Button key={s} href={href(s)} aria-current={section===s?'page':undefined} kind={section===s?'selected':''}>{s}</Button>)}</div>
 <Panel css="wf-title"><div className="gw-between"><div className="gw-bar"><span className="gw-chip"><Icon name={featureIcon(f)} size={20}/></span>
 <div><h2>{label(f)}</h2><small>{[f.id,platforms(f)].filter(Boolean).join('　/　')}</small></div></div>
 <Button onClick={back}>‹　Back</Button><Badge feature={f}/><Button href={path()}>All features　↗</Button></div>
 <div className="gw-between"><span>{labels([f.description||f.outcome,f.requirementIds.length+' linked requirements'])}</span><a href={link('Architecture','Impact',f.id)}>Simulate impact　↗</a></div></Panel>
 {section!=='Overview'?<RecordSection {...{section,f,ctx,tasks}}/>:<>
 <div className="wf-summary">{[['Before',f.problem,link('Knowledge','Project Memory')],['Planned',f.outcome,path('Lifecycle',f.id)],['Actual',f.description,href('Engineering')]].map(([k,v,url])=><a key={k} href={url}><b className="wf-eyebrow">{k}</b><p>{v||'Not recorded'}</p>
 {k==='Actual'&&<span>See implementation evidence.</span>}</a>)}</div>
 <Panel title="Feature record" css="wf-record" action={<button className="wf-link" onClick={()=>open('Quick view',<Preview f={f} ctx={ctx}/>)}>Quick view　↗</button>}>
 <div className="wf-cards">{cards.map(([s,detail,action])=><a key={s} href={href(s)}><span>{s==='History'?'History & releases':s}<Icon name="i" size={14}/></span><small>{detail}</small><b>{action}</b></a>)}</div></Panel>
 <div className="wf-duo"><Panel title="Dependencies" action={<a href={path('Dependencies',f.id)}>View map　↗</a>}>
 {f.dependsOn.map(id=><Row key={id} title="Depends on" note={label(byId.get(id))||id} href={path('Passport',id)}/>)}
 {f.consumers.map(id=><Row key={id} title="Used by" note={label(byId.get(id))||id} href={path('Passport',id)}/>)}
 {f.endpointIds.map(id=><Row key={id} title="Depends on" note={label(data.architecture.nodes.find(n=>n.id===id))||id} href={link('Architecture','Backend',id)}/>)}
 {!f.dependsOn.length&&!f.consumers.length&&!f.endpointIds.length&&<Empty/>}</Panel>
 <Panel title="Related work" action={<a href={path('Lifecycle',f.id)}>Lifecycle　↗</a>}>
 {tasks.length?<Row title={label(tasks[0])} detail={labels([tasks[0].status,progress(f)])} href={href('Delivery')}/>:<Empty>No related tasks</Empty>}
 <div className="gw-bar"><a href={href('Requirements')}>Requirements & rules　↗</a><a href={href('Validation')}>Feature readiness　↗</a></div></Panel></div></>}
 </div>
}

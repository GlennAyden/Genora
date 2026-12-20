import React,{useState} from 'react'
import {link,label,labels,matches,unique} from './workspace-route.mjs'
import {Panel,Row,Records,Details,Empty,Pager,Button,Select,useWorkspace,Metrics,PageHead} from './workspace-ui.jsx'
import {Trace} from './workspace-product-sections.jsx'
import {relatedScreens} from './workspace-product-model.mjs'

const size=25
const path=(id,state)=>link('Product','Requirements',id,state)
const parts=['Overview','Business rules','Acceptance criteria','Experience','Engineering','Validation','History']
const proof=checks=>!checks.length?'No criteria':checks.every(c=>c.verified===true)?'Verified':checks.every(c=>!c.caseIds.length)?'Test needed':checks.some(c=>!c.caseIds.length)?'Partial':'Review'
function Detail({row,rows,state,quick}){
 const {data,open,params}=useWorkspace(),p=data.product
 const active=parts.includes(params.get('section'))?params.get('section'):parts[0]
 const back=path(null,state)
 if(!row)return <Panel title="Requirement unavailable"><Button href={back}>All requirements</Button></Panel>
 const {r,checks,feature,roles,targets,status}=row
 const section=part=>path(r.id,{...state,section:part})
 const at=rows.indexOf(row),next=at<0?null:rows[at+1]
 const goal=data.product.goals.find(g=>feature?.goalIds.includes(g.id))
 const tasks=data.overview.tasks.filter(t=>feature?.taskIds.includes(t.id))
 const screens=relatedScreens(data.design.screens,r,feature)
 const endpoints=data.architecture.endpoints.filter(e=>feature?.endpointIds.includes(e.id))
 const work=()=>open('Related work',<Records rows={tasks}/>)
 const cases=link('Quality','Cases & evidence',null,{feature:feature?.id})
 const coverage=link('Quality','Coverage',null,{feature:feature?.id})
 const evidence=<Panel title={active==='Overview'?'Evidence by target':'Acceptance criteria'}>
 <div className="wp-evidence">{checks.map(c=><button key={c.id} className="gw-panel" onClick={()=>open(c.id,<><p>{c.text}</p><Details record={{status:proof([c]),requirement:r.id}}/>{c.caseIds.map(id=><Row key={id} title={id} href={link('Quality','Cases & evidence',id)}/>)}<Row title="Coverage" href={coverage}/></>)}><b>{c.id}</b><span>{c.text||label(c)}<small>{labels([proof([c]),...c.caseIds])}</small></span></button>)}</div>
 {!checks.length&&<Empty>No criteria mapped</Empty>}</Panel>
 const trace=<Panel title="Traceability" css="wp-path"><Trace items={[
 ['Goal',label(goal),link('Product','Goals & Metrics'),'Product outcome'],['Requirement',r.id,section('Business rules'),roles],['Feature',label(feature),feature?link('Features','Passport',feature.id):link('Features'),'Open Passport'],['Delivery',label(tasks[0]),work,'Review work']
 ]}/><div className="wp-tiles">{[['Design',labels(screens),'Experience'],['Engineering',labels(endpoints),'Engineering'],['Validation',checks.length+' criteria · '+status,'Validation']].map(([name,desc,part])=><Row key={name} title={name} detail={desc||'Not mapped'} href={section(part)}/>)}</div></Panel>
 const mapped=(title,items,href)=> <Panel title={title}><Records rows={items} select={x=>open(label(x),<><Details record={x}/>{x.history?.length>0&&x.history.map((change,i)=><Details key={i} record={change}/>)}<Row title="Open record" href={href(x)}/></>)}/></Panel>
 const history=p.decisions.filter(d=>d.affectedIds.includes(r.id)||feature&&d.affectedIds.includes(feature.id))
 return <div className="wp-sections">
 <div className="gw-head"><div><b className="gw-note">Product　/　Requirements　/　{r.id}</b><h1>{r.name&&r.name!==r.id?r.name:r.text||r.id}</h1></div>
 <div className="gw-bar"><Button href={back}>‹　Back</Button><Button href={back}>All requirements</Button><Button kind="selected" onClick={()=>quick(row,'Handoff')}>Handoff</Button></div></div>
 <div className="wp-nav" role="navigation" aria-label="Requirement sections">{parts.map(t=><Button key={t} aria-current={t===active?'page':undefined} kind={t===active?'selected':''} href={section(t)}>{t}</Button>)}</div>
 <Panel><div className="gw-between"><span className="gw-chip">{status}</span>{labels([roles,targets,r.priority||'Priority not set'])}<Button onClick={()=>quick(row)}>Quick view</Button></div><p>{r.text||label(r)}</p></Panel>
 {active==='Overview'?<>{trace}{evidence}</>:active==='Business rules'?<Panel title={active}><p>{feature?.rules||'No rules recorded'}</p><Row href={link('Product','Users & Roles')} title="Permission matrix"/></Panel>:
 active==='Experience'?mapped(active,screens,s=>link('Design','Preview',s.id)):active==='Engineering'?mapped(active,endpoints,e=>link('Architecture','Backend',e.id)):active==='History'?mapped(active,history,d=>link('Knowledge','Project Memory',d.id)):evidence}
 <div className="gw-between"><Button href={back}>‹ Requirements</Button><Button href={cases}>Cases & evidence</Button><Button onClick={work}>Related work</Button>
 <Button onClick={()=>open('Traceability',trace)}>Traceability</Button>{next?.r.id&&!next.r.ambiguous&&<Button href={path(next.r.id,state)}>{next.r.id}　›</Button>}</div></div>
}
export function Requirements({tabs}){
 const {data,params,item,open,close}=useWorkspace(),p=data.product
 const [state,set]=useState(()=>Object.fromEntries([...params].filter(([k])=>k.startsWith('rq_'))))
 const change=fields=>{
  const next={...state,rq_start:0,...fields}
  set(next)
  history.replaceState(history.state,'',path(null,next))
 }
 const reset=()=>{set({});history.replaceState(history.state,'',path())}
 const criteria=new Map(p.criteria.filter(c=>c.linked).map(c=>[c.id,c]))
 const features=new Map(data.features.items.filter(f=>!f.ambiguous&&f.id).map(f=>[f.id,f]))
 const roles=new Map(p.roles.map(x=>[x.id,x.name]))
 const targets=new Map(data.project.targets.map(t=>[t.id,label(t)]))
 const all=p.requirements.map(r=>{
  const feature=r.linked?features.get(r.featureId):null,checks=r.criterionIds.map(id=>criteria.get(id)).filter(Boolean)
  const targetIds=r.targetIds.length?r.targetIds:feature?.targetIds||[]
  return {r,feature,checks,targetIds,status:!r.linked?'Unmapped':proof(checks),roles:labels(r.roleIds.map(id=>roles.get(id)||id)),targets:targetIds.map(id=>targets.get(id)||id).join(' + ')}
 })
 const {rq_q:q='',rq_role,rq_feature,rq_target,rq_status,rq_mapping,rq_sort,rq_priority,rq_group}=state
 const gapIds=new Set(p.unmappedCriteriaIds)
 const rows=all.filter(({r,feature,checks,targetIds,status})=>{
  if(rq_mapping==='linked'&&!r.linked||rq_mapping==='missing'&&r.linked||rq_mapping==='gaps'&&!checks.some(c=>gapIds.has(c.id)))return false
  if(rq_role&&!r.roleIds.includes(rq_role)||rq_target&&!targetIds.includes(rq_target)||rq_feature&&feature?.id!==rq_feature||rq_status&&rq_status!==status||rq_priority&&rq_priority!==(r.priority||'Not set'))return false
  return !q||matches(q,r,r.id,r.text,feature,r.featureId)||checks.some(c=>matches(q,c.id,c.text,...c.caseIds))
 })
 const group=x=>rq_group==='Feature'?label(x.feature)||'Unmapped':rq_group==='Evidence'?x.status:''
 if(rq_sort||rq_group)rows.sort((a,b)=>group(a).localeCompare(group(b))||(rq_sort?(rq_sort==='Name'?label(a.r).localeCompare(label(b.r)):String(a.r.id).localeCompare(b.r.id,undefined,{numeric:true})*(rq_sort==='Newest ID'?-1:1)):0))
 function quick({r,roles,targets,status,feature},title='Quick view'){
  open(title,<><h3>{r.text||label(r)}</h3><Details record={{id:r.id,roles,targets,status,priority:r.priority}}/>
   {feature&&<Row title="Feature Passport" note={feature.id} href={link('Features','Passport',feature.id)}/>}
   {r.id&&!r.ambiguous&&<Row title="Requirement detail" href={path(r.id,state)}/>}</>)
 }
 if(item)return <Detail row={all.find(x=>x.r.id===item&&!x.r.ambiguous)} {...{rows,state,quick}}/>
 const filters=[['Priority','rq_priority',unique(all.map(x=>x.r.priority||'Not set'))],['Mapping','rq_mapping',[['linked','Linked'],['missing','Unmapped'],['gaps','Test gaps']]],['Sort','rq_sort',['ID','Newest ID','Name']],['Group by','rq_group',['Feature','Evidence']]]
 const actions=<><div className="gw-bar wp-filter">{filters.map(([name,key,options])=><Select key={key} label={name} options={[[ '',name],...options]} value={state[key]||''} onChange={value=>change({[key]:value})}/>)}
 <Button onClick={()=>open('Filters',<><Details record={state}/><Button onClick={()=>{reset();close()}}>Reset</Button></>)}>Filters</Button></div>
 <Button onClick={()=>open('Handoff',<Details record={{project:data.project.title,requirements:rows.length,revision:data.project.revision}}/>)}>Handoff　↗</Button><Button href={link('Quality','Review')}>Review　↗</Button></>
 const mapped=all.filter(x=>x.r.linked).length
 const gaps=p.unmappedCriteria,unavailable=['pending','unavailable'].includes(p.availability.requirements)
 const offset=Number(state.rq_start),start=Number.isSafeInteger(offset)&&offset>0&&offset<rows.length?offset:0
 const orphans=p.criteria.filter(c=>!c.linked)
 return <><PageHead {...{tabs,active:tabs[3],actions}}/><div className="wp-sections">
 <Metrics items={[[unavailable?null:all.length,'Requirements','All work items',reset],[unavailable?null:mapped,'Mapped',unavailable?'Mapping unavailable':all.length-mapped+' without a feature',()=>change({rq_mapping:'linked'})],[gaps,'Criteria gaps',gaps==null?'Coverage unavailable':'Tests needed',gaps==null?link('Quality','Import & integrity'):()=>change({rq_mapping:'gaps'})],[data.overview.snapshot.tests,'Test cases','Cases & evidence',link('Quality','Cases & evidence')]]}/>
 <div className="gw-controls"><input type="search" aria-label="Search requirements" placeholder="Search requirements, criteria or IDs…" value={q} onChange={e=>change({rq_q:e.target.value})}/>
 {['All roles','All features','All platforms','All statuses'].map((name,i)=>{
 const key=['rq_role','rq_feature','rq_target','rq_status'][i]
 const opts=[roles,new Map([...features].map(([k,v])=>[k,label(v)])),targets][i]
 return <Select key={key} label={name} options={[['',name],...(opts?[...opts].filter(x=>x[0]):unique(all.map(x=>x.status)))]} value={state[key]||''} onChange={value=>change({[key]:value})}/>
 })}</div>
 <Panel css="wp-table"><div className="wp-req wp-labels">{['ID','Requirement','Role','Feature','Target','Priority','Evidence','Preview'].map(x=><span key={x}>{x}</span>)}</div>
 {rows.slice(start,start+size).map((x,i)=>{
 const {r,feature,roles,targets,status}=x
 const jump=r.id&&!r.ambiguous,T=jump?'a':'button'
 return <React.Fragment key={i}>{rq_group&&(!i||group(rows[start+i-1])!==group(x))&&<h3>{group(x)}</h3>}
 <div className="wp-req"><T href={jump?path(r.id,state):undefined} onClick={!jump?()=>quick(x):undefined}><span>{r.id}</span><span>{r.name&&r.name!==r.id?r.name:r.text||label(r)}</span>
 <span>{roles||'—'}</span><span>{label(feature)||'Unmapped'}</span><span>{targets||'—'}</span><span>{r.priority||'Not set'}</span><span className="gw-chip" data-evidence={status}>{status}</span></T>
 <button className="gw-chip" onClick={()=>quick(x)}>Quick view</button></div></React.Fragment>
 })}
 {!rows.length&&<><Empty state={p.availability.requirements}>{all.length?'No matching requirements':null}</Empty><Button onClick={reset}>Reset</Button></>}
 <Pager start={start} size={size} total={rows.length} set={n=>change({rq_start:n})}/></Panel>
 {orphans.length>0&&<Panel title="Criteria without a mapped requirement"><Records rows={orphans.map(c=>({...c,name:c.text||c.id}))} select={c=>open(c.id,<Details record={c}/>)}/></Panel>}
 <div className="gw-between"><a href={link('Design','Screens')}>Screen inventory　↗</a><a href={link('Features','Suggested mappings')}>Suggested mappings　↗</a><button className="wp-link" onClick={()=>change({rq_mapping:'gaps'})}>Traceability gaps　↗</button><a href={link('Quality','Coverage')}>Coverage matrix　↗</a></div></div></>
}

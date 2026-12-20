import React from 'react'
import {Panel,Row,Button,Details,Records,Empty,useWorkspace} from './workspace-ui.jsx'
import {label,labels,link} from './workspace-route.mjs'
import {measurement} from './workspace-product-model.mjs'

const req=id=>link('Product','Requirements',id)
const quality=link('Quality','Validation')
const roleLink=link('Product','Users & Roles')
const access=link('Operations','Security',null,{section:'Access control'})
const history=link('Knowledge','Project Memory')
export function Trace({items}){
 return <div className="wp-trace">{items.map(([key,title,action,note])=>{
 const attrs=typeof action==='function'?{onClick:action}:{href:action}
 return <Button key={key} {...attrs}><span><b className="gw-note">{key}</b><strong>{title||'Not mapped'}</strong>{note&&<small>{note}</small>}</span></Button>
 })}</div>
}
function goalSource(g,data){
 const feature=g?.id&&data.features.items.find(f=>f.goalIds.includes(g.id)&&!f.ambiguous)
 const row=feature&&data.product.requirements.find(r=>r.linked&&r.featureId===feature.id)
 return {feature,row}
}
function Goal({g}){
 const {data}=useWorkspace(),{feature,row}=goalSource(g,data)
 return <><Details record={{goal:g.id,metric:g.metric,unit:g.unit,baseline:measurement(g.baseline,g.unit,'Not set'),target:measurement(g.target,g.unit,'Not set'),actual:measurement(g.current,g.unit),method:g.method}}/>
 {feature&&<Row title={label(feature)} href={link('Features','Passport',feature.id)}/>}
 <Row title="Acceptance criteria" href={req(row?.id)}/><Row title="Final validation" href={quality}/></>
}
export function Goals({p}){
 const {data,open}=useWorkspace(),first=p.goals[0],{feature,row}=goalSource(first,data)
 const inspect=g=>open(label(g),<Goal g={g}/>)
 const work=data.overview.tasks.filter(t=>feature?.taskIds.includes(t.id))
 return <div className="wp-sections"><Panel css="wp-lead"><div><b className="gw-note">Vision</b><h2>{p.outcome||p.description||'Not recorded'}</h2>
 <p>{p.goals.some(g=>g.current!=null)?'Actual values reflect the recorded measurements.':'No actual measurement has been recorded.'}</p></div>
 <div><a href={history}>Goal history　↗</a>{first&&<Button kind="selected" onClick={()=>inspect(first)}>See first example</Button>}</div></Panel>
 <div className="wp-tiles">{p.goals.map((g,i)=><button key={i} className="gw-panel wp-tile wp-goal" onClick={()=>inspect(g)}>
 <b className="gw-note">{g.id}　/　{g.status||'Proposed'}</b><h2>{label(g)}</h2><p>{g.description||g.metric}</p>
 <strong>{measurement(g.target,g.unit,'Not set')}</strong><small>{g.description?g.metric:'Target'}</small><span>{measurement(g.current,g.unit)} <i>›</i></span></button>)}</div>
 <Panel css="wp-plan" title="Measurement plan" action={<a href={quality}>Final validation　↗</a>}>
 <div className="wp-scroll"><table><thead><tr>{['Metric','Baseline','Actual','Measurement method','Evidence'].map(k=><th key={k}>{k}</th>)}</tr></thead>
 <tbody>{p.goals.map((g,i)=><tr key={i}><td>{label(g)||g.metric}</td><td>{measurement(g.baseline,g.unit,'Not set')}</td><td>{measurement(g.current,g.unit)}</td><td>{g.method||'Not recorded'}</td><td><button className="wp-link" onClick={()=>inspect(g)}>View plan　↗</button></td></tr>)}</tbody></table></div>
 {!first&&<Empty state={p.availability.goals}/>}</Panel>
 {first&&<Panel title="Trace a goal" action={<a href={req(row?.id)}>See criteria　↗</a>}><Trace items={[
 ['Goal',label(first),()=>inspect(first)],['Requirement',row?.id,req(row?.id)],['Feature',label(feature),feature?link('Features','Passport',feature.id):link('Features')],
 ['Work',label(work[0]),()=>open('Related work',<Records rows={work}/>)],['Validation','Test evidence',link('Quality','Cases & evidence',null,{feature:feature?.id})],['Result',measurement(first.current,first.unit),()=>inspect(first)]
 ]}/></Panel>}</div>
}
export function Roles({p}){
 const {data,open}=useWorkspace()
 const controls=data.operations.controls.filter(x=>x.area==='access')
 const screens=r=>data.design.screens.filter(s=>s.id&&!s.ambiguous&&(r.id?s.roleIds.includes(r.id):s.roles.includes(r.name)))
 function select(r){
  const linked=screens(r)
  open(label(r),<><Details record={r}/><h3>Related screens</h3>{linked.map(s=><Row key={s.id} title={label(s)} href={link('Design','Preview',s.id)}/>)}{!linked.length&&<Empty/>}<Row title="Access control" href={access}/></>)
 }
 const first=p.roles[0],journey=first?screens(first):[]
 const rules=new Map()
 for(const entry of p.permissions||[]){
  const key=entry.actionId||entry.action
  if(!rules.has(key))rules.set(key,{action:entry.action,roles:new Map()})
  rules.get(key).roles.set(entry.roleId,entry)
 }
 const permissions=rules.size?[...rules.values()]:controls
 const services=()=>open('Service access',<><Records rows={data.architecture.endpoints}/><Row href={link('Architecture','Backend')} title="API & contracts"/></>)
 return <div className="wp-sections">
 <div className="wp-tiles wp-roles">{p.roles.map((r,i)=><button className="gw-panel wp-tile" key={i} onClick={()=>select(r)}><h2>{label(r)}<i aria-hidden="true">›</i></h2><p>{r.description||labels(screens(r))||'No screens mapped'}</p><small>{r.access||'Access unspecified'}</small><span>Open access details</span></button>)}</div>
 {!first&&<Empty state={p.availability.roles}/>}
 <Panel title="Permission matrix" css="wp-permissions" action={<button className="wp-link" onClick={services}>Service actor · API　↗</button>}>
 <p>Unspecified means no explicit rule is recorded for that action.</p>
 <div className="wp-scroll"><table><thead><tr><th>Action</th>{p.roles.map((r,i)=><th key={i}>{label(r)}</th>)}<th>Related evidence</th></tr></thead>
 <tbody>{permissions.map((a,i)=><tr key={i}><td>{a.action||label(a)}</td>{p.roles.map((r,j)=>{
  const rule=r.id&&a.roles?.get(r.id),value=rule?.allowed===true?'Allowed':rule?.allowed===false?'Restricted':'Unspecified'
  return <td key={j}><button className="gw-chip" data-permission={value} onClick={()=>open(label(r),<><Details record={{action:a.action||label(a),permission:value,reason:rule?.reason||a.reason}}/><Row title="Access control" href={access}/></>)}>●　{value}</button></td>
 })}<td><a href={access}>Access review　↗</a></td></tr>)}</tbody></table></div>
 {!permissions.length&&<Empty>No permission rules recorded</Empty>}</Panel>
 <Panel title={(label(first)||'User')+' journey'} action={<a href={link('Design','Canvas')}>Open user flow　↗</a>}>
 {journey.length?<Trace items={journey.map((s,i)=>[String(i+1).padStart(2,'0'),label(s),link('Design','Preview',s.id)])}/>:<Empty/>}</Panel>
 <Panel title="Service" action={<button className="wp-link" onClick={services}>Service access　↗</button>}><p>{labels(data.architecture.services)||'No service records'}</p></Panel></div>
}
export function Scope({p,section}){
 const {data,open}=useWorkspace()
 const features=data.features.items
 const constraints=()=>open('Constraints',<Records rows={p.constraints} select={r=>open(label(r),<Details record={r}/>)}/>)
 const risks=()=>open('Risks & impact',<><Records rows={features.filter(f=>f.risks).map(f=>({...f,description:f.risks}))}/><Row title="Review impact" href={link('Architecture','Impact')}/></>)
 const decisions=()=>open('Decision history',<><Records rows={p.decisions} select={d=>open(label(d),<Details record={d}/>)}/><Row title="Project Memory" href={history}/></>)
 const cards=[
 ['In scope',labels(p.inScope)||p.scope,'View features',link('Features')],
 ['Out of scope',labels(p.outOfScope)||'No exclusions are recorded.','Review proposal',constraints],
 ['Non-goals',labels(p.nonGoals)||'No explicit non-goals are recorded.','Open decisions',decisions],
 ['Business rules',labels(features.map(f=>f.rules)),'Review access',roleLink],
 ['Technical constraints',labels(p.constraints),'View API contract',link('Architecture','Backend')],
 ['Assumptions',labels(p.constraints.filter(r=>r.kind==='assumption')),'Review assumptions',constraints],
 ['Dependencies',labels(features.filter(f=>f.dependsOn.length)),'Simulate impact',link('Architecture','Impact')],
 ['Privacy & compliance',labels(data.operations.controls.filter(x=>x.area==='privacy'||x.area==='compliance')),'Inspect security',link('Operations','Security',null,{section:'Privacy'})],
 ['Risks',labels(features.map(f=>f.risks)),'Review gaps',risks]
 ]
 return <div className="wp-sections">
 <Panel css="wp-lead"><div><b className="gw-note">Delivery targets</b><h2>{labels(data.project.targets)||p.scope||'Not recorded'}</h2><p>{labels(p.inScope)||p.scope}</p></div><button className="wp-link" onClick={decisions}>Check scope changes　↗</button></Panel>
 <div className="wp-tiles wp-scope">{cards.map(([title,body,cta,action])=>{
 const T=typeof action==='string'?'a':'button'
 return <T key={title} className="gw-panel wp-tile" {...(T==='a'?{href:action}:{onClick:action})}><h2>{title}</h2><p>{body||'Not recorded'}</p><span>{cta}<i aria-hidden="true">›</i></span></T>
 })}</div>
 <Panel title="Related decisions" action={<div className="gw-bar"><Button onClick={decisions}>Decision history　↗</Button><Button kind="primary" onClick={risks}>Review impact　↗</Button></div>}><p>Trace a change to its original request, constraints and acceptance criteria.</p></Panel>
 </div>
}

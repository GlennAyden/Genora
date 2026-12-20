import React from 'react'
import {useWorkspace,Button,PageHead,Panel,Row,Records,Details,Metrics,Empty,Icon} from './workspace-ui.jsx'
import {link,label,labels} from './workspace-route.mjs'
import {safeText} from './workspace-data-shared.mjs'
import {Goals,Roles,Scope} from './workspace-product-sections.jsx'
import {Requirements} from './workspace-product-requirements.jsx'

const tabs=['Brief','Goals & Metrics','Users & Roles','Requirements','Scope & Constraints']
const path=(i,item)=>link('Product',tabs[i],item)
const count=(state,n)=>['pending','unavailable'].includes(state)?null:n
function Attention(){
 const {open,data,go}=useWorkspace(),p=data.product
 const missing=p.unmappedCriteria
 const unmapped=p.requirements.filter(r=>!r.linked)
 const rows=[]
 if(missing==null)rows.push({title:'Acceptance coverage unavailable',detail:'Check criterion and test records',href:link('Quality','Import & integrity')})
 else if(missing)rows.push({title:missing+(missing===1?' criterion needs tests':' criteria need tests'),detail:'Coverage across '+p.requirements.length+' requirements',href:link('Quality','Coverage')})
 for(const r of unmapped)rows.push({title:r.text||label(r),detail:r.ambiguous?'Check requirement ID':'Requirement without a feature',href:path(3,r.ambiguous?null:r.id)})
 for(const row of p.attention||[])rows.push({title:row.title,detail:row.action||row.detail,href:row.href?.startsWith('?view=')?row.href:path(3)})
 for(const field of p.missing)rows.push({title:field,detail:'Not recorded',href:path(field==='Target users'?2:4)})
 return <Panel css="wp-attention" title="Needs attention" action={<button className="wp-link" onClick={()=>open('Product gaps',<Records rows={rows} select={r=>go(r.href)}/>)}>View gaps　↗</button>}>
 {rows.slice(0,2).map((r,i)=><Row key={i} {...r}/>)}{!rows.length&&<Empty state={p.state}>No recorded gaps</Empty>}</Panel>
}
function Brief(){
 const {data,model,open}=useWorkspace(),{project,product:p,features}=data
 const fields=Object.fromEntries(p.fields.map(f=>[f.label,f.values.join(', ')]))
 const source=p.documents.find(d=>d.url)
 const chosen=data.knowledge?.documents?.find(d=>!d.ambiguous&&d.url&&d.url===source?.url)||data.knowledge?.documents?.find(d=>!d.ambiguous&&d.path==='product.md')
 const doc=chosen?.id?link('Knowledge','Reader',chosen.id):source?.url||link('Knowledge'),n=p.requirements.filter(r=>r.linked).length
 const focus=p.requirements.find(r=>r.id===model.productRequirementId&&!r.ambiguous)||(p.requirements.length===1?p.requirements[0]:null)
 const feature=features.items.find(f=>f.id===(model.productFeatureId||focus?.featureId)&&!f.ambiguous)||(features.items.length===1?features.items[0]:null)
 const target=project.targets.map(label).join(' + ')||project.capabilities.join(' + ')||project.title
 const outcome=p.outcome||fields['Expected outcomes']
 const scope=labels(p.inScope)||fields['In scope']
 const gaps=p.availability
 return <div className="gw-stack wp-brief">
 <a className="gw-panel wp-definition" href={doc}><div><b className="gw-note">Product definition　 /　 {target}</b>
 <h2>{safeText(model.productHeadline)||p.outcome||project.title||'Product'}</h2><p>{safeText(model.productDescription)||p.description||p.scope}</p></div>
 <div className="wp-source"><small>Source　 /　 {chosen?.path||'Product.md'}</small><h3>Read product brief　↗</h3><small>Open in Knowledge</small></div></a>
 <Metrics items={[[count(gaps.goals,p.goals.length),'Goals','Proposed targets',path(1)],[count(gaps.roles,p.roles.length),'User roles','Project roles',path(2)],[count(gaps.requirements,p.requirements.length),'Requirements',n+' linked to features',path(3)],[count(features.availability.items,features.items.length),'Features','View feature list',link('Features')]]}/>
 <div className="gw-cols"><div className="gw-stack">
 <Panel css="wp-problem">{[['Problem',p.problem||fields.Problem,'View requirement',path(3,focus?.id)],['Solution',p.solution,'View feature',feature?.id?link('Features','Passport',feature.id):link('Features')]].map(([k,v,action,href])=><div key={k}><b className="gw-note">{k}</b><p>{v||'Not recorded'}</p><a href={href}>{action}　↗</a></div>)}</Panel>
 <button className="gw-panel gw-tint wp-call" onClick={()=>open('Expected outcome',<><p>{outcome||'Not recorded'}</p><Row title="Goals & Metrics" href={path(1)}/></>)}><span><small>OUTCOME</small><strong>{outcome||'Not recorded'}</strong></span>↗</button>
 <Panel title="Product context" css="wp-context">{[['Target users',fields['Target users'],'users',2],['Success metrics',p.goals.map(g=>g.metric).filter(Boolean).join(', '),'goal',1],['Scope and constraints',scope,'scope',4]].map(([k,v,icon,i])=><Row key={k} title={k} icon={icon} note={v||'—'} href={path(i)}/>)}</Panel></div>
 <div className="gw-stack"><Attention/>
 <Panel title="Source documents" action={<a href={link('Knowledge')}>Library　↗</a>}><Row title="Product brief" detail="Objectives and requirements" href={doc}/><Row title="Decisions and constraints" detail="History and supporting context" href={path(4)}/></Panel>
 <button className="gw-panel gw-tint wp-call" onClick={()=>open('Open developments',<><Records rows={data.overview.changes}/><Row href="?view=Changes" title="All developments"/></>)}><span><strong>Open developments</strong><small>Follow product work from discovery to validation.</small></span><Icon name="i" size={14}/></button></div></div>
 {model.demo===true&&<small className="wp-demo">Demo project　 /　 No measurement or approval is implied.</small>}</div>
}
export default function Product(){
 const {data,model,tab,open}=useWorkspace(),p=data.product
 const active=tabs.includes(tab)?tab:tabs[0]
 const inspect=r=>open(label(r),<><Details record={r}/>{r.history?.length>0&&<Records rows={r.history}/>}</>)
 const journey=safeText(model.journeyLabel)||'User journey'
 const actionPane=(name,rows)=>open(name,<Records rows={rows} select={inspect}/>)
 const custom=active===tabs[1]?<><Button onClick={()=>actionPane('Measurement examples',p.goals)}>Measurement examples</Button><Button onClick={()=>actionPane('Metric sources',p.documents)}>Metric sources</Button></>:active===tabs[2]?<><Button onClick={()=>actionPane('Service access',data.architecture.endpoints)}>Service access</Button><Button kind="selected" onClick={()=>actionPane('Journeys by role',data.design.flows)}>Journeys by role</Button></>:active===tabs[4]?<div className="gw-bar wp-scope-actions"><Button kind="selected" onClick={()=>open('Scope',<Details record={{scope:p.scope,inScope:p.inScope,outOfScope:p.outOfScope}}/>)}>Scope</Button><Button onClick={()=>actionPane('Constraints',p.constraints)}>Constraints</Button><Button href={link('Architecture','Impact')}>Risks & impact</Button></div>:null
 const actions=<>{custom||<><Button onClick={()=>open('Product readiness',<><Details record={p.availability}/><Records rows={p.missing}/><Row title="Review" href={link('Quality','Review')}/></>)}>Product readiness</Button>
 <Button kind="selected" onClick={()=>open(journey,<><Records rows={data.design.flows} select={inspect}/><Row href={link('Design','Canvas')} title="User journeys"/></>)}>{journey}</Button></>}
 <Button onClick={()=>open('Product handoff',<><Details record={{project:data.project.title,revision:data.project.revision,section:active,scope:p.scope,missing:p.missing}}/><Row href="?view=Integration&eng_tab=handoff" title="Handoff"/></>)}>Handoff <span>↗</span></Button>
 <Button href={link('Quality','Review')}>Review <span>↗</span></Button></>
 const Content=[Brief,Goals,Roles,Requirements,Scope][tabs.indexOf(active)]
 const tools=<>{active===tabs[4]&&<Button onClick={()=>actionPane('Compare scope',p.decisions)}>Compare scope</Button>}<Button onClick={()=>open('Devices',<><Records rows={data.project.targets} select={inspect}/><Row title="Screen inventory" href={link('Design','Screens')}/></>)}>Devices</Button></>
 return active===tabs[3]?<Requirements tabs={tabs}/>:<><PageHead {...{tabs,active,actions,tools}}/><Content {...{p,inspect}}/></>
}

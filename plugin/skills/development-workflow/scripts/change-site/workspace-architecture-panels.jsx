import React,{useState} from 'react'
import {Button,Panel,Empty,Details,Records,Row,Pager,useWorkspace} from './workspace-ui.jsx'
import {label,labels,link,matches} from './workspace-route.mjs'
import {integrationLink} from './engineering-route.mjs'
import {neighbors,relationLabel} from './workspace-architecture-graph.mjs'

export function Inventory({rows,select,title='Inventory',kind='',state}){
 const [q,set]=useState(''),[offset,jump]=useState(0)
 const found=rows.filter(r=>(!kind||r.kind===kind)&&matches(q,r.title,r.id,r.kind,r.caption,r.origin,r.source,r.code))
 const start=offset<found.length?offset:0
 return <div className="gw-stack am-inventory">
 <input autoFocus={title==='Find object'} type="search" placeholder="Find object or ID…" aria-label="Search objects" value={q} onChange={e=>{set(e.target.value);jump(0)}}/>
 <div className="gw-between"><h3>{title}</h3><small>{found.length} objects</small></div>
 <div>{found.slice(start,start+25).map(r=><Row key={r.id} title={r.title} detail={labels([r.kind,r.id,r.origin])} note={label(r.confidence)} onClick={()=>select(r)}/>)}
 {!found.length&&<Empty state={state}>{q?'No matching objects':null}</Empty>}</div>
 <Pager start={start} set={jump} size={25} total={found.length}/></div>
}
export function Connections({edges,index,select,selected}){
 const [q,set]=useState(''),[offset,jump]=useState(0)
 const rows=edges.filter(e=>!q||matches(q,e.from,e.to,e.kind,e.label,index.nodes.get(e.from)?.title,index.nodes.get(e.to)?.title))
 const start=offset<rows.length?offset:0
 return <div className="gw-stack">
 <input aria-label="Search connections" type="search" placeholder="Search connections…" value={q} onChange={e=>{set(e.target.value);jump(0)}}/>
 <div>{rows.slice(start,start+25).map((e,i)=>{
  const from=index.nodes.get(e.from),to=index.nodes.get(e.to)
  const next=selected===e.to?from:to
  return <Row key={i} title={(from?.title||e.from)+(e.directed===false?' ↔ ':' → ')+(to?.title||e.to)}
   detail={labels([e.from,relationLabel(e),e.to])} note={label(e.confidence)||e.origin}
   onClick={next?()=>select(next):undefined}/>
 })}{!rows.length&&<Empty>{q?'No matching connections':'No recorded connections'}</Empty>}</div>
 <Pager start={start} set={jump} size={25} total={rows.length}/></div>
}
export function Revisions({a,rev}){
 return <div className="gw-stack">
 {!rev&&<><Row title="Before" detail={a.previousRevision||'Unavailable'} href={link('Architecture',null,null,{rev:'Before'})}/>
 <Row title="Planned" detail="Check planned sources" href={link('Architecture',null,null,{rev:'Planned'})}/>
 <Row title="Actual" detail={a.revision||'Current snapshot'} href={link('Architecture')}/>
 <Row title="Schema changes" href={link('Architecture','Database',null,{mode:'Schema changes'})}/>
 <Row title="Design and implementation" href={link('Design','Screens')}/>
 <Row title="Tests and evidence" href={link('Quality','Cases & evidence')}/>
 <Row title="Source and decisions" href={link('Architecture','Inventory')}/></>}
 <Details record={{Actual:a.revision||'Revision unknown',code:a.codeRevision,Before:a.previousRevision||'Unavailable',Planned:'No planned graph in this snapshot'}}/>
 {a.delta&&rev!=='Planned'&&<Panel title="Recorded changes"><Details record={a.delta}/><Button href="?view=Changes">Change history ↗</Button></Panel>}
 {rev&&rev!=='Actual'&&<Empty>{rev==='Before'&&a.previousRevision?'Only the previous revision reference is available.':'No '+rev.toLowerCase()+' graph available.'}</Empty>}
 </div>
}
export function MapLimits({a}){
 return <><Details record={{unresolved:a.unresolved.length,duplicates:a.duplicateIds.length,unresolvedCode:a.unresolvedCode.length,limits:a.limits,graph:a.availability.graph}}/>
 {a.unresolved.length>0&&<Records rows={a.unresolved.map(e=>({name:e.from+' → '+e.to,description:labels([e.kind,e.origin])}))}/>}
 <Details record={a.coverage}/><Row href="?view=Health" title="Project health"/></>
}
export function InspectorAction({title,detail,onClick,href}){
 const T=href?'a':'button'
 return <T className="am-inspect-action" onClick={onClick} href={href}><span>{title}<small>{detail}</small></span>↗</T>
}
export function InspectorPanel({kind,title,action,href,onAction,node,children,status}){
 const {data,open}=useWorkspace()
 const evidence=()=>open('Evidence',<><Details record={{id:node.id,origin:node.origin,source:node.source,confidence:node.confidence,evidence:node.record?.evidenceIds,revision:data.architecture.revision}}/>
  <Row title="Relationships" href={link('Knowledge','Registry',node.id)}/></>)
 return <section className="am-inspector" aria-label="Object inspector">
  <div className="am-inspect-heading"><b className="gw-note">{kind}</b><h2>{title}</h2>
   {href?<a href={href}>{action}　↗</a>:<button onClick={onAction}>{action}　↗</button>}</div>
  <div className="am-inspect-body">
   <div className="gw-between"><button className="gw-chip" onClick={evidence}>●　{status||label(node.confidence)||'Mapped'}</button>
    <button onClick={evidence}>Evidence　↗</button></div>
   {children}
  </div>
 </section>
}
export function Inspector({node,index,select}){
 const {open,data}=useWorkspace(),{id,record,kind,screen,title}=node
 const routes={feature:['Feature Passport',link('Features','Passport',id)],screen:['Screen preview',link('Design','Preview',id)],
  requirement:['Requirement detail',link('Product','Requirements',id)],test:['Test case',link('Quality','Cases & evidence',id)],
  api:['Open contracts',link('Architecture','Backend',id,{mode:'API & contracts'})],service:['Open contracts',link('Architecture','Backend',id,{mode:'API & contracts'})],
  table:['Source & schema',link('Architecture','Database',id)]}
 const [action,href]=Object.hasOwn(routes,kind)?routes[kind]:['View relationships',link('Knowledge','Registry',id)]
 const source=()=>open('Source & implementation',<><Details record={node}/><Details record={record}/>
  <Row title="Implementation records" href={integrationLink({tab:'implementations',id})}/></>)
 const related=neighbors(index,id)
 const connections=()=>open('Connections',<Connections edges={related} selected={id} index={index} select={select}/>)
 const tests=new Set([...(record?.caseIds||[]),...(record?.taskIds||[]),...related.flatMap(e=>[e.from,e.to])])
 const work=[...data.overview.tasks,...(data.quality?.cases||[])].filter(x=>tests.has(x.id))
 const inspectWork=()=>open('Tests & linked work',<><Records rows={work}/><Row title="Quality" href={link('Quality')}/></>)
 return <InspectorPanel {...{kind,title,action,href,node}}>
   {Array.isArray(record?.columns)?<InspectorAction title={record.columns.length+' columns'} detail="Types and constraints" onClick={()=>open('Columns',<Records rows={record.columns} select={c=>open(label(c),<Details record={c}/>)}/>)}/>:
   <InspectorAction title={label(node.operation)||label(record?.trigger)||label(record?.outcome)||title} detail={labels(node.code)||labels(node.source)||node.caption} onClick={source}/>}
   <InspectorAction title="Connections" detail="Incoming and outgoing links" onClick={connections}/>
   <InspectorAction title="Trace full-stack" detail={label(node.detail)||'Follow mapped links'} href={link('Architecture','Full-stack',id)}/>
   <InspectorAction title="Source & implementation" detail="Files, services and data" onClick={source}/>
   <InspectorAction title="Tests & linked work" detail={label(work[0])||'View evidence'} onClick={inspectWork}/>
   {screen&&<InspectorAction title="Screen preview" detail={'Open '+label(screen)} href={link('Design','Preview',screen.id)}/>}
   <Button kind="primary" href={link('Architecture','Impact',id)}>Simulate impact<span>↗</span></Button>
 </InspectorPanel>
}

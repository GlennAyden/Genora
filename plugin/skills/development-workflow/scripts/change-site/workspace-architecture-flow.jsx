import React from 'react'
import {Button,Details,Empty,Records,Row,useWorkspace} from './workspace-ui.jsx'
import {label,labels,link} from './workspace-route.mjs'
import {InspectorPanel,InspectorAction as Action,Connections} from './workspace-architecture-panels.jsx'
import {adjacent} from './workspace-architecture-graph.mjs'
import MapCanvas from './workspace-architecture-canvas.jsx'
import {accessFields,selectedOperation,serviceMap} from './workspace-architecture-service.mjs'

export function Execution({node,index,operations,limits,expand,wide,pick}){
 const {data,open}=useWorkspace(),a=data.architecture
 const direct=adjacent(index,node.id)
 const op=selectedOperation(operations,node.id)
 if(!op&&operations.length>1)return <div className="gw-panel"><h2>Choose an operation</h2>
 {operations.map(r=><Row key={r.id} title={label(r)} detail={labels([r.method,r.path,r.id])} href={link('Architecture','Full-stack',r.id)}/>)}</div>
 const record=op?index.nodes.get(op.id)||node:node
 const paths=a.paths.filter(p=>p.executionPath?.length&&(p.id===record.id||p.from===record.id||(!op&&p.nodes?.includes(record.id))))
 const path=paths.length===1?paths[0]:null
 const steps=op?.executionPath?.length?op.executionPath:path?.executionPath||[]
 const refs=steps.map(step=>index.nodes.get(step.entityId||step.serviceId||step.operationId))
 const screens=[...new Map([...direct,...adjacent(index,record.id)].filter(t=>t.kind==='screen'&&t.screen&&!t.screen.ambiguous).map(t=>[t.id,t.screen])).values()]
 const entry=node.kind==='screen'?node.screen:screens.length===1?screens[0]:null
 const showEntries=()=>open('Entry screens',screens.length?screens.map(s=><Row key={s.id} title={label(s)} href={link('Design','Preview',s.id)}/>):<Empty>No entry screen is linked to this operation.</Empty>)
 const payload=()=>open('Request & response',<><Details record={{request:op?.request,response:op?.response,validation:op?.validation,errors:op?.errors}}/>
 <Row title="API contract" detail={label(op)} onClick={contract}/></>)
 const contract=()=>open('API contract',<><Details record={op||node.record||node}/>
 <Row title="Service map" href={link('Architecture','Backend',record.id)}/></>)
 const direction=incoming=>open(incoming?'Upstream':'Downstream',<Connections index={index} edges={(incoming?index.incoming:index.outgoing).get(record.id)||[]} selected={record.id}
 select={n=>open(n.title,<Details record={n.record||n}/>)}/>)
 const tables=linkedTables(op,index)
 const table=tables.length===1?tables[0]:null
 const mode=label(op?.method).toUpperCase()
 const operation=['POST','PATCH','PUT','DELETE'].includes(mode)?'Write':['GET','HEAD'].includes(mode)?'Read':op?.kind
 return <div className={'am-workspace'+(wide?' am-wide':'')}>
 <div className="am-board am-path">
 <div className="gw-between"><b className="gw-note">{labels(['Execution path',operation,op?.executionPath?.length||path?.origin==='document'?'Documented':null])}</b><button onClick={pick}>Find entry　↗</button></div>
 <div>{steps.map((s,i)=>{
  const obj=refs[i],title=label(s.label)||label(s.action)||obj?.title||s.kind
  const detail=()=>open(title,<><Details record={s}/>{obj&&<Row title={obj.title} href={link('Architecture',s.entityId?'Database':s.operationId?'Full-stack':'Backend',obj.id)}/>}</>)
  return <div key={i} className="am-step">
   <button onClick={detail}><b>{String(i+1).padStart(2,'0')}</b><span>{title}<small>{s.source||obj?.caption||labels([s.from,s.to])}</small></span><b>{s.kind}</b></button>
   <span>→</span><Button onClick={detail}>{s.entityId?'Inspect data':s.operationId?'Operation':'Details'}　↗</Button>
  </div>
 })}
 {!steps.length&&<><Row title={record.title} detail={record.caption} onClick={contract}/><Empty>No execution path recorded for this object.</Empty></>}</div>
 <div className="gw-between"><button onClick={limits}>Source &amp; limits</button><button onClick={()=>direction(true)}>Upstream</button>
 <button onClick={()=>direction(false)}>Downstream</button><button onClick={expand}>{wide?'Exit full screen':'Fit & zoom'}</button></div>
 </div>
 <InspectorPanel kind="Operation" title={label(op)||record.title} action="API contract" onAction={contract} node={record}>
 <Action title="Entry screen" detail={label(entry)||(screens.length?'Choose a screen':'No linked screen')} href={entry?link('Design','Preview',entry.id):undefined} onClick={entry?undefined:showEntries}/>
 <Action title="Handler" detail={op?.handler||op?.source||'Source details'} onClick={contract}/>
 <Action title="Request & response" detail="Fields and failure codes" onClick={payload}/>
 <Action title="Data usage" detail={table?.title||(tables.length?'Choose a table':'No linked table')} href={table?link('Architecture','Database',table.id):undefined} onClick={table?undefined:()=>open('Data usage',<Tables rows={tables}/>)}/>
 <Action title="Evidence" detail={labels(op?.evidenceIds)||'Source & limits'} onClick={limits}/>
 <Action title="Related tests" detail="Tests and evidence" href={link('Quality','Cases & evidence')}/>
 <Button kind="primary" href={link('Architecture','Impact',record.id)}>Simulate impact<span>↗</span></Button>
 </InspectorPanel></div>
}

function linkedTables(api,index){
 const ids=new Set([...(api?.entityIds||[]),...(api?.executionPath||[]).map(s=>s.entityId)])
 return [...ids].map(id=>index.nodes.get(id)).filter(n=>['table','entity'].includes(n?.kind)&&!n.record?.ambiguous)
}
function Tables({rows}){
 return rows.length?rows.map(t=><Row key={t.id} title={t.title} href={link('Architecture','Database',t.id)}/>):<Empty>No table is linked to this operation.</Empty>
}
export function Backend({node,index,view,operations,mode,select,limits,href,pick}){
 const {open,data}=useWorkspace()
 const direct=adjacent(index,node.id)
 const service=node.kind==='service'?node:index.nodes.get(node.record?.serviceId)
 const ops=service?data.architecture.endpoints.filter(r=>!r.ambiguous&&r.serviceId===service.id&&index.nodes.has(r.id)):operations
 const api=selectedOperation(ops,node.id)
 const consumers=adjacent(index,api?.id||node.id).filter(t=>['screen','implementation','action','feature'].includes(t.kind))
 const tables=api?linkedTables(api,index):direct.filter(n=>n.kind==='table')
 const table=tables.length===1?tables[0]:null
 const list=(title,rows)=>()=>open(title,<Records rows={rows} select={r=>open(label(r),<Details record={r.record||r}/>)}/>)
 const serviceView=serviceMap(api,index,consumers,service,tables)||view
 const rules=accessFields(api)
 const access=()=>open('Access rules',api?<><Row title={label(api)} detail={labels([api.method,api.path,api.id])}/>
 {Object.keys(rules).length?<Details record={rules}/>:<Empty>No access rules recorded for this operation.</Empty>}
 <Row title="Open contracts" href={href({mode:'API & contracts'},api.id)}/></>:ops.length?
 ops.map(r=><Row key={r.id} title={label(r)} detail={r.id} href={href({},r.id)}/>):<Empty>No operations recorded.</Empty>)
 const inspect=n=>n.annotation?access():n.id===api?.id?open('API contract',<Details record={api}/>):select(n)
 const integrations=data.architecture.endpoints.filter(r=>r.provider&&!r.ambiguous)
 const related=mode==='API & contracts'?ops:mode==='Integrations'?integrations:null
 const trace=link('Architecture','Full-stack',api?.id||node.id)
 return <div className="am-workspace">
 {related?<div className="am-board"><h2>{mode}</h2><div><Records rows={related} select={r=>open(label(r),<Details record={r}/>)}/></div>
 <div><Button onClick={pick}>API explorer</Button></div></div>:
 <MapCanvas key={node.id} view={serviceView} select={inspect} scope="Service map" extra="" legend={limits} footer={<div className="am-overlay am-bottom am-op-footer">
 {ops.slice(0,2).map(r=><Button key={r.id} href={href({},r.id)} kind={r===api?'primary':''}>{labels([r.method,label(r)])}<span>↗</span></Button>)}
 <Button href={href({mode:'Operation path'},api?.id||node.id)}>Operation path<span>↗</span></Button></div>}/>}
 <InspectorPanel kind="Service" title={service?.title||node.title} action="Open contracts" href={href({mode:'API & contracts'})} node={service||node}>
 <Action title="Consumers" detail={labels(consumers.map(n=>n.title))||'View connections'} onClick={list('Consumers',consumers)}/>
 <Action title="Access rules" detail={rules.access||rules.authentication||(!api&&ops.length?'Choose an operation':'Not recorded')} onClick={access}/>
 <Action title="Implementation" detail={service?.title||'Source'} onClick={()=>open('Implementation',<Details record={service?.record||node.record||node}/>)}/>
 <Action title="Database" detail={table?.title||(tables.length?'Choose a table':'No linked table')} href={table?link('Architecture','Database',table.id):undefined} onClick={table?undefined:()=>open('Database',<Tables rows={tables}/>)}/>
 <Action title="Integrations" detail="Registered sources" href={href({mode:'Integrations'})}/>
 <Action title="Validation" detail="Contract evidence" href={link('Quality')}/>
 <Button kind="primary" href={trace}>Trace {label(api?.trigger)||'full-stack'}<span>↗</span></Button>
 </InspectorPanel></div>
}

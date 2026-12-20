import React from 'react'
import {link,labels,label} from './workspace-route.mjs'
import {Button,Panel,Row,Empty} from './workspace-ui.jsx'
import {Paged,Proof} from './workspace-releases-shared.jsx'
import {date,operationHref,releaseName,serviceGraph} from './workspace-operations-scope.mjs'

function Metrics({ctx}){
 const {path,d,services,incidents,monitors}=ctx
 const impaired=services.filter(s=>s.status==='Degraded'||s.status==='Down')
 const healthy=services.filter(s=>s.status==='Healthy')
 const closed=incidents.filter(i=>i.status==='Recovered')
 const metric=(value,key)=>d.metrics[key]==null?'—':value
 const cards=[
  ['Services',metric(services.length,'services'),monitors.length?healthy.length+' healthy records':'No monitor records',path('Monitoring','Services',null,{op_group:null})],
  ['Needs review',metric(impaired.length,'monitors'),impaired[0]?.name||(!monitors.length?'No records':'Degraded or down'),path('Monitoring','Services',null,{op_group:'issues'})],
  ['Incidents',metric(incidents.length,'openIncidents'),closed.length+' resolved',path('Incidents','History',null,{op_group:null})],
  ['Live alerts',d.metrics.liveAlerts??'—',d.metrics.liveAlerts==null?'No source':'Recorded',path('Monitoring','Alerts')]
 ]
 return <div className="wo-metrics">{cards.map(([name,value,detail,href])=><a key={name} href={href} className="gw-panel">
 <small>{name}<span>↗</span></small><div><strong>{value}</strong><span>{detail}</span></div></a>)}</div>
}
function ServiceMap({ctx}){
 const {data,path,services,open,monitors}=ctx
 const visible=services.slice(0,3)
 const {table,links}=serviceGraph(data.architecture,visible)
 const graph=table?[...visible,{...table,name:label(table),status:'Unknown',database:true}]:visible
 const proofIds=[...new Set(monitors.flatMap(m=>m.evidenceIds))]
 const points=graph.map((s,i)=>[s.database?50:16.67+33.33*i,s.database?77.3:27])
 const positions=new Map(graph.map((s,i)=>[s.id,points[i]]))
 const expand=()=>open('Service map',<><Paged rows={services}>{s=><Row key={s.id} title={s.name} detail={labels(s.environments)} note={s.status} href={path('Monitoring','Services',s.id)}/>}</Paged>
 {table&&<Row title={label(table)} detail="Database" href={link('Architecture','Database',table.id)}/>}<Row title="Architecture" href={link('Architecture')}/></>)
 return <Panel css="wo-map" title="Service map" action={<button onClick={expand}>Expand map　↗</button>}>
 <div className="wo-net">
 <svg aria-hidden="true">{links.map((e,i)=>{
  const [x,y]=positions.get(e.from),[a,b]=positions.get(e.to)
  return <line key={i} data-table={e.to===table?.id||undefined} x1={x+'%'} y1={y+'%'} x2={a+'%'} y2={b+'%'} strokeDasharray={/pending|suggested|candidate|unknown/i.test(e.confidence)?'6 4':undefined}/>
 })}</svg>
 {!visible.length&&<Empty state={ctx.d.availability.services}>No services in this scope</Empty>}
 {graph.map(s=><a key={s.id} href={s.database?link('Architecture','Database',s.id):path('Monitoring','Services',s.id)}
 className={'wo-node'+(s.database?' wo-storage':'')} data-status={s.status}>
 <small>●　{s.status==='Healthy'?'Last recorded healthy':s.status==='Unknown'?'Unknown':'Needs review'}</small>
 <h3>{s.name}</h3><small>{s.database?'Database　·　Not monitored':labels(s.environments)||s.rows[0]?.name||'No monitor'}</small></a>)}
 <div className="wo-jump"><small>Service checks</small><a href={path('Monitoring')}>Open monitoring　→</a></div>
 <div className="wo-jump"><small>Source</small><button onClick={()=>open('Monitoring evidence',<Proof ids={proofIds}/>)}>View evidence　→</button></div>
 </div>
 <div className="gw-between"><small>Solid　·　Mapped　　<span>Dashed　·　To confirm</span></small><a href={link('Architecture')}>Architecture　↗</a></div>
 </Panel>
}
function Attention({ctx,source}){
 const {attention,open}=ctx
 const row=x=><Row key={x.id} title={x.title} detail={x.detail} href={operationHref(ctx,x)}/>
 return <Panel title="Needs attention" css="wo-priority" action={<button onClick={()=>open('Needs attention',<Paged rows={attention}>{row}</Paged>)}>All　↗</button>}>
 {attention.slice(0,2).map(row)}
 {attention.length<2&&<Row title="Monitoring coverage" detail="No connected live source" onClick={source}/>}</Panel>
}
function LastRelease({ctx}){
 const {data,verified}=ctx
 const last=verified.length===1?verified[0]:null
 const name=data.project.targets.find(t=>t.id===last?.platformId)?.name
 const record=r=><a key={r.id} href={link('Releases','Versions',r.id)}><strong>{releaseName(r)}　↗</strong><small>{labels([r.environment,r.build])}</small></a>
 return <Panel css="wo-verified" title={'Last verified '+(name?name+' ':'')+'release'}>
 {last?record(last):verified.length?<button onClick={()=>ctx.open('Verified releases',<Paged rows={verified}>{r=><Row key={r.id} title={releaseName(r)} note={r.environment} href={link('Releases','Versions',r.id)}/>}</Paged>)}>{verified.length} records　↗</button>:
 <a href={link('Releases','Distribution',null,{section:'Verification'})}>No verified release recorded　↗</a>}</Panel>
}
function ActivityList({ctx}){
 const {activity,env,verified,path,data,close}=ctx
 return <div className="wo-activity-list">
 <small className="gw-note">Operations　/　{data.project.title}</small>
 <p>{activity.length?'Dated observations from the selected scope, newest first.':'No dated observations in this scope.'}</p>
 <div className="wo-observations">
 {!!activity.length&&<Paged rows={activity} size={5}>{r=><Row key={r.id} title={label(r)}
  detail={labels([env.get(r.environmentId)?.name,r.status,date(r.at)])} href={operationHref(ctx,r)}/>}</Paged>}
 {verified.map(r=><Row key={r.id} title={labels([r.build||releaseName(r),r.environment])} detail="Verified release record"
  href={link('Releases','Versions',r.id,{rel_target:r.platformId,rel_env:r.environment})}/>)}
 <Row title="Monitoring" detail="All service records" href={path('Monitoring','Services',null,{op_search:null})}/></div>
 <div className="gw-bar"><Button kind="primary" onClick={close}>Operations　↗</Button>
 <Button onClick={()=>ctx.open('Operations map',<>{ctx.tabs.map(t=><Row key={t} title={t} href={path(t)}/>)}</>)}>Operations map　↗</Button></div>
 </div>
}
function Activity({ctx}){
 const {activity,open}=ctx
 return <Panel css="wo-activity" title="Recorded activity" action={<button onClick={()=>open('Service activity',<ActivityList ctx={ctx}/>)}>View activity　↗</button>}>
 {!activity.length?<Empty>No dated observations</Empty>:<div>{activity.slice(0,3).map(r=><a key={r.id} href={operationHref(ctx,r)}>{label(r)}<small>{labels([r.status,ctx.env.get(r.environmentId)?.name,date(r.at)])}</small></a>)}</div>}</Panel>
}
export function Overview({ctx,source}){
 return <div className="wo-overview"><Metrics ctx={ctx}/><div className="wo-mid"><ServiceMap ctx={ctx}/>
 <div className="wo-aside"><Attention ctx={ctx} source={source}/><LastRelease ctx={ctx}/></div></div>
 <Activity ctx={ctx}/></div>
}

import React from 'react'
import {DiscoveryLink} from './development-operations-link.jsx'
import {Button,Panel,Row,Details,Empty} from './workspace-ui.jsx'
import {Field,Paged,Proof} from './workspace-releases-shared.jsx'
import {link,labels,matches,unique} from './workspace-route.mjs'
import {choices,date,recorded,monitorIncidents,recoveryScope} from './workspace-operations-scope.mjs'

const signals=['Uptime','Response time','Request volume','Error rate','CPU usage','Memory usage','Storage usage','Database performance']
function Monitor({ctx,m}){
 return <><Details record={{service:ctx.service.get(m.serviceId)?.name,environment:ctx.env.get(m.environmentId)?.name||'Not recorded',status:m.status,observation:date(m.at),owner:m.owner,runbook:m.runbook,assessment:recorded(m)}}/>
 <Proof ids={m.evidenceIds} matching={m.matchingEvidence}/></>
}
function Inspect({ctx,s,monitor,source}){
 const {path,open,incidents,env}=ctx
 const rows=monitor?[monitor]:s.rows
 const m=monitor||(rows.length===1?rows[0]:null)
 const serviceId=m?.serviceId||s?.id
 const incidentRows=m?monitorIncidents(incidents,m):incidents.filter(i=>i.serviceId===serviceId)
 const chosen=incidentRows.length===1?incidentRows[0]:null
 const scope={op_service:serviceId,op_env:m?.environmentId||ctx.state.op_env,op_group:null}
 const releases=m?recoveryScope(ctx,m).linked:[]
 const checks=()=>open('Health checks',<Paged rows={rows} empty="No monitors attached.">{r=>
  <Row key={r.id} title={r.name} note={r.status} detail={labels([env.get(r.environmentId)?.name,date(r.at)])} href={path('Monitoring','Services',r.id,{op_env:r.environmentId})}/>}</Paged>)
 return <div className="wo-pair wo-investigation">
 <Panel title={s?.name||monitor.name} action={<small>{m?.status||s?.status}</small>}>
 <p>{m?.runbook||'Review documented checks and their evidence.'}</p>
 <Row title="Source" detail={m?labels([ctx.model.demo?'Demo record':'Project record',date(m.at)]):'Recorded observations'} onClick={m?()=>open('Monitor record',<Monitor ctx={ctx} m={m}/>):source}/>
 <Row title="Environment" detail={env.get(m?.environmentId)?.name||labels(s?.environments)||'Not recorded'} href={m?.environmentId?path('Environments',null,m.environmentId):undefined} onClick={m?.environmentId?undefined:checks}/>
 <Row title="Related release" detail={releases.length?labels(releases.map(r=>r.build||r.id)):'No release association established'} onClick={()=>open('Related releases',<Paged rows={releases}>{r=><Row key={r.id} title={r.build||r.id} detail={r.environment} href={link('Releases','Versions',r.id)}/>}</Paged>)}/>
 <Row title="Health checks" detail="Inspect status and supporting evidence" onClick={checks}/>
 <Row title="Dependencies" detail="Service dependencies and execution paths" href={link('Architecture','Backend',serviceId)}/>
 <div className="gw-bar"><Button href={path('Monitoring','Services')}>All services　↗</Button><Button href={path('Overview')}>Open service map　↗</Button></div></Panel>
 <Panel title="Related work">
 <Row title="Runtime" detail={s?.name||m?.name} href={link('Quality','Runtimes',null,{target:m?.platformId,env:env.get(m?.environmentId)?.name})}/>
 <Paged rows={incidentRows} empty="No incidents linked.">{i=><Row key={i.id} title={i.name} detail={env.get(i.environmentId)?.name} note={i.status} href={path('Incidents','History',i.id,scope)}/>}</Paged>
 <Row title="Performance" detail="Metric availability" href={path('Monitoring','Performance',null,scope)}/>
 <Row title="Logs" detail="Inspect available sources" href={path('Monitoring','Logs',null,scope)}/>
 <Row title="Recovery" detail="Procedure and verification" href={path('Incidents','Recovery',chosen?.id,scope)}/>
 <Row title="Source scope" detail="Inspect linked records" onClick={source}/>
 <Button kind="primary" href={path('Incidents','Investigation',chosen?.id,scope)}>Investigate　↗</Button></Panel></div>
}
export function ServiceTools({ctx,source,environments}){
 const {services,state,go,open,path,query,search}=ctx
 const update=patch=>go(path('Monitoring','Services',null,{op_search:query,...patch}))
 const filters=()=>open('Filters',<div className="gw-stack">{environments}
 <Field caption="All statuses" value={state.op_status} options={unique(services.map(s=>s.status))} onChange={op_status=>update({op_status})}/>
 <Field caption="All services" value={state.op_group} options={[['issues','Needs review'],['status','Group by status']]} onChange={op_group=>update({op_group})}/>
 <Button onClick={()=>{search('');update({op_group:null,op_service:null,op_status:null,op_env:null,op_search:null})}}>Reset</Button></div>)
 function changed(e){
  const q=e.target.value
  search(q)
  const href=path('Monitoring','Services',null,{op_search:q})
  if(ctx.item)go(href)
  else history.replaceState(history.state,'',href)
 }
 return <>{!ctx.item&&<Button onClick={source}>{ctx.model.demo?'Sample data':'Source data'}　→</Button>}
 <Button kind={state.op_status||state.op_group||state.op_env?'selected':''} onClick={filters}>Filters　⌄</Button>
 <input aria-label="Search services" type="search" placeholder="Search services" value={query} onChange={changed}/></>
}
function Signals({ctx,source}){
 const {d,section,open,state,change,services}=ctx
 const values=section==='Performance'?signals:[section]
 return <Panel css="wo-box" title={section} action={<button onClick={source}>Source and freshness　↗</button>}>
 <div className="gw-bar"><Field caption="All services" options={choices(d.services.filter(s=>!state.op_env||s.environmentIds.includes(state.op_env)))} value={state.op_service} onChange={op_service=>change({op_service})}/>
 <Field caption="All recorded time" value={state.op_window} options={['Last hour','Last 24 hours','Last 7 days']} onChange={op_window=>change({op_window})}/></div>
 <Paged rows={values}>{name=><Row key={name} title={name} note="No source" onClick={()=>open(name,<><Details record={{
 service:ctx.service.get(state.op_service)?.name||'All services',environment:ctx.selected?.name||'All environments',window:state.op_window||'All recorded time',polling:d.polling?'On':'Off'}}/>
 <Empty>No {name.toLowerCase()} data attached to this project snapshot.</Empty></>)}/>}</Paged>
 <Row title="Service records" detail="View the last documented status for each service" href={ctx.path('Monitoring','Services')}/></Panel>
}
export function Monitoring({ctx,source}){
 const q=ctx.query
 const {section,item,services,monitors,state,change,path,d,activity}=ctx
 if(section!=='Services')return <Signals ctx={ctx} source={source}/>
 if(item){
  const s=services.find(x=>x.id===item),monitor=monitors.find(x=>x.id===item)
  if(!s&&!monitor)return <Panel><Row title="Service unavailable in this scope" href={path('Monitoring','Services')}/></Panel>
  return <Inspect ctx={ctx} s={s} monitor={monitor} source={source}/>
 }
 const rows=services.filter(s=>matches(q,s,s.id,...s.environments)&&(!state.op_status||state.op_status===s.status)&&
  (state.op_group!=='issues'||['Down','Degraded'].includes(s.status)))
 if(state.op_group==='status')rows.sort((a,b)=>a.status.localeCompare(b.status))
 return <div className="gw-stack wo-services">
 <Panel title={'Service activity　/　'+rows.length+' of '+services.length} action={<button onClick={()=>ctx.open('Group by status',<><Row title="All services" href={path('Monitoring','Services',null,{op_group:null,op_status:null})}/><Row title="Group by status" href={path('Monitoring','Services',null,{op_group:'status'})}/><Row title="Needs review" href={path('Monitoring','Services',null,{op_group:'issues'})}/></>)}>Group by status　↗</button>}>
 <div className="wo-line wo-cols">{['Service','Environment','Last status','Source','Detail'].map(t=><span key={t}>{t}</span>)}</div>
 <Paged key={q+state.op_group+state.op_status} rows={rows} empty={services.length?'No matching services':null} state={d.availability.services}>{s=>
 <a key={s.id} className="wo-line" href={path('Monitoring','Services',s.id)}><strong>{s.name}</strong><span>{labels(s.environments)||'Not recorded'}</span><span data-status={s.status}>{s.status}</span><span>{s.rows.length?ctx.model.demo?'Demo record':'Project record':'No monitor'}</span><span>Inspect　→</span></a>}</Paged></Panel>
 <div className="wo-pair"><Panel title="Monitoring coverage"><Row title="Service checks" detail={monitors.length+' documented records　·　No live provider'} onClick={source}/>
 <Row title="Last checked" detail={date(activity.find(x=>x.kind==='monitor')?.at)} onClick={source}/></Panel>
 <Panel title="Linked evidence"><Row title="Architecture" detail="Service dependencies and execution paths" href={link('Architecture','Backend')}/>
 <Row title="Incident history" detail="Review related events" href={path('Incidents','History',null,{op_group:null})}/></Panel></div></div>
}

export function SecurityTools({ctx}){
 const {d,path,open}=ctx
 const visible=d.controls.filter(c=>ctx.records.has(c.id))
 const pending=visible.filter(c=>!c.verified)
 return <><Button onClick={()=>open('Risk details',<><Details record={{controls:visible.length,unverified:pending.length,source:d.availability.controls}}/><Row title="Source scope" href={link('Quality','Health')}/></>)}>Risk details　→</Button>
 <Button onClick={()=>open('Review findings',<Paged rows={pending}>{c=><Row key={c.id} title={c.name} detail={c.reason} href={path('Security','Checks',c.id)}/>}</Paged>)}>Review findings　↗</Button></>
}
export function Security({ctx}){
 const {section,d,open,path,item}=ctx
 const area={'Access control':'access',Privacy:'privacy'}[section]
 const audit=section==='Audit history'
 const rows=d.controls.filter(c=>ctx.records.has(c.id)&&(!area||c.area===area)&&(!audit||c.at))
 if(audit)rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 const focus=rows.find(x=>x.id===item)
 function detail(c){
  return <><Details record={{area:c.area,result:c.result,reason:c.reason,at:date(c.at),assessment:recorded(c),affected:c.affectedIds}}/>
  <Proof ids={c.evidenceIds} matching={c.matchingEvidence}/>
  {ctx.data.quality.cases.filter(x=>c.affectedIds.includes(x.id)).map(x=><Row title={x.name||x.id} key={x.id} href={link('Quality','Cases & evidence',x.id)}/>)}
  <Row title="Quality review" href={link('Quality','Review')}/>
  <DiscoveryLink kind="control" record={c}/></>
 }
 return <Panel css="wo-box wo-security" title={section==='Checks'?'Security checks':section}>
 <p>{rows.length} recorded checks. Verification depends on matching evidence in this snapshot.</p>
 {focus&&detail(focus)}
 <div className="wo-line wo-cols">{['Area','Check','State',audit?'Observed':'Source','Detail'].map(t=><span key={t}>{t}</span>)}</div>
 <Paged rows={rows} state={d.availability.controls}>{c=><button className="wo-line" key={c.id} onClick={()=>open(c.name,detail(c))}><span>{c.area}</span><strong>{c.name}</strong><span>{c.result} · {recorded(c)}</span><span>{audit?date(c.at):c.evidenceIds.length+' evidence records'}</span><span>View　→</span></button>}</Paged>
 {section==='Checks'&&<>
 <button className="wo-line" onClick={()=>open('Latest risk report',<><Empty>No dependency risk report is attached to this snapshot.</Empty><Row title="Source scope" href={link('Quality','Health')}/></>)}>
 <span>Dependencies</span><strong>Latest risk report</strong><span>Not supplied</span><span>Source scope</span><span>View　→</span></button>
 <a className="wo-line" href={path('Environments','Configuration')}><span>Configuration</span><strong>Key visibility</strong><span>Names only</span><span>Environments</span><span>View　→</span></a>
 <a className="wo-line" href={path('Security','Audit history')}><span>Audit</span><strong>Review activity</strong><span>No live feed</span><span>Source records</span><span>View　→</span></a></>}
 <div className="gw-bar"><Button kind="primary" href={link('Quality','Review')}>Quality review　↗</Button><Button href={path('Security','Access control')}>Access control　↗</Button>
 <Button href={path('Security','Privacy')}>Privacy　↗</Button></div></Panel>
}

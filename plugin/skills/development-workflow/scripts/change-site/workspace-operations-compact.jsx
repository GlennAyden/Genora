import React from 'react'
import {Button,Panel,Row} from './workspace-ui.jsx'
import {link,labels} from './workspace-route.mjs'
import {date,releaseName,sameEnvironment} from './workspace-operations-scope.mjs'
import {Paged} from './workspace-releases-shared.jsx'

const short=['Home','Health','Envs','Cases','Access']
function CompactIncidents({ctx,incident}){
 const {path,incidents,d,open}=ctx
 const count=incidents.filter(i=>i.status==='Recovered').length
 const available=d.availability.incidents!=='unavailable'&&d.availability.incidents!=='pending'
 if(incident)return <>
 <Panel css="wo-count"><h2>{incident.status==='Recovered'?'Resolved':incident.status}</h2>
 <div className="gw-between"><span>{incident.recovery?'Recovery recorded':'Check required'}</span><span>Cause unknown</span></div></Panel>
 <Panel css="wo-quick">
 <Row title="Observation" detail={incident.name} href={path('Incidents','History')}/>
 <Row title="Recovery" detail={incident.recovery||'Open recovery procedures'} href={path('Incidents','Recovery',incident.id)}/>
 <Row title="Review" detail="Post-incident record" href={path('Incidents','Post-incident',incident.id)}/></Panel>
 </>
 return <><Panel css="wo-count"><h2>{available?incidents.length:'—'} cases</h2>
 <div className="gw-between"><span>{available?count:'—'} resolved</span><span>{available?incidents.length-count:'—'} pending</span></div></Panel>
 <Panel css="wo-quick">
 <Paged rows={incidents} size={4} state={d.availability.incidents}>{i=>
  <Row key={i.id} title={i.id+'　/　'+(ctx.service.get(i.serviceId)?.name||i.name)}
   detail={i.recovery||i.name} href={path('Incidents','Investigation',i.id)}/>}</Paged>
 <Row title="Recovery procedures" detail="Open full runbook" href={path('Incidents','Recovery')}/>
 <Row title="Practice incident" detail="Simulated case" onClick={()=>open('Practice incident',<><p>Simulation only</p>
 <Row title="Review the recovery procedure" href={path('Incidents','Recovery')}/>
 <Button onClick={ctx.close}>End simulation</Button></>)}/></Panel></>
}
export function Compact({ctx,device,source,children,actions}){
 const {path,tab,section,tabs,change,item,d,activity,attention,services,verified}=ctx
 const phone=device==='Mobile'
 const full=()=>change({device:'Desktop'})
 const toggle=()=>change({device:phone?'Tablet':'Mobile'})
 const latest=verified.length===1?verified[0]:null
 const latestEnv=latest&&d.environments.find(e=>sameEnvironment(d.environments,e,latest))
 const incident=ctx.incidents.find(i=>i.id===item)
 const investigation=tab==='Incidents'&&incident&&section==='Investigation'
 const history=tab==='Incidents'&&!item&&section==='History'
 const first=attention[0]&&ctx.records.get(attention[0].id)
 const resolved=d.recovery.items.find(i=>ctx.records.has(i.id))
 return <div className="wo-compact" data-size={device}>
 <div className="gw-between wo-brand"><strong>Genora Studio</strong><Button onClick={full}>Desktop　→</Button></div>
 <a className="gw-note" href={link('Overview')}>Workspace　/　Operations</a>
 <h1>{section&&section!==ctx.subs[0]?section:tab}</h1>
 <button onClick={source}>{investigation?labels([incident.id,ctx.service.get(incident.serviceId)?.name]):history?labels(['Choose a case',ctx.model.demo?'Recorded demo':'Recorded only']):
 labels([ctx.model.demo?'Recorded demo':'Recorded only',activity.length?date(activity[0].at):'Last check unknown'])}</button>
 <div className="wo-nav" role="navigation" aria-label="Operations sections">
 {tabs.map((name,i)=><Button key={name} kind={name===tab?'selected':''} aria-label={name} aria-current={tab===name?'page':undefined} href={path(name,null,null,{device})}>{phone?short[i]:name}</Button>)}
 </div>
 {history||investigation?<CompactIncidents ctx={ctx} incident={incident}/>:tab==='Overview'?<>
 <Panel css="wo-count"><h2>{d.metrics.services==null?'—':services.length} services</h2><div className="gw-between">
 <a href={path('Monitoring')}>{d.metrics.monitors==null?'—':services.filter(s=>s.status==='Healthy').length} healthy records</a>
 <a href={path('Monitoring','Services',null,{op_group:'issues'})}>{d.metrics.monitors==null?'—':services.filter(s=>['Down','Degraded'].includes(s.status)).length} review</a></div></Panel>
 <Panel css="wo-quick">
 {first&&<Row title={ctx.service.get(first.serviceId)?.name||first.name} detail={attention[0].detail} href={path('Incidents','History')}/>}
 {resolved&&<Row title={resolved.name} detail={resolved.recovery} href={path('Incidents','Investigation',resolved.id)}/>}
 <Row title={latest?'Verified release':'Release verification'} detail={latest?labels([latest.environment,releaseName(latest)]):'Review distribution evidence'} href={path('Environments',null,latestEnv?.id)}/>
 <Row title="Monitoring coverage" detail="No connected live provider" href={path('Monitoring','Services')}/></Panel>
 </>:<>
 <div className="gw-bar wo-nav" role="navigation" aria-label={tab+' sections'}>{ctx.subs.map(s=><Button key={s} kind={section===s?'selected':''} href={path(tab,s,item,{device})}>{s}</Button>)}</div>
 <div className="wo-page" data-tab={tab}><div className="gw-bar wo-controls">{actions}</div>{children}</div></>}
 {!phone&&<Panel title="Display options"><div className="gw-bar"><Button onClick={toggle}>Phone view　→</Button><Button onClick={full}>Full workspace　→</Button></div></Panel>}
 <div className="gw-between wo-return"><Button onClick={toggle}>{phone?'Tablet':'Mobile'}<span>→</span></Button><Button kind="primary" href={path('Overview',null,null,{device:'Desktop'})}>Operations<span>→</span></Button></div>
 </div>
}

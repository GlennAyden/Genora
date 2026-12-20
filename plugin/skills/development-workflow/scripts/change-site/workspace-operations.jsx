import React,{useState,useEffect,useSyncExternalStore} from 'react'
import {Compact} from './workspace-operations-compact.jsx'
import {Button,Details,Panel,Row} from './workspace-ui.jsx'
import {DeliveryHeader,Field,Handoff,useDelivery} from './workspace-releases-shared.jsx'
import {link} from './workspace-route.mjs'
import {sections,operationsScope,choices,date} from './workspace-operations-scope.mjs'
import {Overview} from './workspace-operations-overview.jsx'
import {Monitoring,Security,ServiceTools,SecurityTools} from './workspace-operations-monitoring.jsx'
import {Environments} from './workspace-operations-environments.jsx'
import {Incidents,IncidentTools} from './workspace-operations-incidents.jsx'

const screens={Overview,Monitoring,Environments,Incidents,Security}
function listen(update){
 window.addEventListener('resize',update)
 return ()=>window.removeEventListener('resize',update)
}
const viewport=()=>window.innerWidth<=560?'Mobile':window.innerWidth<=850?'Tablet':'Desktop'
function Source({ctx}){
 const {data,d,activity,selected,path}=ctx
 return <><Details record={{project:data.project.title,source:'Project snapshot',revision:data.project.revision,environment:selected?.name||'All environments',
  observation:date(activity[0]?.at),monitoring:d.availability.monitors,polling:'Off'}}/>
 <Row title="Recorded activity" detail="Observation times come from the selected records." href={path('Monitoring','Logs')}/>
 <Row title="Monitoring coverage" detail="Live telemetry is unavailable in this snapshot." href={path('Monitoring','Performance')}/>
 <Row title="Technical checks" onClick={()=>ctx.open('Technical checks',<Technical ctx={ctx}/>)}/></>
}
function Technical({ctx}){
 return <>{[['Environments','Environments','environments'],['Service checks','Monitoring','monitors'],['Recovery','Incidents','recovery'],['Security checks','Security','controls']].map(([title,tab,key])=>
 <Row key={tab} title={title} note={ctx.d.availability[key]} href={ctx.path(tab,title==='Recovery'?title:null)}/>)}
 <Row title="Open Operations records" href="?view=Operations"/>
 <Row title="Quality review" href={link('Quality','Review')}/></>
}
export default function Operations(){
 const w=useDelivery('Operations',sections)
 const {data,open,tab,item,state,change,path,section}=w
 const current=item||w.params.get('op_record')
 const [query,search]=useState(()=>w.params.get('op_search')||'')
 useEffect(()=>search(w.params.get('op_search')||''),[w.params])
 const scopedPath=(next=tab,part,id,patch={})=>path(next,part,id,{op_search:next==='Monitoring'?query:null,...patch})
 const ctx={...w,item:current,query,search,path:scopedPath,...operationsScope(data,state)}
 const {d,env,records,selected}=ctx
 const record=records.get(current)||ctx.services.find(s=>s.id===current)||env.get(current)||selected
 const screen=useSyncExternalStore(listen,viewport)
 const active=['Mobile','Tablet','Desktop'].includes(state.device)?state.device:screen
 const source=()=>open('Source and freshness',<Source ctx={ctx}/>)
 const environments=<Field caption="All environments" value={state.op_env} options={choices(d.environments)}
  onChange={op_env=>{search('');w.go(path(tab,section,null,{op_env,op_service:null,op_status:null,op_group:null}))}}/>
 const actions=tab==='Monitoring'&&section==='Services'?<ServiceTools ctx={ctx} source={source} environments={environments}/>:
  tab==='Incidents'?<IncidentTools ctx={ctx}/>:tab==='Security'?<SecurityTools ctx={ctx}/>:
  tab==='Environments'?section!=='Compare'&&<Field caption="Select environment" value={current||state.op_env} options={choices(d.environments)} onChange={id=>w.go(path(tab,section,id,{op_env:id,op_service:null}))}/>:environments
 const Page=screens[tab]
 const invalid=state.op_env&&!selected||state.op_service&&!ctx.services.some(s=>s.id===state.op_service)
 const body=invalid?<Panel><Row title="Scope unavailable" detail="Clear filters to see available records" href={link('Operations',tab,null,{section})}/></Panel>:
  <Page ctx={ctx} key={tab+section} source={source}/>
 if(active!=='Desktop'&&!invalid)return <Compact ctx={ctx} device={active} source={source} actions={actions}>{body}</Compact>
 return <div className="wo-page" data-device={active} data-tab={tab}>
 <DeliveryHeader ctx={ctx} tools={<button className="wd-link" onClick={source}>Documented　·　{w.model.demo?'Demo':data.project.revision?.slice(0,8)||'Snapshot'}　⌄</button>}
  handoff={<Handoff scope={ctx} record={record}/>}>
 {actions}
 {state.device==='Desktop'&&screen!=='Desktop'&&<Button onClick={()=>change({device:null})}>Compact</Button>}
 </DeliveryHeader>
 {tab==='Overview'&&<div className="gw-bar wo-toolbar">
 {environments}
 <Button onClick={()=>open('Technical checks',<Technical ctx={ctx}/>)}>Technical checks <span>↗</span></Button>
 {['Tablet','Mobile'].map(device=><Button key={device} kind={device===active?'selected':''} aria-pressed={device===active} onClick={()=>change({device:device===active?null:device})}>{device} <span>→</span></Button>)}
 <button className="wo-time" onClick={source}>{date(ctx.activity[0]?.at)}　·　Recorded only　↗</button></div>}
 {body}
 </div>
}

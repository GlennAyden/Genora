import React,{useState} from 'react'
import {useWorkspace,Button,Details,Empty,Pager} from './workspace-ui.jsx'
import {link} from './workspace-route.mjs'
import {version} from './package.json'

const settings=section=>link('Settings',section)
const storage='Storage & recovery'
const titles={Diagnostics:'Studio Diagnostics',Runtime:'Runtime and offline readiness',Dependencies:'Studio dependencies',
 Connection:'Preview connection',[storage]:'Local storage'}
const labels={
 Runtime:'Review recorded Studio and runtime checks. The values come from the most recent local report.',
 Dependencies:'These versions come from the recorded package inventory. Installation checks and advisory findings are listed separately.',
 Connection:'These are example interface states. They do not describe the current connection to a running project.',
 [storage]:'Session data belongs to this browser. Host capacity, backups and permissions require separate reports.'
}
const destinations={
 'Local storage':settings(storage),'Local diagnostics':settings('Diagnostics'),'Preview connection':settings('Connection'),
 'Security checks':link('Operations','Security'),'Project health':link('Quality','Health'),Dependencies:settings('Dependencies'),Documents:link('Knowledge')
}
const actions={
 Runtime:['Genora Doctor','Preview check','Local storage'],Dependencies:['Studio dependency report','Security checks','Offline check'],
 Connection:['Project health','Local diagnostics','Documents'],[storage]:['Check storage','Report scope']
}
const intent={'Preview check':'Local preview','Studio dependency report':'Dependencies','Offline check':'Offline resources',
 'Check storage':storage,'Report scope':'Browser permissions'}
function Action({name,description,select,primary=false}){
 const {showSettings}=useWorkspace()
 const href=!select&&destinations[name]||undefined
 const props=href?{href}:{onClick:select||(()=>showSettings(intent[name]||name))}
 if(!description)return <Button {...props} kind={primary?'primary':''}>{name}<span aria-hidden="true">↗</span></Button>
 const T=href?'a':'button'
 return <T {...props}><span>{name}<small>{description}</small></span><span aria-hidden="true">→</span></T>
}
function Diagnostics(){
 const {data,showSettings}=useWorkspace()
 const {diagnostics:d,dependencies,connection}=data.settings
 const cards=[['Local preview','Browser session','Check storage, bundle and images','Local preview'],
  ['Studio runtime',d.runtime?.state||'Report not attached','Node.js, npm and offline readiness','Runtime'],
  ['Connection',connection.status||'No report','View preview recovery states','Connection']]
 return <><div className="gw-panel gs-diagnostics">
 <div className="gw-between"><h3>Studio Diagnostics</h3><button onClick={()=>showSettings('Genora Doctor')}>Genora Doctor　↗</button></div>
 <p>Genora Studio {version}　/　Local preview. Browser diagnostics and installation reports cover different systems.</p>
 <div className="gs-cards">{cards.map(([name,value,note,to])=><button key={name} onClick={()=>showSettings(to)}>
 <small>{name}</small><strong>{value}</strong><span>{note}</span></button>)}</div></div>
 <div className="gs-diagnostics-bottom">
 <div className="gw-panel"><h3>Local resources</h3><div className="gs-checks">
 <Action name="Dependencies" description={dependencies.total==null?'No package report':dependencies.total+' recorded packages'}/>
 <Action name="Local storage" description="Session data, backups and project recovery points"/>
 <Action name="Preview connection" description="Refresh, failure, disconnection and recovery"/></div>
 <a href={link('Settings')}>Settings　↗</a></div>
 <div className="gw-panel"><h3>Check scope</h3><p>Inspect local browser state and recorded reports separately. Running a new installation check requires the local CLI.</p>
 <div className="gs-main-footer"><Action primary name="Check local preview" select={()=>showSettings('Local preview')}/><Action name="Offline check"/></div>
 <div className="gs-checks"><Action name="Project health" description="Review project checks separately"/></div></div>
 </div></>
}
const localRows=[
 ['Session data','Browser session only'],['Task cache','Availability not assessed'],
 ['Project recovery points','Inspect local restore information'],['Review drafts','Open Quality review'],
 ['Browser backups','No current inventory connected']]
const connections=[
 ['Refreshing preview','Keep the last working preview visible'],['Update failed','Review source changes and Studio logs'],
 ['Studio disconnected','Check the local preview process'],['Reconnecting','Compare the latest available revision'],
 ['Preview recovered','Reload the current destination when valid'],['Document moved','Map the replacement document or return to the library']]
function Table({runtime}){
 const {data,showSettings,open}=useWorkspace()
 const {diagnostics:d,storage:s,dependencies}=data.settings
 const [start,jump]=useState(0)
 const checks=runtime?[
  ['Studio','Genora Studio',version,'Workspace','About Studio'],
  ['Platform','Operating system and access',d.platform,'Local CLI','Operating system'],
  ['Node.js','Runtime version',d.node,'Local CLI','Node.js'],
  ['npm','Package manager',d.npm,'Local CLI','Package manager'],
  ['Storage','Permissions and availability',s.writable==null?null:s.writable?'Writable':'Blocked','Report','Permissions'],
  ['Offline','Bundle and local resources',d.offlineReady==null?null:d.offlineReady?'Available':'Check required','Local CLI','Offline resources']
 ]:dependencies.packages.map(p=>[p.direct==null?'Package':p.direct?'Direct':'Transitive',p.name,p.version,'Manifest',p])
 return <div className="gs-audit-table"><div className="gs-line gs-labels">{['Area','Check','State','Source','Detail'].map(k=><span key={k}>{k}</span>)}</div>
 {checks.slice(start,start+7).map(([area,check,state,source,to],i)=>
 <button key={i} className="gs-line" onClick={()=>runtime?showSettings(to):open(check,<Details record={to}/>)}>
 <span>{area}</span><b>{check}</b><span>{state??'Not assessed'}</span><span>{source}</span><span>View　→</span></button>)}
 {!checks.length&&<Empty>No package report attached</Empty>}
 <Pager size={7} set={jump} total={checks.length} start={start}/></div>
}
export function DiagnosticPage({section,tool,target}){
 const {showSettings}=useWorkspace()
 const more=section==='Connection'?[['Failure guide','Update failed'],['Recovery guide','Preview recovered']]:
  section==='Diagnostics'?[['Sample report','Sample report'],['Check again','Recheck']]:[]
 const rows=section===storage?localRows:section==='Connection'?connections:null
 return <><div className="gs-actionbar gs-resource-bar"><Button onClick={()=>showSettings(target)}>{tool} <span>↗</span></Button>
 {more.map(([name,to])=><Button key={name} onClick={()=>showSettings(to)}>{name}</Button>)}
 <button onClick={()=>showSettings('About Studio')}>About this session　↗</button></div>
 {section==='Diagnostics'?<Diagnostics/>:<div className="gw-panel gs-page-report">
 <h3>{titles[section]}</h3><p>{labels[section]}</p>
 {rows?<div className="gs-checks">{rows.map(([name,description])=>
 <Action key={name} name={name} description={description}/>)}</div>:<Table runtime={section==='Runtime'}/>}
 <div className="gs-main-footer">{actions[section].map((name,i)=><Action key={name} name={name} primary={i===0}/>)}</div>
 </div>}</>
}

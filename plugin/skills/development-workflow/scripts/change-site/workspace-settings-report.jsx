import React,{useState} from 'react'
import {useWorkspace,Details,Button,Row,Empty,Pager} from './workspace-ui.jsx'
import {link,label} from './workspace-route.mjs'
import {version} from './package.json'
import {DeveloperTools,useSimulation} from './workspace-simulation-tools.jsx'
import {Usage} from './workspace-settings-usage.jsx'
import {descriptions,Example} from './workspace-settings-examples.jsx'

export const summary={
 ...descriptions,
 'Function map':'Choose a destination to leave Settings. Close this panel to keep the current screen.',
 General:'Preview your appearance and desktop navigation. The project files stay unchanged.',
 'Project & access':'Review the current project and simulate an access profile. This does not grant permissions.',
 'Usage by domain':'Token estimates grouped by the indexed source domain.',
 'Source revision':'Estimates refer to the indexed content of the current snapshot.',
 Diagnostics:'Studio checks are separate from application health. Inspect the last available report.',
 Runtime:'Review the operating system, runtime and offline resources reported by Studio.',
 Dependencies:'The package inventory and installation checks have separate sources.',
 Connection:'Inspect recorded preview information and explore recovery examples without changing the project.',
 'Storage & recovery':'Browser data and project recovery records have separate scopes. No live disk access.',
 Utilities:'Trace the context behind a handoff. Source estimates and imported usage have different scopes.',
 'Developer Tools':'Simulate screen size, page state and access in this preview. Project files and real permissions stay unchanged.',
 'Reset preferences':'Review the changes before resetting this session.',
 'Preferences reset':'The default theme and desktop sidebar have been restored in this session.',
 'Storage unavailable':'Review what happens when the browser blocks storage for local preferences.',
 Sources:'Source estimates cover the recorded text and exclude additional chat and image context.',
 Tasks:'Inspect selected files and task estimates separately from imported usage.',
 'Actual usage':'Only matching measurements belong to the selected task context.'
}
const examples=[
 ['Refreshing preview','Keep the last working preview visible.'],
 ['Update failed','Review source changes and Studio logs.'],
 ['Studio disconnected','Check the local preview process.'],
 ['Reconnecting','Compare the latest available revision.'],
 ['Preview recovered','Verify the restored document and revision before continuing.'],
 ['Document moved','Review the original source and the candidate document before remapping.']
]
const state=(value,yes='Verified',no='Needs review')=>value==null?'Not assessed':value?yes:no
function Cards({items}){
 return <div className="gs-cards">{items.map(([title,value])=><div key={title}><small>{title}</small><strong>{value??'Unknown'}</strong></div>)}</div>
}
function Access(){
 const {demo,change}=useSimulation()
 const {data,model}=useWorkspace()
 const g=data.settings.general
 const version=g.projectVersion==null?null:String(g.projectVersion)
 return <div className="gs-project-demo">
 <Cards items={[['Project',data.project.title],['Version',version?.match(/^\d/)?'v'+version:version],['Source',model.demo?'Local demo':g.mode]]}/>
 {[['profile','Project profile',['Web & mobile','API only']],['access','Access mode',['Read-only','Editable']]].map(([key,name,options])=>
 <div className="gs-access" key={key}><h3>{name}</h3><div className="gs-choice" role="group" aria-label={name}>
 {options.map(value=><Button key={value} aria-pressed={demo[key]===value} onClick={()=>change({[key]:value})}>{value}</Button>)}
 </div></div>)}
 <div className="gs-warning"><b>Demo scope only</b><small>Read-only prevents draft changes in the demo. Editable models a local session, without server access.</small></div>
 </div>
}
function Packages({deps}){
 const [query,filter]=useState(''),[start,jump]=useState(0),[current,pick]=useState(null)
 const items=(deps.packages||[]).filter(p=>label(p.name).toLowerCase().includes(query.trim().toLowerCase()))
 return <><Cards items={[['Packages',deps.total],['Direct',deps.direct],['Advisory',deps.advisory?.status]]}/>
 <Details record={{integrity:deps.integrity,checkedAt:deps.advisory?.checkedAt,reason:deps.advisory?.reason,...deps.advisory?.findings}}/>
 <input type="search" aria-label="Search packages" placeholder="Search packages" value={query} onChange={e=>{filter(e.target.value);jump(0);pick(null)}}/>
 {!items.length&&<Empty>{query?'No matching packages':'No package report attached'}</Empty>}
 {items.slice(start,start+12).map((p,i)=><React.Fragment key={i}>
 <Row title={p.name} note={p.version} detail={p.license} onClick={()=>pick(p===current?null:p)}/>
 {current===p&&<Details record={p}/>}</React.Fragment>)}
 <Pager start={start} set={jump} size={12} total={items.length}/></>
}
export function SettingsReport({section,pick}){
 const {data,setPreferences,preferences,close}=useWorkspace()
 const {general:g={},diagnostics:d={},storage:s={},dependencies:deps={},usage={},connection:c={}}=data.settings||{}
 const r=d.runtime||{},proj=data.project
 const rows=specs=>specs.map(([title,detail,to=title,note])=><Row key={title} title={title} detail={detail} note={note||'View'} onClick={()=>pick(to)}/>)
 const preview=examples.find(([name])=>name===section)
 if(preview)return <><span className="gw-chip">Preview only</span><p>{preview[1]}</p>
 <Button onClick={()=>pick('Connection')}>Connection</Button></>
 switch(section){
 case 'Developer Tools':return <DeveloperTools pick={pick}/>
 case 'Reset preferences':return <><Cards items={[['Theme','Dark'],['Sidebar','Expanded'],['Scope','Preferences only']]}/>
 <h3>Only display preferences will reset</h3><p>Access, project files, tasks, backups and review drafts stay unchanged.</p>
 <div className="gs-panel-footer">
 <Button kind="primary" onClick={()=>{setPreferences({theme:'dark',sidebar:'expanded'});pick('Preferences reset')}}>Reset preferences</Button>
 <Button onClick={()=>pick('General')}>Cancel</Button><Button onClick={close}>Close</Button></div></>
 case 'Preferences reset':return <><div role="status">{preferences.blocked&&<p>Storage unavailable</p>}</div>
 {rows([['Theme','Dark','General'],['Desktop sidebar','Expanded at startup','General'],['Project data','Files and drafts are unchanged.','Project source']])}
 <div className="gs-panel-footer"><Button onClick={()=>pick('General')}>Return to General</Button><Button kind="primary" onClick={close}>Done</Button></div></>
 case 'Storage unavailable':return <div className="gs-fields">
 {rows([['Current session','A temporary choice can be previewed until the session ends.','General'],['Browser permissions','Check whether the site can store local preferences.'],
 ['Retry after enabling storage','Return to General and reselect the preference.','General'],['Storage diagnostics','Inspect unavailable or full storage scenarios.']])}
 <p className="gs-notice">{preferences.blocked?'Your choices are retained in this view only.':'Preferences are available in this session.'}</p></div>
 case 'Browser permissions':return <>{rows([['Session storage','Temporary browser data','Session data'],['Blocked storage','Preview unavailable writes and recovery.','Storage diagnostics'],['Insufficient space','Inspect an example at capacity.','Storage full'],['File permissions','Review local installation requirements.','Permissions']])}</>
 case 'About Studio':return <><Details record={{studio:version,project:proj.title,revision:proj.revision,theme:preferences.theme,sidebar:preferences.sidebar}}/>
 {rows([['Session and project','Review project access.','Project & access'],['Diagnostics','Inspect the browser and installation separately.'],['Local demo','No connection to production or model billing.','Developer Tools'],['Function map','Browse Workspace functions.']])}
 <Row title="Design system" detail="Explore the component library." href={link('Design','Library')}/>
 <Button href="?view=Overview">Classic Studio</Button></>
 case 'Project & access':return <><Access/><div className="gs-fields">
 {rows([['Project source','Local snapshot, project records and file references'],['Developer Tools','Viewport, page state, project profile, access and demo reset']])}
 <p className="gs-notice">Profile and access apply to this demo session.</p></div></>
 case 'Project source':return <><Details record={g}/><Row href={link('Knowledge')} title="Project documents"/><Button href="?view=Overview">Classic Studio</Button></>
 case 'Function map':return <div className="gs-destinations">{[
  ['Product','Product brief'],['Features','Feature list'],['Design','Gallery'],['Architecture','Project map'],
  ['Quality','Health','Health'],['Releases','Release history','Versions'],['Operations','Service health','Monitoring'],['Knowledge','Library']
 ].map(([name,note,tab])=><a key={name} href={link(name,tab)}>{name}<small>{note}　↗</small></a>)}
 <button onClick={()=>pick('General')}>Project preferences<small>Settings　→</small></button></div>
 case 'Diagnostics':return <><Cards items={[['Local preview',g.mode],['Runtime',r.state],['Connection',c.status]]}/>
 {rows([['Browser preview','Storage, local bundle and illustration availability','Local preview'],['Runtime','Operating system, Node.js, npm, permissions and offline resources'],['Dependencies',deps.total==null?'Package report unavailable':deps.total+' recorded packages'],['Connection & logs','Refresh, failure, reconnect and document recovery','Connection'],['Genora Doctor','Review the offline command and report format.']])}
 <div className="gw-bar"><Button onClick={()=>pick('Sample report')}>Sample report</Button><Button onClick={()=>pick('Recheck')}>Check again</Button></div></>
 case 'Local preview':return <>{rows([['Session storage','Check browser permissions and available session data.','Session data'],['Local bundle','Inspect the last valid source and refresh status.','Connection'],['Runtime report','Review installation requirements.','Runtime']])}
 <Row title="Archive images" detail="Inspect source assets and references." href={link('Design','Library',null,{section:'Assets'})}/>
 <Button onClick={()=>pick('Recheck')}>Check again</Button></>
 case 'Genora Doctor':return <><p>From the local Studio generator folder</p><code>node open.mjs doctor</code><Details record={{studio:d.version||version,checkedAt:d.checkedAt,platform:d.platform,verified:r.verified,issues:r.issues}}/><Button onClick={()=>pick('Runtime')}>Runtime</Button></>
 case 'Runtime':return <><Cards items={[['Genora Studio',d.version||version],['Runtime',r.state],['Last check',d.checkedAt]]}/>
 {rows([['Operating system','OS, architecture and local access','Operating system',d.platform||'Not assessed'],['Node.js','Runtime version','Node.js',d.node||'Not assessed'],['Package manager','npm availability and version','Package manager',d.npm||'Not assessed'],['Permissions','Availability of required paths','Permissions',state(s.writable,'Writable','Blocked')],['Offline resources','Local fonts, bundle and image availability','Offline resources',state(d.offlineReady)]])}</>
 case 'Operating system':return <Details record={{platform:d.platform,arch:d.arch,libc:d.libc,target:r.target}}/>
 case 'Node.js':return <Details record={{version:d.node,support:state(d.nodeSupported,'Supported','Unsupported')}}/>
 case 'Package manager':return <Details record={{version:d.npm,checkedAt:d.checkedAt}}/>
 case 'Offline resources':return <Details record={{ready:state(d.offlineReady),...r}}/>
 case 'Dependencies':return <Packages deps={deps}/>
 case 'Connection':return <><Cards items={[['Connection',c.status],['Last check',c.checkedAt],['Live',state(c.live,'Available','Off')]]}/>
 <h3>Example sequence</h3>{rows(examples)}<div className="gw-bar"><Button onClick={()=>pick('Refreshing preview')}>Refresh example</Button><Button onClick={()=>pick('Studio log')}>Studio log</Button></div></>
 case 'Storage & recovery':return <><Cards items={[['Session data','Browser tab'],['Host space',s.freeBytes==null?'Unknown':s.freeBytes.toLocaleString()+' bytes'],['Write access',state(s.writable,'Writable','Blocked')]]}/>
 {rows([['Session data','Browser session only'],['Task cache','Inspect usage context'],['Review drafts','Local only'],['Project recovery points','Check source'],['Browser backups','Inspect backup scope'],['Permissions','Inspect access','Browser permissions']])}
 <div className="gw-bar"><Button onClick={()=>pick('Storage full')}>Capacity example</Button><Button onClick={()=>pick('Storage diagnostics')}>Storage blocked</Button></div></>
 case 'Session data':return <Details record={{theme:preferences.theme,sidebar:preferences.sidebar,preferences:preferences.blocked?'Session only':'Session storage',scope:proj.title}}/>
 case 'Task cache':return <><p>No cache inventory attached.</p><Row title="Task context" onClick={()=>pick('Tasks')}/></>
 case 'Review drafts':return <><Details record={{recorded:s.draftCount,stale:s.staleDrafts}}/><Row title="Saved drafts" href={link('Quality','Saved drafts')}/></>
 case 'Browser backups':case 'Project recovery points':return <><Empty>No recovery report available in this snapshot</Empty><Row title="Review draft recovery" href={link('Quality','Saved drafts')}/></>
 case 'Permissions':return <Details record={{browserPreferences:preferences.blocked?'Blocked':'Available',hostStorage:state(s.writable,'Writable','Blocked'),hostFreeBytes:s.freeBytes}}/>
 case 'Usage by domain':case 'Source revision':case 'Utilities':case 'Sources':case 'Tasks':case 'Estimation method':case 'Actual usage':return <Usage {...{usage,pick,section}}/>
 default:return <Example {...{section,pick}}/>
 }
}

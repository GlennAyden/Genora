import React,{useState,useRef} from 'react'
import {Button,useWorkspace} from './workspace-ui.jsx'
import {link} from './workspace-route.mjs'
import {version} from './package.json'
import {PreferencesPage,PreferencesPanel} from './workspace-settings-preferences.jsx'
import {SettingsReport,summary} from './workspace-settings-report.jsx'
import {UtilityPage} from './workspace-settings-usage.jsx'
import {DiagnosticPage} from './workspace-settings-diagnostics.jsx'

const main=['General','Project & access','Diagnostics','Storage & recovery','Utilities','Developer Tools']
const tabs=[...main,'Runtime','Dependencies','Connection']
const groups={
 General:['Storage unavailable','Reset preferences','Preferences reset','About Studio'],
 'Project & access':['Project source'],
 'Storage & recovery':['Session data','Task cache','Review drafts','Project recovery points','Browser backups','Browser permissions','Storage full','Storage diagnostics'],
 Utilities:['Sources','Tasks','Estimation method','Actual usage','Function map','Handoff context','Imported usage example','Usage by domain','Source revision']
}
function group(name){
 return main.find(section=>section===name||groups[section]?.includes(name))||'Diagnostics'
}
const full=name=>link('Settings',name==='General'?null:name)
const action={'Diagnostics':'Preview failure',Runtime:'Recheck example',Dependencies:'Studio packages',
 'Storage & recovery':'Storage permissions',Connection:'Studio log',Utilities:'Usage guide','Project & access':'Project source','Developer Tools':'Project source'}
const target={'Preview failure':'Update failed','Recheck example':'Recheck','Studio packages':'Dependencies',
 'Storage permissions':'Browser permissions','Usage guide':'Estimation method'}
export default function Settings(){
 const {tab,showSettings,returnToWorkspace}=useWorkspace()
 const active=tabs.includes(tab)?tab:groups.Utilities.includes(tab)?'Utilities':'General'
 const section=groups.Utilities.includes(tab)?tab:active
 const tool=action[active]
 const usage=['Utilities','Sources','Tasks'].includes(section)
 const diagnosis=['Diagnostics','Runtime','Dependencies','Connection','Storage & recovery'].includes(section)
 const crumb=usage?'Utilities　/　Token usage':diagnosis?'Studio Diagnostics'+(section==='Diagnostics'?'':'　/　'+(section==='Storage & recovery'?'Local storage':section)):section
 return <div className="gs-full">
 <div className="gs-head"><div><h1>Settings</h1><small>Genora Studio　/　{crumb}</small></div>
 <div className={'gs-menu'+(usage?' gs-usage-menu':'')}><Button onClick={()=>showSettings(section)}>Open panel</Button>
 {usage?<><Button href={link('Knowledge')}>Knowledge <span>↗</span></Button>
 <Button onClick={()=>showSettings('Estimation method')}>Usage guide <span>↗</span></Button></>:<>
 <Button onClick={()=>showSettings('Project source')}>Project source <span>↗</span></Button>
 <Button href={link('Operations')}>Operations <span>↗</span></Button>
 <Button onClick={()=>showSettings('Function map')}>Function map <span>↗</span></Button></>}</div></div>
 <div role="navigation" aria-label="Settings sections" className="gs-tabs">{tabs.filter(k=>k!=='Developer Tools'||active===k).map(k=>
 k==='Project & access'?<button key={k} aria-current={active===k?'page':undefined} aria-haspopup="dialog" onClick={()=>showSettings(k)}>{k}</button>:
 <a href={full(k)} key={k} aria-current={k===active?'page':undefined}>{k}</a>)}</div>
 {active==='General'?<PreferencesPage/>:usage?<UtilityPage key={section} tasks={section==='Tasks'}/>:diagnosis?
 <DiagnosticPage key={section} section={section} tool={tool} target={target[tool]||tool}/>:<>
 <div className="gs-actionbar"><Button onClick={()=>showSettings(target[tool]||tool)}>{tool} <span>↗</span></Button>
 <button onClick={()=>showSettings('About Studio')}>About this session　↗</button></div>
 <div className="gw-panel gs-report">
 <div className="gw-between"><h2>{section==='Diagnostics'?'Studio Diagnostics':section}</h2>
 <Button onClick={()=>returnToWorkspace()}>Return to workspace</Button></div>
 <p>{summary[section]}</p>
 <SettingsReport key={section} section={section} pick={showSettings}/></div></>}
 </div>
}

export function SettingsPanel({initial='General'}){
 const {data,close,model}=useWorkspace()
 const [history,set]=useState([initial])
 const section=history.at(-1),active=group(section)
 const ref=useRef(null)
 function change(stack){
  set(stack)
  if(ref.current)ref.current.scrollTop=0
  requestAnimationFrame(()=>ref.current?.focus({preventScroll:true}))
 }
 function pick(k){
  if(k===section)return
  // A resolved confirmation cannot be reopened by going back through the panel.
  if(k==='General'||k==='Preferences reset'){change([k]);return}
  const previous=history.indexOf(k)
  change(previous<0?[...history,k]:history.slice(0,previous+1))
 }
 const expand=tabs.includes(section)||groups.Utilities.includes(section)?section:active
 const heading={'About Studio':'About this session','Storage unavailable':'Storage blocked','Storage diagnostics':'Storage unavailable'}[section]||section
 return <div className="gs-panel">
 <div className="gs-rail">
 <a href={full(expand)} className="gs-wordmark" aria-label="Expand settings" title="Expand settings"><b>G</b> Settings</a>
 <div className="gs-project">{data.project.title||'Project'}</div>
 <div role="navigation" aria-label="Settings panel sections">{main.map((name,index)=>
 <button key={name} aria-current={active===name?'page':undefined} onClick={()=>change([name])}><span>0{index+1}</span>{name}</button>)}</div>
 <div className="gs-foot"><strong>Genora Studio　·　{version}</strong><small>Local preview{model.demo?'　/　Demo':''}</small><small>Session only</small></div>
 </div>
 <div className="gs-main" ref={ref} tabIndex={-1}>
 <div className="gs-rail-top"><span>Settings　/　{active}</span>
 {['Diagnostics','Runtime','Dependencies','Connection','Storage & recovery','Utilities','Sources','Tasks'].includes(section)&&<Button href={full(expand)}>Expand　↗</Button>}
 <Button aria-label="Close settings" onClick={close}>×</Button></div>
 <h2 className="gs-title">{heading}</h2>
 <p className="gs-description">{summary[section]||'Inspect the available information for this snapshot.'}</p>
 {section==='General'?<PreferencesPanel pick={pick}/>:<>
 <div className="gs-report"><SettingsReport section={section} key={section} pick={pick}/></div>
 {section==='Storage unavailable'?<div className="gs-panel-footer">
 <Button kind="primary" onClick={()=>pick('General')}>Back to General</Button><Button onClick={close}>Close</Button>
 </div>:section==='Function map'?<div className="gs-panel-footer">
 <Button kind="primary" onClick={()=>pick('Utilities')}>Utilities</Button>
 <Button href={link('Overview')}>Workspace overview</Button><Button onClick={close}>Cancel</Button>
 </div>:!['Developer Tools','Reset preferences','Preferences reset'].includes(section)&&<div className="gs-panel-footer">
 {history.length>1&&<Button onClick={()=>change(history.slice(0,-1))}>Back</Button>}
 <Button kind="primary" onClick={close}>Done</Button>
 {active==='Project & access'&&<Button href={link('Product')}>Product brief</Button>}
 {active==='Diagnostics'&&<Button href={link('Quality','Health')}>Project health</Button>}
 {active==='Utilities'&&<Button onClick={()=>pick('Estimation method')}>Usage guide</Button>}
 {active==='Project & access'?<Button onClick={()=>pick('About Studio')}>Studio details</Button>:<Button onClick={()=>change(['General'])}>General</Button>}
 </div>}</>}
 </div></div>
}

import React from 'react'
import {Button,useWorkspace} from './workspace-ui.jsx'

function Choice({name,caption,options}){
 const {preferences,setPreferences}=useWorkspace()
 return <div className="gs-choice" role="group" aria-label={caption}>
 {options.map(option=>{
  const value=option.toLowerCase()
  return <Button key={option} aria-pressed={preferences[name]===value} onClick={()=>setPreferences({[name]:value})}>{option}</Button>
 })}</div>
}
const Theme=()=><Choice name="theme" caption="Theme" options={['Dark','Light','System']}/>
const Sidebar=()=><Choice name="sidebar" caption="Sidebar on startup" options={['Expanded','Collapsed']}/>

function Notice(){
 const {preferences}=useWorkspace()
 return <div role="status" className="gs-notice">{preferences.blocked?'Storage unavailable　·　Preferences apply to the current session only.':'Preview only　·　Preferences apply to this prototype session.'}</div>
}

export function PreferencesPanel({pick}){
 const {preferences:{sidebar,theme},close}=useWorkspace()
 const cap=v=>v.charAt(0).toUpperCase()+v.slice(1)
 return <div className="gs-pref-body">
 <h3>Appearance</h3>
 <small>System follows the device. This example uses a {matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'} device theme.</small>
 <div className={'gs-example '+sidebar} aria-hidden="true">
 <div className="gs-example-side"><strong><b>G</b> <span>Genora Studio</span></strong>
 {['Overview','Product','Features'].map(t=><div key={t}><span>{t}</span></div>)}</div>
 <div className="gs-example-main"><div><h2>Overview</h2><span>{cap(theme)}　/　{cap(sidebar)}</span></div>
 <div>{['Screens','Features','Releases'].map(t=><div key={t}>{t}</div>)}</div></div></div>
 <Theme/>
 <div className="gs-sidebar-pref"><div><h3>Desktop sidebar on startup</h3><small>Applies to this project in the current browser.</small></div><Sidebar/></div>
 <Notice/>
 <div className="gs-pref-actions"><Button onClick={()=>pick('Storage unavailable')}>Storage unavailable?</Button><Button onClick={()=>pick('Reset preferences')}>Reset preferences…</Button></div>
 <div className="gs-panel-footer"><Button kind="primary" onClick={close}>Done</Button>
 <Button onClick={()=>pick('Project & access')}>Project & access</Button><Button onClick={()=>pick('About Studio')}>About Studio</Button></div></div>
}

const checks=[
 ['Developer Tools','Simulate viewport, page state, project profile and access'],
 ['Installation checks','Inspect local tooling and the offline command','Genora Doctor'],
 ['Runtime checks','Operating system, Node.js and package resources','Runtime'],
 ['Storage & recovery','Backups, drafts and cache'],
 ['Connection & logs','Refresh status, preview recovery and source errors','Connection']
]
export function PreferencesPage(){
 const {showSettings,returnToWorkspace}=useWorkspace()
 return <><div className="gs-actionbar"><Button onClick={()=>showSettings('Storage unavailable')}>Storage blocked?<span>↗</span></Button>
 <button onClick={()=>showSettings('About Studio')}>About this session　↗</button></div>
 <div className="gw-panel gs-general">
 <h3>Appearance and navigation</h3><p>Preview session only. These preferences do not change project files.</p>
 <div className="gs-appearance"><h3>Theme</h3><Theme/><h3>Sidebar on startup</h3><Sidebar/><Notice/></div>
 <div className="gs-checks">{checks.map(([title,sub,dest])=><button key={title} onClick={()=>showSettings(dest||title)}>
 <span>{title}<small>{sub}</small></span><span aria-hidden="true">→</span></button>)}</div>
 <div className="gs-main-footer"><Button kind="primary" onClick={()=>showSettings('Reset preferences')}>Reset preferences… <span>↗</span></Button>
 <Button onClick={()=>returnToWorkspace()}>Return to workspace <span>↗</span></Button></div></div></>
}

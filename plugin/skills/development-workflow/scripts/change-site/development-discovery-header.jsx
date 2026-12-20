import React from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useSimulation} from './workspace-simulation-tools.jsx'
import {useDevelopment} from './development-ui.jsx'
import {WorkSwitcher,stageLabels} from './development-development-path-panels.jsx'
import {intentURL} from './development-route.mjs'
import './development-discovery.css'

function Device({viewport,children}){
 const {openSettings}=useDevelopment()
 const {change}=useSimulation()
 return <Button kind="gd-stage-device" data-viewport={viewport} title={'Preview '+viewport+' in Developer Tools'}
 aria-haspopup="dialog" onClick={()=>{change({viewport});openSettings('Developer Tools')}}>
 {children||viewport}</Button>
}

// The caller supplies its three stage-specific actions. Device shortcuts change the
// Developer Tools sample only, keeping the work item and its current attempt intact.
export function StageToolbar({requirements=false,children}){
 return <div className={'gd-stage-toolbar'+(requirements?' gd-stage-requirements':'')} role="navigation" aria-label="Stage navigation">
 {children}
 {!requirements&&<Device viewport="Tablet"/>}
 <Device viewport="Mobile">{requirements?'Phone':'Mobile'}</Device>
 <Device viewport="Desktop"/>
 </div>
}

export function SwitchWork(){
 const {open}=useDevelopment()
 return <Button kind="gd-work-switch" data-return="switch-work" aria-haspopup="dialog"
 onClick={()=>open('Switch work',<WorkSwitcher/>)}>Switch work</Button>
}

// Shared by the stages that read the same recorded development.
export function WorkHeader({work,children}){
 const {url,pageData,demo}=useDevelopment()
 const actions=pageData.actions||{}
 const link=(key,page)=>Object.hasOwn(actions,key)?intentURL(actions[key],demo):url(page,{change:work.id})
 const path=link('path','development-path')
 const handoff=link('handoff','completion-handoff')
 const roadmap=link('roadmap','roadmap')
 return <div className="gd-work-header">
 <a href={url('all-developments')} data-return="work-register"><span aria-hidden="true">‹</span> All Developments</a>
 <div className="gd-work-line">
 <div className="gd-work-title"><h1>{work.title||work.id}</h1>
 <small>{[work.kind,work.goal?.replace(/\.$/,'')].filter(Boolean).join(' · ')}</small></div>
 {path&&<Button kind="primary gd-work-path" href={path} data-return="work-path">{work.id}  /  Path</Button>}
 <SwitchWork/>
 <div className="gd-work-actions">{children}
 {handoff&&<Button href={handoff} data-return="work-handoff">Handoff</Button>}
 {roadmap&&<Button href={roadmap} kind="primary" data-return="work-roadmap">Roadmap <span aria-hidden="true">↗</span></Button>}
 </div></div></div>
}

export function PathStages(){
 const {data,draftContext,follow,url,demo,pageData}=useDevelopment()
 const path=data.developmentPath
 const href=intentURL(pageData.actions?.path,demo)
 if(!pageData.work&&!pageData.draft)return <p>No path has been proposed for this request.</p>
 return <div className="gw-stack">
 <p>{path.title} · {draftContext?'Draft stages':'Viewing a stage leaves current progress unchanged.'}</p>
 {path.stages.length?path.stages.map(stage=>{
  const destination=path.work&&!draftContext&&url('development-path',{change:path.work.id,stage:stage.key})
  return <Row key={stage.key} title={stage.label} note={stageLabels[stage.state]}
   current={stage.key===path.currentStage} detail={stage.reason} href={destination||undefined}/>
 }):<p>No stages have been recorded.</p>}
 {href&&<div className="gw-bar">{draftContext?<Button onClick={()=>follow(pageData.actions.path,draftContext)}>Review path</Button>:
 <Button href={href}>Development path</Button>}</div>}
 </div>
}

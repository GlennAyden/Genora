import React,{useState,useEffect} from 'react'
import {Button,Panel,Row,Details,Empty} from './workspace-ui.jsx'
import {link} from './workspace-route.mjs'
import {useQuality,tests,qlink,Lines} from './workspace-quality-common.jsx'
import {Validation,CompactSummary} from './workspace-quality-validation.jsx'
import {Health} from './workspace-quality-health.jsx'
import {Testing} from './workspace-quality-testing.jsx'
import {QualityReview} from './workspace-quality-review.jsx'
import {FinalValidation} from './workspace-quality-sheets.jsx'

const tabs=['Validation','Health','Testing','Review']
const sections=['Validation','Health','Import & integrity',...tests,'Review','Saved drafts']
const states=['Loading checks','No evidence yet','Update failed','Read-only project']
const layouts=['Desktop','Tablet','Phone']
const deviceName=()=>innerWidth<=600?'Phone':innerWidth<=850?'Tablet':'Desktop'
const title=t=>t==='Saved drafts'?'Drafts & recovery':t
function Header({active,section,preview,layout,device,handoff}){
 const {open,close,data,scope,q,go,model}=useQuality()
 const {project}=data
 function choose(title,options,save){
  open(title,<div>{options.map(option=><Row key={option} title={option} onClick={()=>{save(option);close()}}/>)}</div>)
 }
 function back(){
  if(history.state?.workspaceY!=null&&history.length>1)history.back()
  else go(section==='Validation'?link('Overview'):qlink(section===active?'Validation':active))
 }
 const revision=project.revision||q.review.revision
 const compact=device!=='Desktop'
 return <>
 {compact&&<div className="gq-compact-top"><a href={link('Overview')}>GENORA　/　QUALITY</a><Button onClick={()=>layout('Desktop')}>Desktop</Button></div>}
 <div className="gq-heading"><div><h1>{compact?title(section):'Quality'}</h1><small>{project.title}　/　{compact?device:title(section)}{revision&&'　·　'+(compact?'':model.demo?'Demo revision ':'Revision ')+String(revision).slice(0,8)}</small></div>
 {!compact&&<div className="gw-bar"><Button onClick={back}>‹　Back</Button>
 <Button onClick={()=>choose('Devices',layouts,layout)}>Devices</Button>
 <Button onClick={()=>choose('Preview states',states,preview)}>States</Button>
 <Button kind="selected" onClick={handoff}>Handoff　↗</Button></div>}</div>
 <div className="gq-tabs"><div role="navigation" aria-label="Quality sections">
 {tabs.map(t=><Button key={t} href={qlink(t,null,scope)} aria-current={t===active?'page':undefined}>{t}</Button>)}</div>
 {!compact&&active==='Validation'&&<Button kind="selected" onClick={()=>open('Final validation',<FinalValidation/>)}>Final validation　↗</Button>}
 </div></>
}
function Compact({section,device,layout,handoff,children}){
 const {scope,model}=useQuality(),index=sections.indexOf(section)
 const prev=sections.at(index-1),next=sections[(index+1)%sections.length]
 const tablet=device==='Tablet'
 return <div className="gq-compact-layout">
 {tablet&&<div className="gq-compact-nav">{sections.map(k=><Button key={k} aria-current={k===section?'page':undefined} href={qlink(k,null,scope)}>{title(k)}</Button>)}</div>}
 <div>{section==='Validation'?<CompactSummary/>:children}
 {tablet&&<div className="gq-device-note"><small>Device preview</small>Open Desktop for the complete evidence matrix.</div>}
 <div className="gq-compact-bottom">
 <Button href={qlink(prev,null,scope)}>‹　{title(prev)}</Button>
 <Button kind="selected" href={qlink(next,null,scope)}>{title(next)}　›</Button>
 <Button onClick={()=>layout(tablet?'Phone':'Tablet')}>{tablet?'View phone':'View tablet'}</Button>
 <Button onClick={handoff}>Handoff</Button><small>{model.demo?'Sample view':'Device preview'}　/　{index+1} of {sections.length}</small>
 </div></div></div>
}
export default function Quality(){
 const {tab,q,data,open,scope}=useQuality()
 const [state,preview]=useState(''),[device,layout]=useState(deviceName)
 useEffect(()=>{
  let last=deviceName()
  const update=()=>{if(deviceName()!==last){last=deviceName();layout(last)}}
  addEventListener('resize',update)
  return ()=>removeEventListener('resize',update)
 },[])
 const active=tests.includes(tab)?'Testing':tab==='Import & integrity'?'Health':tab==='Saved drafts'?'Review':tabs.includes(tab)?tab:'Validation'
 const section=tab==='Testing'?'Retest':sections.includes(tab)?tab:active
 const page=active==='Health'?<Health/>:active==='Testing'?<Testing section={section}/>:active==='Review'?<QualityReview readOnly={state==='Read-only project'}/>:<Validation/>
 const note=state&&<div className="gw-between gq-notice" role="status"><span>Preview　·　{state}</span><Button onClick={()=>preview('')}>{state==='Update failed'?'Retry':'Return'}</Button></div>
 const handoff=()=>open('Quality handoff',<div className="gw-stack"><Details record={{project:data.project.title,revision:data.project.revision,section,...scope,...q.summary}}/><Lines rows={q.attention}/><small>Preview only</small></div>)
 return <div className="gq" data-preview={device}><Header {...{active,section,preview,layout,device,handoff}}/>
 {note}
 <div hidden={!!state&&state!=='Read-only project'}>{q.state==='pending'?<Empty state="pending"/>:device==='Desktop'?page:<Compact {...{section,device,layout,handoff}}>{page}</Compact>}</div>
 {state&&state!=='Read-only project'&&<Panel title={state}><Empty>{state===states[0]?'Loading details…':state===states[1]?'No recorded results':'The previous snapshot is still available.'}</Empty></Panel>}
 </div>
}

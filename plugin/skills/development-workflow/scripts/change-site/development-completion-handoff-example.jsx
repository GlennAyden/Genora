import React,{useLayoutEffect,useRef,useState} from 'react'
import {Button} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {step} from './development-completion-handoff-draft.jsx'

const checks=[
 ['web','Web result','Saved caption setting','Verified'],
 ['documents','Lesson player','Required dependency','Reviewed'],
 ['product','Product handoff','Outcome and follow-up','Recorded'],
 ['release','Release','Independent approval','Unassigned']
]
const details=[
 ['record','Completion record','Review the status and scope'],
 ['documents','Documents','Lesson player'],
 ['product','Product handoff','Web preferences for the same learner'],
 ['release','Releases','No target assigned'],
 ['completed','Completed filter','View completed']
]
// The selector substitutes an isolated sample for the whole page. Do not
// display the active development's references or dispatch its normal actions.
export default function ClosureExample({screen,show,control}){
 const api=useDevelopment()
 const {pageData:page,openStageViews,light,toggleTheme,follow}=api
 const {work,stage}=page
 const [reason,setReason]=useState('')
 const heading=useRef(null)
 const confirmed=stage==='confirmed',review=stage==='review',kept=stage==='kept-open'
 const mobile=screen==='phone'
 const progress=work.progress
 const completed=()=>follow(page.actions.completed)
 function action(name){
  const next=step(api,name)
  setReason(next.actionReason)
  if(!next.actionReason&&name==='exit')requestAnimationFrame(()=>document.querySelector('[data-return=handoff-example]')?.focus())
 }
 useLayoutEffect(()=>{
  heading.current.focus({preventScroll:true})
  window.scrollTo(0,0)
 },[stage])
 const button=(key,label,primary=false,id=key)=><Button data-return={'handoff-'+id} kind={primary?'primary':''}
  onClick={()=>action(key)}>{label}</Button>
 return <>
 <div className="gdh11-top gdh11-alt">
 <button className="gdh11-name" data-return="handoff-source" onClick={()=>show('source')}>{work.title}
 {!mobile&&<span className="gdh11-chip">{work.id}</span>}</button>
 <Button data-return="handoff-theme" onClick={toggleTheme}>{light?'Dark':'Light'}</Button>
 <Button data-return="handoff-views" onClick={openStageViews}>Views</Button></div>
 <div className="gdh11-content">
 <div className="gdh11-intro">
 <div><h1 tabIndex={-1} ref={heading}>{confirmed?'Handoff recorded':review?'Confirm closure':kept?'Kept open':'Closure example'}</h1>
 <p>{confirmed?'Completed':'In review'}  /  Web  /  {progress.done} of {progress.total} tasks</p></div>
 <div className="gdh11-actions">
 {confirmed?<><Button kind="primary" data-return="handoff-completed" onClick={completed}>View completed</Button>
 {button('exit','Active summary',false,'active')}</>:kept?<>{button('review-again','Review again',true)}{button('exit','Active summary',false,'active')}</>:
 <>{review?button('confirm','Confirm closure',true):button('review','Review closure',true)}
 {button('keep-open','Keep open')}</>}
 </div></div>
 {reason&&<p role="status">{reason}</p>}
 <div className="gdh11-box gdh11-outcome">
 <div><div className="gdh11-state"><span className="gdh11-chip">{work.status} · {progress.done} / {progress.total} tasks</span>
 <span>{work.id}  /  Web</span></div>
 <button className="gdh11-goal" data-return="handoff-goal" onClick={()=>show('goal')}>Keep caption preferences between Web lessons</button>
 <p>Web verified. Approval and deployment are separate.</p></div>
 <div className="gdh11-open">
 <button data-open-id="web" data-return="handoff-web" onClick={()=>show('web')}>Web · Passed<small>Same learner</small></button>
 <button data-open-id="release" data-return="handoff-release" onClick={()=>show('release')}>Release<small>No target assigned</small></button>
 </div></div>
 {review&&<p className="gdh11-confirm">Confirming marks this example as Completed in the simulation. It cannot approve a release, deploy, or change the project.</p>}
 <div className="gdh11-columns"><div className="gdh11-box gdh11-list">
 <div className="gdh11-caption"><h2>Completion checks</h2></div>
 <div className="gdh11-rows">{checks.map(([kind,label,detail,status],i)=>
 <button key={kind} data-return={'handoff-check-'+kind} onClick={()=>show(kind)} data-status={status}>
 <b>0{i+1}</b><span>{label}<small>{detail}</small></span><span className="gdh11-status">{status}</span>
 <span className="gdh11-arrow" aria-hidden="true">›</span></button>)}</div></div>
 <div className="gdh11-box gdh11-references">
 <div className="gdh11-caption"><h2>Product handoff</h2></div>
 {details.map(([kind,label,detail])=>kind==='completed'&&!confirmed?null:
 <button key={kind} data-return={'handoff-'+(kind==='release'||kind==='completed'?'ref-':'')+kind}
 onClick={()=>kind==='completed'?completed():show(kind)}><span>{label}
 {screen==='desktop'&&<small>{detail}</small>}</span><span className="gdh11-arrow" aria-hidden="true">›</span></button>)}
 </div></div>
 <div className="gdh11-footer gdh11-example-tools"><span>SIMULATION / {work.id}</span>
 {control('follow','Follow-up')}{control('map','Map')}{button('exit','Exit example')}</div>
 </div></>
}

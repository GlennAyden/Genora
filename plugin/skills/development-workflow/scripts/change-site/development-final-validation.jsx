import React,{useEffect,useSyncExternalStore} from 'react'
import {useDevelopment} from './development-ui.jsx'
import {Button,Empty} from './workspace-ui.jsx'
import {intentURL} from './development-route.mjs'
import {ValidationPanel,changeValidation,targetName,summaryText,selectedChecks} from './development-final-validation-panels.jsx'
import './development-final-validation.css'

const phone=matchMedia('(max-width:600px)'),compact=matchMedia('(max-width:1099px)')
function subscribe(update){
 for(const query of [phone,compact])query.addEventListener('change',update)
 return ()=>{for(const query of [phone,compact])query.removeEventListener('change',update)}
}
const layout=()=>phone.matches?'phone':compact.matches?'tablet':'desktop'
const shortNames={'AC-1':'Resume position','AC-2':'Device sync','AC-3':'Account isolation','AC-101':'New device'}
const dialogs={map:'Validation map',states:'Example states',handoff:'Handoff boundary',goal:'Goal outcome',
 checks:'Verification scope',notes:'Decision notes',related:'Related work',find:'Find in validation',
 evidence:'Criterion evidence',log:'Retest log',reset:'Return to baseline',tasks:'Related tasks',review:'Goal outcome'}

function Header({screen,control}){
 const {pageData:page,url,demo,openStageContext,openStageViews,openStageWorkspace,light,toggleTheme,follow}=useDevelopment()
 const desktop=screen==='desktop',mobile=screen==='phone'
 const history=page.actions.history
 return <>
 <div className="gdv-top">
 {desktop?<><a href={url('overview')}>Development</a><span>/</span></>:
 <Button aria-label="Stage context" data-return="validation-context" aria-haspopup="dialog" onClick={openStageContext}>≡</Button>}
 <button className="gdv-context" data-return="validation-work" aria-haspopup="dialog" onClick={openStageContext}>
 {page.work?.title||page.title||'Development'}
 {!mobile&&page.work&&<span className="gdv-chip">{page.work.id}</span>}</button>
 {!mobile&&<Button data-return="validation-history" disabled={!history} onClick={()=>follow(history,null,page.selection)}>History</Button>}
 {desktop?<><Button data-return="validation-workspace" onClick={()=>openStageWorkspace({area:'workspace',page:'Overview'})}>
 Workspace ↗</Button><Button data-return="validation-theme" onClick={toggleTheme}>{light?'Dark':'Light'}</Button></>:
 !mobile&&control('handoff','Handoff')}
 <Button data-return="validation-views" aria-haspopup="dialog" onClick={openStageViews}>Views</Button>
 </div>
 <div className="gdv-intro">
 <div className="gdv-title"><h1>Final validation</h1><span className="gdv-chip">{demo?'Simulation':'Read only'}</span></div>
 {!mobile&&<div className="gdv-tools">{control('map','Map')}{control('states','States')}{desktop&&control('handoff','Handoff')}</div>}
 <p>{page.scope?.goal||page.reason||'Review the evidence for each required criterion and target.'}</p>
 </div></>
}

function Outcome({mobile,control}){
 const {pageData:page,demo}=useDevelopment()
 const {summary,criteria}=page
 const outstanding=criteria.filter(c=>summary.openIds.includes(c.id))
 const known=summary.passed!=null&&summary.applicable!=null
 const caption=!known?'Coverage unavailable':summary.partial?'Partial results':summary.open?'Evidence needed':
 summary.applicable?'Review goal outcome':'No applicable criteria'
 return <div className="gdv-outcome gdv-box">
 {mobile?<><div><h2>{summary.open==null?'Review':summary.open+' open'}</h2><small>{summaryText(summary)}</small></div>
 {control('goal','Scope')}{control('states','States')}</>:<>
 <div className="gdv-count"><b>{known?summary.passed+' / '+summary.applicable:'—'}</b><span>{known?'passed':'unknown'}</span></div>
 <div className="gdv-summary">
 <h2>{caption}</h2>
 <p>{outstanding.slice(0,2).map(c=>{
  const reason=c.state==='Test needed'?'test':c.state==='Needs review'?'review':c.state
  return [c.id,[c.targets.map(targetName).join(' + '),reason].filter(Boolean).join(' ')].join(' · ')
 }).join(' / ')}{outstanding.length>2&&' + '+(outstanding.length-2)}</p>
 <div className="gdv-bars" aria-hidden="true">{criteria.slice(0,20).map(c=><i key={c.id} data-status={c.state}/>)}</div>
 </div>
 <div className="gdv-revision">{demo?'Demo revision':'Revision'}<b>{page.displayRevision||page.revision||'Unknown'}</b></div>
 {control('goal','Goal outcome')}</>}
 </div>
}

function Criteria({screen,show}){
 const api=useDevelopment()
 const {pageData:page,data,demo}=api
 const mobile=screen==='phone'
 const roles=data.requirements.roles.map(r=>r.name||r.id).join(', ')
 const project=page.scope.targets.map(targetName).join(' + ')
 return <div className="gdv-box gdv-list">
 <div className="gdv-caption"><h2>Acceptance criteria</h2><span>{mobile?page.work?.id:[roles,project].filter(Boolean).join('  /  ')}</span></div>
 <div className="gdv-rows">
 {page.criteria.map(c=>{
  const selected=c.id===page.selected?.id
  const title=mobile&&demo&&page.example&&shortNames[c.id]||c.text||c.id
  const cases=c.caseIds.join(', ')||(c.state==='Test needed'?'No case':'No confirmed case')
  return <button key={c.id} data-return={'validation-'+c.id} data-criterion={c.id} data-status={c.state}
   aria-pressed={selected} aria-controls="gdv-inspector"
   onClick={()=>selected?show('evidence'):changeValidation(api,'select',c.id)}>
   <b>{c.id}</b><span>{title}<small>{[c.targets.map(targetName).join(' + '),cases].filter(Boolean).join('  ·  ')}
   {!mobile&&c.kind&&' / '+c.kind}</small></span>
   <span className="gdv-status">{c.state}</span>
   {!mobile&&<span aria-hidden="true">›</span>}
  </button>
 })}
 </div>
 {screen==='desktop'&&<p>Choose a criterion to inspect its latest result.</p>}
 </div>
}

const steps={baseline:['fail','Simulate failure'],failed:['repair','Review repair'],repair:['finish','Finish repair'],
 finished:['retest','Simulate retest'],retested:['log','Retest log']}
function Inspector({screen,control}){
 const api=useDevelopment()
 const {pageData:page,demo,openStageWorkspace}=api
 const {selected:c,actions,selection,stage}=page
 if(!c)return <div className="gdv-box gdv-inspector" id="gdv-inspector">
 <Empty>{page.actionReason||page.reason||'Choose a criterion to inspect its results.'}</Empty></div>
 const desktop=screen==='desktop',mobile=screen==='phone'
 const checks=selectedChecks(page)
 const target=c.targets.find(t=>t.platformId===selection.target)
 const selectedCheck=checks.length===1&&checks[0]
 const status=c.required&&target&&selectedCheck?selectedCheck.state:c.state
 const key=[c.id,target?targetName(target):c.targets.map(targetName).join(' + '),c.caseIds.join(', ')].filter(Boolean).join(mobile?' · ':'  /  ')
 const mobileExample=demo&&page.example&&c.id==='AC-2'
 const reason=(c.required&&target&&c.targets.length>1&&selectedCheck?.reason)||c.reason||selectedCheck?.reason
 const secondary=mobileExample&&stage==='baseline'?'A Web result cannot show where playback resumed on Mobile.':c.expected
 const task=actions.task,taskId=task?.params?.task
 const item=c.tasks.find(t=>t.id===taskId)
 const next=mobileExample&&steps[stage]
 const extra=next&&(page.canSimulate||next[0]==='log')
 return <div className="gdv-box gdv-inspector" id="gdv-inspector" aria-live="polite">
 <div className="gdv-caption">{desktop?<h2>Selected criterion</h2>:<b>{key}</b>}
 <span className="gdv-chip gdv-status" data-status={status}>{status}</span></div>
 <div className="gdv-detail">
 {desktop&&<b>{key}</b>}
 {!mobile&&<h3>{c.text||c.id}</h3>}
 {c.targets.length>1&&<div className="gw-bar">
 {c.targets.map(t=><Button key={t.platformId} data-target={t.platformId} aria-pressed={selection.target===t.platformId}
 disabled={t.unavailable} onClick={()=>changeValidation(api,'select',c.id,t.platformId)}>{targetName(t)}</Button>)}
 </div>}
 <p>{reason||c.text}</p>
 {secondary&&secondary!==reason&&<p>{secondary}</p>}
 </div>
 <div className="gdv-actions">
 {control('evidence','Open evidence','primary')}
 {task?<Button kind="gdv-task" href={intentURL(task,demo)} data-return="validation-task">
 {desktop?<><span>{taskId} {item?.title||c.text}</span><small>Related task  /  Open Quick view</small>
 <span aria-hidden="true">›</span></>:taskId+'  /  Task'}</Button>:
 c.repairLinks.length>1?control('tasks','Choose task'):<small>No linked task</small>}
 {extra?next[0]==='log'?control(...next):
 <Button data-return={'validation-'+next[0]} onClick={()=>changeValidation(api,next[0])}>{next[1]}</Button>:
 control('review','Review scope')}
 <Button data-return="validation-quality" disabled={!actions.workspace} kind="gdv-quality"
 aria-label={demo?'View all in Quality · simulation':'View all in Quality in a new tab'}
 onClick={()=>openStageWorkspace(actions.workspace)}>{desktop?'View all in Quality  ↗':'Quality ↗'}</Button>
 </div></div>
}

function Tools({screen,control}){
 const {openStageContext}=useDevelopment()
 const desktop=screen==='desktop',mobile=screen==='phone'
 return <div className={'gdv-footer'+(desktop?' gdv-box':'')}>
 {desktop?<div><h2>Verification scope</h2><p>Behavior, UI, integration, data, regression, security and performance.</p></div>:
 mobile?control('map','Map'):<Button onClick={openStageContext} aria-haspopup="dialog">Path</Button>}
 {!mobile&&control('checks','Checks')}
 {control('notes','Notes')}{control('related',mobile?'Related':'Related work')}
 {mobile?control('handoff','Handoff'):control('find',desktop?'Find':'Search')}
 </div>
}

export default function FinalValidation(){
 const {pageData:page,open,url}=useDevelopment()
 const screen=useSyncExternalStore(subscribe,layout)
 const show=name=>open(dialogs[name],<ValidationPanel kind={name} show={show}/>)
 const control=(name,label,kind='')=><Button kind={kind} aria-haspopup="dialog" data-return={'validation-'+name}
  onClick={()=>show(name)}>{label}</Button>
 useEffect(()=>{
  function shortcut(event){
   if(event.defaultPrevented||event.repeat||event.isComposing||event.ctrlKey||event.altKey||event.metaKey||
    event.target.closest('input,select,textarea,[contenteditable=true]')||document.querySelector('#gw dialog[open]'))return
   const name={e:'evidence',m:'map',v:'views'}[event.key.toLowerCase()]
   const trigger=name&&document.querySelector('.gdv [data-return="validation-'+name+'"]')
   if(!trigger||trigger.disabled)return
   event.preventDefault()
   trigger.focus({preventScroll:true})
   trigger.click()
  }
  window.addEventListener('keydown',shortcut)
  return ()=>window.removeEventListener('keydown',shortcut)
 },[])
 const {summary,selection}=page
 const progress=summary.passed!=null&&summary.applicable!=null?summary.passed+'/'+summary.applicable:null
 return <div className="gdv" data-stage={page.stage} data-state={page.state} data-progress={progress}
  data-revision={page.revision} data-selected-criterion={selection.criterion} data-selected-target={selection.target}>
 <Header screen={screen} control={control}/>
 <div className="gdv-content">
 {page.actionReason&&<p role="status">{page.actionReason}</p>}
 {page.issues.map((issue,i)=><p role="status" key={i}>{issue.reason}</p>)}
 {!page.criteria.length?<div className="gdv-box gdv-empty">
 <Empty>{page.state==='pending'?'Waiting for validation records…':page.reason||'No criteria are available for this development.'}</Empty>
 <div className="gw-bar"><Button href={url('all-developments')}>All Developments</Button>
 {page.work&&screen==='phone'&&control('checks','Checks')}</div></div>:<>
 <Outcome mobile={screen==='phone'} control={control}/>
 <div className="gdv-columns"><Criteria screen={screen} show={show}/><Inspector screen={screen} control={control}/></div>
 </>}
 <Tools screen={screen} control={control}/>
 </div></div>
}

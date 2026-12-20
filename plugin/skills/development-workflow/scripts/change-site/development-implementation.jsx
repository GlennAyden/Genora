import React,{useEffect,useState,useSyncExternalStore} from 'react'
import {useDevelopment} from './development-ui.jsx'
import {Button} from './workspace-ui.jsx'
import {useSimulation} from './workspace-simulation-tools.jsx'
import {selectImplementation} from './development-data.mjs'
import {ExecutionFocus} from './development-implementation-focus.jsx'
import {ImplementationPanel,TaskList,panelTitles,ratio} from './development-implementation-panels.jsx'
import './development-implementation.css'

const mobile=matchMedia('(max-width:729px)'),desktop=matchMedia('(min-width:1100px)')
function subscribe(fn){
 for(const m of [mobile,desktop])m.addEventListener('change',fn)
 return ()=>{for(const m of [mobile,desktop])m.removeEventListener('change',fn)}
}
const sizeOf=()=>mobile.matches?'phone':desktop.matches?'desktop':'tablet'

function Guide({show}){
 return <Button kind="gdi9-guide" aria-keyshortcuts="G" data-return="implementation-guide" aria-haspopup="dialog" onClick={()=>show('guide')}>Guide</Button>
}
function StageActions({small}){
 const {pageData:page,follow}=useDevelopment()
 const {planning,validation}=page.actions
 return <>
 <Button kind="gdi9-plan" data-return="implementation-planning" aria-keyshortcuts="P"
 disabled={!planning} onClick={()=>follow(planning)}>Planning</Button>
 <Button kind={'gdi9-validation'+(small?'':' primary')} data-return="implementation-validation" aria-keyshortcuts="F"
 disabled={!validation} onClick={()=>follow(validation)}>
 {small?'Validation':'Final validation'}{page.example&&page.stage==='confirmed'&&' · '+page.revision}</Button>
 </>
}
function Header({size,show}){
 const {pageData:page,demo,toggleTheme,light,openStageViews,openStageWorkspace,openSettings}=useDevelopment()
 const {change}=useSimulation()
 const {work,scope,goal}=page
 const wide=size==='desktop',small=size==='phone'
 const mode=demo?'Simulation':'Read only'
 const title=work?.title||page.title||'Development'
 const crumb=wide?['Development',title,work?.id]:[work?.id,small?mode:title]
 const next=wide?'Tablet':small?'Desktop':'Mobile'
 function views(){
  if(!demo)return openStageViews()
  change({viewport:next})
  openSettings('Developer Tools')
 }
 const progress=ratio(scope?.progress)
 const criteria=goal?.total!=null&&goal.passed!=null?goal.passed+'/'+goal.total+' criteria':'Criteria unavailable'
 const goalStatus=goal?.passed!=null&&goal.total!=null&&goal.passed<goal.total?'Goal open':'Review goal'
 const tasks=progress?[progress+' tasks',scope.remaining!=null?scope.remaining+' left':null].filter(Boolean).join('  ·  '):'Progress unavailable'
 return <>
 <div className="gdi9-top">
 <button data-return="implementation-flow" aria-haspopup="dialog" onClick={()=>show('flow')}>{crumb.filter(Boolean).join(wide?'　 /　 ':small?' / ':'　/　')}</button>
 {wide&&<Button kind="gdi9-workspace" data-return="implementation-workspace" onClick={()=>openStageWorkspace(page.actions.workspace)}
  aria-label={demo?'Workspace preview':'Open Workspace in a new tab'}>Workspace ↗</Button>}
 {!small&&<Button kind="gdi9-handoff" data-return="implementation-handoff" aria-haspopup="dialog" onClick={()=>show('handoff')}>Handoff</Button>}
 <Button kind="gdi9-theme" data-return="implementation-theme" aria-keyshortcuts="L" onClick={toggleTheme}>{light?'Dark':'Light'}</Button>
 <Button kind="gdi9-views" data-return="implementation-views" aria-keyshortcuts="V" onClick={views} aria-haspopup="dialog"
  title={demo?'Preview '+next+' in Developer Tools':'Stage views'}>{demo?(next==='Mobile'?'Phone':next)+' ›':'Views'}</Button>
 {!small&&<Guide show={show}/>}
 </div>
 <div className="gdi9-title"><h1>Implementation</h1>
 {small?<Button kind="selected" data-return="implementation-tasks" aria-keyshortcuts="T" aria-haspopup="dialog"
 onClick={()=>show('tasks')}>Tasks {progress}</Button>:<><span className="gdi9-badge">{mode}</span><StageActions/></>}</div>
 <p className="gdi9-summary" aria-live="polite">{small?title+'  ·  ':tasks+'　 /　 '}{criteria}  ·  {goalStatus}</p>
 </>
}
function Bottom({small,show}){
 const {demo}=useDevelopment()
 function trigger(kind,label){
  return <Button data-return={'implementation-'+kind} aria-haspopup="dialog" onClick={()=>show(kind)}>{label}</Button>
 }
 return <>
 {small&&<div className="gdi9-links"><StageActions small/></div>}
 <div className="gdi9-bottom">
 {small?<Guide show={show}/>:trigger('links','Stage links')}
 {trigger('actual','Plan vs actual')}
 {small?trigger('more','More'):<>{trigger('checks','Checks')}{trigger('examples',demo?'Examples':'Sources')}{trigger('goal','Goal status')}</>}
 </div></>
}

function useShortcuts(page,small){
 useEffect(()=>{
  function key(e){
   if(e.defaultPrevented||e.repeat||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey||e.isComposing||
    e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('#gw dialog[open]'))return
   const k=e.key.toLowerCase()
   const name=({g:'guide',l:'theme',v:'views',q:'quick',e:'evidence',p:'planning',f:'validation',n:'step4',t:small?'tasks':'all'})[k]||
    (page.example&&!small&&/^[0-9]$/.test(k)?'T'+String(Number(k)||10).padStart(2,'0'):null)
   if(!name)return
   const trigger=document.querySelector('.gdimplementation [data-return="implementation-'+name+'"]')
   if(trigger&&!trigger.disabled){e.preventDefault();trigger.focus();trigger.click()}
  }
  window.addEventListener('keydown',key)
  return ()=>window.removeEventListener('keydown',key)
 },[page,small])
}

export default function Implementation(){
 const {pageData:page,demo,open,close,url,setImplementationSelection}=useDevelopment()
 const [error,setError]=useState(null)
 const size=useSyncExternalStore(subscribe,sizeOf),small=size==='phone'
 const {scope,focus,stage,selectedAttemptId,latestAttemptId,example,reason,state}=page
 useShortcuts(page,small)
 function apply(action,attemptId=selectedAttemptId){
  if(!demo||!example)return
  const next=selectImplementation(page,{action,taskId:focus?.taskId,attemptId,baseRevision:page.revision})
  close()
  if(next.actionReason||!next.selection){
   setError(next.actionReason||'The selected example is unavailable.')
   return
  }
  setError(null)
  if(action==='reset')setImplementationSelection(null,'reset')
  else setImplementationSelection(next.selection,action,next)
 }
 function show(kind){
  open(kind==='examples'&&!demo?'Sources':panelTitles[kind],<ImplementationPanel key={kind} kind={kind} show={show} apply={apply}/>)
 }
 const hasTasks=page.execution.length>0
 return <div className="gdimplementation" data-state={state} data-stage={stage} data-progress={ratio(scope?.progress)}
  data-task={focus?.taskId} data-step={focus?.stepId} data-revision={page.revision} data-attempt={selectedAttemptId}
  data-latest={latestAttemptId} data-historical={page.historical} data-remaining={scope?.remaining}>
 <Header size={size} show={show}/>
 {(error||page.actionReason)&&<p role="alert">{error||page.actionReason}</p>}
 {hasTasks&&reason&&<p role="status">{reason}</p>}
 <div className={hasTasks?'gdi9-grid':undefined}>
 {!small&&hasTasks&&<TaskList/>}
 {focus?<ExecutionFocus small={small} show={show} apply={apply}/>:<div className="gdi9-empty" aria-busy={state==='pending'}>
 <h2>{state==='pending'?'Loading implementation':hasTasks?'No task selected':'No tasks available'}</h2>
 <p>{!hasTasks&&reason||'Select a development or inspect a task to review its recorded progress.'}</p>
 <div className="gw-bar"><Button href={url('all-developments')}>All Developments</Button>
 <Button data-return="implementation-links-empty" onClick={()=>show('links')}>Stage links</Button></div>
 </div>}
 </div>
 <Bottom small={small} show={show}/>
 </div>
}

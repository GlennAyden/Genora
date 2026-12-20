import React,{useLayoutEffect,useRef,useState} from 'react'
import {useDevelopment,usePageState} from './development-ui.jsx'
import {Card,TaskBody,join,tone} from './development-task-detail-panels.jsx'
import './development-task-detail.css'

const tabs=['steps','evidence','links']
const caption={steps:'Steps',evidence:'Evidence',links:'Links'}
function Tabs({tab,choose}){
 function move(e){
  const i=tabs.indexOf(tab)
  const next={ArrowLeft:(i+2)%3,ArrowRight:(i+1)%3,Home:0,End:2}[e.key]
  if(next==null)return
  e.preventDefault()
  e.currentTarget.children[next].focus()
  choose(tabs[next])
 }
 return <div className="gdt-tabs" role="tablist" aria-label="Task detail" onKeyDown={move}>
 {tabs.map(k=><button key={k} id={'gdt-'+k} role="tab" aria-selected={tab===k}
  tabIndex={tab===k?0:-1} aria-controls="gdt-content" onClick={()=>choose(k)}>{caption[k]}</button>)}
 </div>
}

function TaskHeader({page:d}){
 const {demo,closeTask}=useDevelopment()
 const {task:t,detail,selectedAttemptId:id,latestAttemptId}=d
 const status=t?.label||t?.status
 const attempt=id&&((latestAttemptId&&id!==latestAttemptId?'Historical attempt ':'Attempt ')+id)
 const step=detail?.stepPosition&&detail.stepTotal?'Step '+detail.stepPosition+' of '+detail.stepTotal:null
 return <>
 <div className="gdt-top">
 <div className="gdt-crumb">{[demo?'SIMULATION':'TASK',t?.changeId,t?.id].filter(Boolean).map((v,i)=><span key={i}>{v}</span>)}</div>
 <button className="gdt-close" aria-label="Close task" onClick={closeTask}>×</button>
 </div>
 <div className="gdt-heading">
 <h2 id="gdt-title" tabIndex={-1}>{t?.title||(d.state==='pending'?'Loading task…':'Task unavailable')}</h2>
 {detail?.goal&&<p className="gdt-goal">{detail.goal}</p>}
 {t&&<div className="gdt-state"><span data-tone={tone(status)}>{status}</span>
 <span>{join(attempt,step)||t.target}</span></div>}
 </div>
 </>
}

// Store only local view keys, focus position and scroll offset. A new revision
// must not restore the index of an old step against a different sequence.
export default function TaskDetail(){
 const {pageData:d,taskTab,data,closeTask,backTask,hasParentTask,entry,viewState}=useDevelopment()
 const {task,detail,latestAttemptId,selectedAttemptId}=d
 const historical=selectedAttemptId!==latestAttemptId
 const restricted=d.availability.evidence==='denied'
 const root=useRef(null),list=useRef(null)
 const initial=tabs.includes(taskTab)?taskTab:'steps'
 const scope='task-view:'+JSON.stringify([data.snapshot.revision,task?.id,selectedAttemptId])
 const [tab,setTab]=usePageState(scope+':tab',initial)
 const [path,setPath]=usePageState(scope+':path',[])
 const [scroll,setScroll]=useState(null)
 const pane=path.at(-1)
 const key=entry+'|'+scope+':'+JSON.stringify([tab,path])
 const position=()=>viewState.get(key)||{}
 function remember(part){viewState.set(key,{...position(),...part})}
 function show(kind,index){
  const next={kind,index}
  const previous=path.findIndex(p=>p.kind===kind&&p.index===index)
  setPath(previous<0?[...path,next]:path.slice(0,previous+1))
 }
 function choose(next){
  setPath([])
  setTab(next)
  if(next===tab&&!pane)list.current.scrollTop=0
 }
 const back=()=>setPath(path.slice(0,-1))
 const repair=!restricted&&!historical&&(detail?.reopenedByAttemptId||d.steps.some(s=>s.current&&s.repair))
 const primary=pane?[path.length>1?'Back':'Back to '+tab,back]:
  tab!=='steps'?['Back to steps',()=>choose('steps')]:
  hasParentTask?['Back to previous task',backTask]:
  repair?['Review repair',()=>show('repair')]:
  task&&!restricted&&d.attempts.length?['View evidence',()=>choose('evidence')]:['Close',closeTask]

 useLayoutEffect(()=>{
  const el=root.current
  el.showModal()
  el.querySelector('h2').focus({preventScroll:true})
  return ()=>el.close()
 },[])
 useLayoutEffect(()=>{
  const el=list.current
  const {top=0,focus}=position()
  el.scrollTop=top
  if(!root.current.querySelector('[role=tab]:focus')){
   const target=focus!=null&&el.querySelectorAll('button,a')[focus]
   if(target)target.focus({preventScroll:true})
   else if(pane)el.focus({preventScroll:true})
  }
  function update(){
   const max=el.scrollHeight-el.clientHeight
   setScroll(max<=1?null:el.scrollTop>=max-1?'top':'more')
   remember({top:el.scrollTop})
  }
  update()
  const resize=new ResizeObserver(update)
  resize.observe(el)
  el.addEventListener('scroll',update)
  return ()=>{resize.disconnect();el.removeEventListener('scroll',update)}
 },[key,d])
 function keyboard(e){
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.defaultPrevented||!task)return
  const next={s:'steps',e:'evidence',l:'links'}[e.key.toLowerCase()]
  if(next){
   e.preventDefault()
   root.current.querySelector('#gdt-'+next).focus()
   choose(next)
  }
 }
 return <dialog ref={root} className="gd-task-dialog" aria-labelledby="gdt-title" data-tab={tab}
  data-task-id={task?.id} data-attempt={selectedAttemptId} data-latest={latestAttemptId}
  onCancel={e=>{e.preventDefault();if(pane)back();else closeTask()}} onKeyDown={keyboard}>
 <TaskHeader page={d}/>
 {task&&<Tabs tab={tab} choose={choose}/>}
 <div className="gdt-content" id="gdt-content" ref={list} role={task?'tabpanel':'status'} tabIndex={0}
  aria-labelledby={task?'gdt-'+tab:undefined} aria-busy={d.state==='pending'} data-panel={pane?.kind||tab}
  onFocus={e=>{if(e.target!==list.current)remember({focus:Array.from(list.current.querySelectorAll('button,a')).indexOf(e.target)})}}>
 {data.snapshot.offline&&<Card title="Offline" text={join('Local snapshot',data.snapshot.revision)}/>}
 {d.reason&&<Card title={task&&!restricted?'Check the selection':null} text={d.reason} tone="warning"/>}
 {!task&&!d.reason&&<Card text={d.state==='pending'?'Loading task details…':'A unique task could not be found in this scope.'}/>}
 {task&&<TaskBody page={d} tab={tab} pane={pane} show={show}/>}
 {hasParentTask&&(pane||tab!=='steps')&&<button className="gdt-back" onClick={backTask}>← Back to previous task</button>}
 </div>
 <div className="gdt-hint">
 {scroll&&<button onClick={()=>{const el=list.current;el.scrollTop=scroll==='top'?0:el.scrollTop+Math.max(75,el.clientHeight-75)}}>
 {scroll==='top'?'Back to top  ↑':'Scroll for more  ↓'}</button>}
 <span>Esc  {pane?'Back':'Close'}</span>
 </div>
 <button className="gdt-primary" onClick={primary[1]}>{primary[0]}</button>
 </dialog>
}

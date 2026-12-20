import React,{useEffect,useRef} from 'react'
import {Button} from './workspace-ui.jsx'
import {useDevelopment,usePageState} from './development-ui.jsx'
import {intentURL} from './development-route.mjs'
import {Guidance,SummarySheet,RequestSheet,TaskSheet,PlanSheet,WorkSheet,IssueSheet,ProjectHealthSheet,
 MilestoneSheet,DependencySheet,ActivitySheet,ReadinessSheet} from './development-overview-panels.jsx'
import './development-overview.css'

const categories=[
 ['active','Active','Open work','Active work includes developments waiting for a decision or a prerequisite.'],
 ['planned','Planned','Not started','Planned developments have not started yet.','info'],
 ['blocked','Blocked','Included in active','Blocked work is already included in Active. It does not add to the total.','attention'],
 ['completed','Completed','Verified work','This count covers completed developments. Finished tasks alone do not close a development.','good']
]
const unavailable={
 pending:'Loading records…',partial:'Some records are missing or ambiguous.',unavailable:'Records have not been reported.'
}
function Arrow({up=false,back=false,css=''}){
 return <span className={'gdo-arrow '+css} aria-hidden="true">
 <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
 <path d="M3 10h14m-6-6 6 6-6 6" transform={up?'rotate(-45 10 10)':back?'rotate(180 10 10)':undefined}/>
 </svg></span>
}
function Badge({children,tone,css=''}){
 return <span className={'gdo-badge '+css} data-tone={tone}>{children}</span>
}
function Header(){
 const {data,demo,preview,open,url}=useDevelopment()
 return <header className="gdo-head">
 <div><h1>Development</h1><small className="gdo-path">{data.project.title}<span>/</span>
 {demo?<><b className="gdo-desktop">Overview</b><b className="gdo-small">Simulation</b></>:'Overview'}</small></div>
 <div className="gdo-controls">
 {demo&&<Badge tone="good">Simulation</Badge>}
 <Button aria-haspopup="dialog" data-return="preview-states" onClick={preview}>Preview states <span aria-hidden="true">⌄</span></Button>
 <Button kind="gdo-help" data-return="guide" onClick={()=>open('How it works',<Guidance/>)}>How it works</Button>
 </div>
 <Button kind="gdo-small" href={url('all-developments')} data-return="all-work">All work</Button>
 </header>
}
function WorkSummary(){
 const {open,pageData:{summary}}=useDevelopment()
 return <section aria-label="Work summary" className="gdo-summary">{categories.map(([bucket,caption,short,note,tone])=>{
  const count=summary[bucket]
  return <button key={bucket} data-return={'summary-'+bucket} aria-haspopup="dialog"
   onClick={()=>open(caption+' work',<SummarySheet {...{bucket,caption,note,count}}/>)}>
   <strong data-tone={tone}>{count??'—'}</strong>
   <span>{caption}<small className="gdo-desktop">{short}</small>{bucket==='blocked'&&<small className="gdo-small">Within Active</small>}</span>
   <Arrow up css="gdo-desktop"/>
  </button>
 })}</section>
}

function Bar({progress:p,segmented=false}){
 if(p?.percent==null)return null
 const segments=segmented&&p.total>0&&p.total<=24
 return <>
 {segments&&<span aria-hidden="true" className="gdo-bar gdo-steps">{Array.from({length:p.total},(_,i)=>
  <i key={i}>{i<p.done&&<b/>}</i>)}</span>}
 <span aria-hidden="true" className={'gdo-bar'+(segments?' gdo-solid':'')}><i><b style={{width:p.percent+'%'}}/></i></span></>
}
function FocusProgress({focus:f,stage,tone}){
 const p=f.progress
 return <div className="gdo-progress">
 <div className="gdo-amount">
 <span className="gdo-phone" data-tone={tone}>{stage}</span>
 {p&&<><span className="gdo-wide">{p.done} of {p.total} {f.progressBasis==='scope'?'tasks in scope':'tasks'}</span>
 <span className="gdo-phone">{p.done} / {p.total}{f.progressBasis==='scope'?' in scope':''}{p.percent!=null&&'　·　'+p.percent+'%'}</span>
 <span className="gdo-wide">{p.percent==null?'Not assessed':p.percent+'%'}</span></>}
 </div>
 <Bar progress={p} segmented/>
 </div>
}
function TaskPeek(){
 const {pageData:{taskPeek:t},open}=useDevelopment()
 const task=t?.task
 if(!task)return null
 const taskTitle=/^T\d+$/.test(task.id)?'Task '+task.id.slice(1):task.id
 const attempt=t.attempt&&(/^\d+$/.test(t.attempt)?t.attempt.replace(/^0+(?=\d)/,''):t.attempt)
 return <button className="gdo-task" aria-label={task.status==='In progress'?'Active task':'Task preview'} aria-haspopup="dialog" data-return="task-peek"
  onClick={()=>open(task.title,<TaskSheet/>)}>
 <span><span>{task.title}</span><span className="gdo-attempt gdo-wide">{taskTitle}{attempt&&'　/　Attempt '+attempt}</span>
 <Arrow css="gdo-phone"/></span>
 <span><span>{t.stepPosition&&<>Step {t.stepPosition}<span className="gdo-wide"> of {t.stepTotal}</span>　·　</>}
 {t.step||task.status}</span><Arrow css="gdo-wide"/></span>
 </button>
}

function Focus(){
 const {demo,open,url,pageData:{focus:f,focusState:s,actions:a,taskPeek:t,availability}}=useDevelopment()
 const state=availability.focus
 if(!f)return <section className="gdo-card gdo-focus">
 <div className="gdo-kicker"><span>Current focus</span></div>
 <h2>{s.kind==='conflict'||state==='unavailable'?'Focus unavailable':state==='pending'?'Loading focus…':'No active focus'}</h2>
 <p className="gdo-message">{s.kind==='conflict'?s.reason:unavailable[state]||s.reason}</p>
 <div className="gdo-actions"><Button kind="primary" href={url('all-developments')} data-return="find-work">All developments</Button>
 <Button href={url('roadmap')} data-return="project-roadmap">Project roadmap</Button></div></section>
 const stage=f.stage||f.status
 const tone=['decision','blocked'].includes(s.kind)?'attention':s.kind==='active'?'good':'info'
 const title=f.source==='recommended'?'Recommended focus':f.source==='selected'?'Selected focus':'Current focus'
 const primary=intentURL(a.continue,demo)
 const label={decision:'Review decision',blocked:'Review blocker',evidence:'Review evidence',planned:'Review plan'}[s.kind]||
  (a.continue?.page==='implementation'?'Continue development':a.continue?.page==='task-detail'?'Task detail':'Review development')
 const request=t?.requestExcerpt
 const showTask=!!t?.task&&!['blocked','decision'].includes(s.kind)
 return <section aria-label="Focus" className="gdo-card gdo-focus">
 <div className="gdo-kicker"><span>{title}</span>{f.changeId&&<span className="gdo-id">{f.changeId}</span>}
 {stage&&<Badge tone={tone} css="gdo-wide">{stage}</Badge>}</div>
 <h2>{f.title}</h2>
 {request?<button className="gdo-request" data-return="request" aria-haspopup="dialog" onClick={()=>open('Review the request',<RequestSheet/>)}>
 <span className="gdo-wide">“{request}”</span><span className="gdo-phone">{demo?request.replace(/ on my phone(?= where )/i,'').replace(/\.$/,''):request}</span><Arrow up/>
 </button>:f.goal&&<p className="gdo-message">{f.goal}</p>}
 {s.reason&&<p className="gdo-message">{s.reason}</p>}
 {t?.decisionOwner&&<p>Decision owner · {t.decisionOwner}</p>}
 <FocusProgress focus={f} stage={stage} tone={tone}/>
 {showTask&&<TaskPeek/>}
 <div className="gdo-actions">
 {primary?<Button kind="primary" href={primary} data-return="continue">{label}</Button>:<p>{a.continue?.reason||'A next step is not recorded.'}</p>}
 <Button href={intentURL(a.roadmap,demo)||url('roadmap')} data-return="focus-roadmap">
 {a.roadmap?'View roadmap':'Project roadmap'}<Arrow css="gdo-phone"/></Button>
 {a.plan&&<button className={'gdo-link'+(showTask?' gdo-wide':'')} aria-haspopup="dialog" data-return="scope" onClick={()=>open('Review this plan',<PlanSheet/>)}>Plan &amp; scope <Arrow/></button>}
 </div>
 </section>
}

function Attention(){
 const {demo,open,pageData:d}=useDevelopment()
 const [selected,setPage]=usePageState('queue',0)
 const prev=useRef(null),next=useRef(null)
 const size=2,pages=Math.ceil(d.queue.length/size),last=Math.max(0,pages-1)
 const page=Math.min(selected,last)
 useEffect(()=>{if(selected!==page)setPage(page)},[selected,page,setPage])
 function move(to){
  if(to<0||to>last)return
  setPage(to)
  const target=to===last?prev:to===0?next:null
  if(target)requestAnimationFrame(()=>target.current?.focus({preventScroll:true}))
 }
 function turn(e){
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault()
  move(page+(e.key==='ArrowLeft'?-1:1))
 }
 const health=d.projectHealth
 const description=health?.projectQuality?.status||unavailable[d.availability.projectHealth]||'Quality'
 return <section className="gdo-card gdo-queue" aria-labelledby="gdo-attention-title" onKeyDown={turn}>
 <div className="gdo-line"><h2 id="gdo-attention-title">Needs attention
 {pages>0&&<span>{d.queue.length}</span>}</h2>
 {pages>1&&<div className="gdo-pager">
 <span aria-live="polite">{page+1} / {pages}</span>
 <button aria-label="Previous page" ref={prev} disabled={!page} onClick={()=>move(page-1)}><Arrow back/></button>
 <button aria-label="Next page" ref={next} disabled={page===last} onClick={()=>move(page+1)}><Arrow/></button>
 </div>}</div>
 {d.queue.slice(page*size,page*size+size).map((item,i)=>
  <button className="gdo-issue" key={item.id} aria-haspopup="dialog" data-return={['issue',item.ref.kind,item.ref.id,item.target?.platformId,page*size+i].join('-')}
   onClick={()=>open(item.title,<IssueSheet item={item}/>)}>
   <Badge tone={item.reason==='Decision needed'||item.reason==='Blocked'||item.priority==='High'?'attention':'info'}>{item.reason}</Badge>
   <strong>{item.title}<Arrow/></strong>
   {item.impact&&<small>{item.impact}</small>}
  </button>)}
 {(!pages||d.availability.queue==='partial')&&<p className="gdo-message">{unavailable[d.availability.queue]||'No items need attention.'}</p>}
 <div className="gdo-health">
 {demo?<button className="gdo-link" data-return="project-health" aria-haspopup="dialog" onClick={()=>open('Project health',<ProjectHealthSheet/>)}>Project health <Arrow up/></button>:
 <a className="gdo-link" target="_blank" rel="noopener" href={intentURL(d.actions.quality)} aria-label="Project health (opens in a new tab)">Project health <Arrow up/></a>}
 <span>{description}</span></div>
 </section>
}

function ActiveDevelopments(){
 const {url,open,pageData:d}=useDevelopment()
 return <section className="gdo-card gdo-active">
 <div className="gdo-line"><h2>Active developments</h2>
 <a className="gdo-link" href={url('all-developments')} data-return="all-developments">All developments <Arrow/></a></div>
 {d.active.slice(0,4).map(w=>{
  const p=w.progress,focused=d.focus?.changeId===w.id&&d.focusState.kind==='active'&&d.taskPeek?.task
  const waiting=w.bucket==='blocked'&&w.stage?.toLowerCase()==='design decision'
  const stage=waiting?'Needs decision':w.status==='In progress'&&w.stage?w.stage:w.status||w.stage
  const tone=w.bucket==='blocked'?'attention':w.status==='In progress'?'good':w.status==='Needs review'?'info':undefined
  return <button key={w.id} className="gdo-work" aria-haspopup="dialog" data-return={'work-'+w.id}
   onClick={()=>focused?open(focused.title,<TaskSheet/>):open(w.title,<WorkSheet work={w}/>)}>
   <span>{w.title}</span>
   <span className="gdo-work-meter"><Bar progress={p}/>{p?(w.progressBasis==='scope'?'Scope ':'')+p.done+'/'+p.total:'—'}</span>
   <Badge tone={tone}>{stage}</Badge><Arrow/>
  </button>
 })}
 {!d.active.length&&<p className="gdo-message">{unavailable[d.availability.active]||'No active developments.'}</p>}
 </section>
}

function elapsed(at,cutoff){
 if(!at)return 'Time not recorded'
 const minutes=Math.floor((Date.parse(cutoff)-Date.parse(at))/60000)
 if(!Number.isFinite(minutes)||minutes<0||minutes>=1440)return at
 if(minutes<1)return 'Just now'
 return minutes<60?minutes+' min ago':Math.floor(minutes/60)+' h ago'
}

function UpNext(){
 const {open,demo,model,data,pageData:d}=useDevelopment()
 const milestone=d.upcoming[0],dependency=d.dependencies[0],event=d.activity[0]
 const cutoff=data.snapshot.updatedAt||(demo?model.updatedAt:null)
 const items=[]
 if(milestone)items.push(['milestone',milestone.name,milestone.orderConflict?'Milestone · Check order':'Next milestone　·　'+(milestone.dueAt||'Date not set'),
  'Next milestone',<MilestoneSheet item={milestone}/>])
 if(dependency)items.push(['dependency',dependency.title,['Dependency',dependency.reason].filter(Boolean).join('　·　'),
  'Dependency',<DependencySheet item={dependency}/>])
 if(event)items.push(['activity',event.label,(event.at?(event.event.kind==='run'?'Latest evidence':'Latest activity'):'Activity')+'　·　'+elapsed(event.at,cutoff),
  'Activity',<ActivitySheet item={event}/>])
 return <section className="gdo-card gdo-next">
 <div className="gdo-line"><h2>Up next</h2></div>
 {items.map(([key,title,detail,heading,body])=><button key={key} aria-haspopup="dialog" data-return={key} onClick={()=>open(heading,body)}>
 <span>{title}<small>{detail}</small></span><Arrow/></button>)}
 {!items.length&&<p className="gdo-message">{unavailable[d.availability.upcoming]||unavailable[d.availability.activity]||'No upcoming work is recorded.'}</p>}
 </section>
}

function ReleaseReadiness(){
 const {pageData:{release,showRelease,availability},open,demo}=useDevelopment()
 if(!release||!showRelease)return null
 return <section className="gdo-release"><h2>Release readiness</h2>
 {release.platforms.map(p=><span key={p.id} data-tone={['Blocked','Needs review','Needs verification'].includes(p.state)?'attention':undefined}>
 {p.name}　·　{demo&&p.state==='Needs verification'?'Needs review':p.state}</span>)}
 {!release.platforms.length&&<span>{release.state}</span>}
 {unavailable[availability.release]&&<span>{unavailable[availability.release]}</span>}
 <button className="gdo-link" data-return="release" aria-haspopup="dialog" onClick={()=>open('Release readiness',<ReadinessSheet/>)}>Review release checks <Arrow/></button>
 </section>
}

export default function Overview(){
 const {pageData:d,data:{snapshot}}=useDevelopment()
 return <div className="gd-overview">
 <Header/>
 {snapshot.offline&&snapshot.updatedAt&&<p className="gdo-message">Snapshot · {snapshot.updatedAt}</p>}
 {d.issues.filter(issue=>issue.code!=='focus-conflict').map((issue,i)=><p key={i} className="gdo-message" role="status">{issue.reason}</p>)}
 {unavailable[d.availability.summary]&&<p className="gdo-message" role="status">Work summary · {unavailable[d.availability.summary]}</p>}
 <div className="gdo-grid"><WorkSummary/><Focus/><Attention/><ActiveDevelopments/><UpNext/><ReleaseReadiness/></div>
 </div>
}

import React,{useLayoutEffect,useRef} from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment,useRoadmapState} from './development-ui.jsx'
import {intentURL} from './development-route.mjs'
import {Bar,ProgressStrip,RoadmapHeader,TaskFilters,useRoadmap} from './development-roadmap-controls.jsx'
import './development-roadmap.css'

export {ProgressStrip,RoadmapHeader,TaskFilters,useRoadmap}

function OwnerPicker({task,works}){
 const {url}=useDevelopment()
 return <>{task.changeIds.map(change=>works.has(change)&&<Row key={change} title={works.get(change).title} detail={change}
  href={url('task-detail',{change,task:task.id,attempt:task.attemptId})}/>)}</>
}

export function TaskLink({task:t,state:s,origin='roadmap',children,...props}){
 const {open,demo}=useDevelopment()
 const href=intentURL(t.destination,demo)
 const choose=t.changeIds.length>1&&!s.road.scope.changeId
 const Element=href&&!choose?'a':'button'
 return <Element {...props} data-return={origin+'-'+t.id}
  {...(Element==='a'?{href}:{'aria-haspopup':'dialog',onClick:()=>choose?
   open('Choose a development',<OwnerPicker task={t} works={s.works}/>):
   open('Task unavailable',<p>{t.destination?.reason||'A unique task record could not be established.'}</p>)})}>
 {children}</Element>
}

function TaskRow({task:t,state:s}){
 const reasons=s.incoming.get(t.id)||[]
 const after=reasons.filter(e=>!e.issue).map(e=>e.from)
 const issues=reasons.filter(e=>e.issue).map(e=>e.from+' · '+e.issue)
 const detail=[t.target,after.length?'After '+after.join(', '):null,...issues].filter(Boolean).join('  ·  ')
 return <TaskLink state={s} task={t} className="gdm-task" data-task={t.id} data-label={t.label}
  aria-current={s.active?.id===t.id?'true':undefined}>
 <span className="gdm-id">{t.id}</span>
 <span className="gdm-task-name">{t.title}</span>
 <small><span className="gdm-mobile">{t.label}{detail&&'  ·  '}</span>{detail}</small>
 <span className="gdm-status">{t.label}</span><span className="gdm-next" aria-hidden="true">›</span>
 </TaskLink>
}

function GroupActions({group:g,state:s}){
 const {url,demo}=useDevelopment()
 const work=s.works.get(g.changeId)
 const impl=s.road.plan?.implementation
 const destination=work?.id&&work.id===s.work?.id&&g.taskIds.includes(s.active?.id)?intentURL(impl,demo):null
 if(!work&&!g.changeIds.length)return null
 return <div className="gdm-group-actions">
 {work?<Button href={url('development-path',{change:work.id})} data-return={'path-'+g.id}>View path  /  {work.title}</Button>:
 g.changeIds.map(id=><Button key={id} href={url('development-path',{change:id})}>{s.works.get(id)?.title||id}</Button>)}
 {destination&&<Button href={destination} data-return={'implementation-'+g.id}>Implementation  ↗</Button>}
 </div>
}

function Milestone({state:s,group:g,expanded,toggle}){
 const {demo}=useDevelopment()
 const work=s.works.get(g.changeId)
 const p=g.progress
 const progress=p?.total?p.done+' / '+p.total+' done':p?.cancelled?p.cancelled+' cancelled':'No active tasks'
 const caption=work?.title||(g.changeIds.length?g.changeIds.length+' developments':'Project task')
 const stage=demo&&g.stage==='Final validation'?'Validation':demo&&g.stage==='Design decision'?'Design':g.stage
 const note=[stage,g.targetId,g.dueAt].filter(Boolean).join('  /  ')
 return <div className="gdm-group" data-group={g.id}>
 <button className="gdm-fold" data-return={'milestone-'+g.id} onClick={toggle} aria-expanded={expanded}>
 <span className="gdm-marker" aria-hidden="true">{expanded?'▾':'›'}</span>
 <span className="gdm-name">{g.id===g.name?g.name:g.id+'　'+g.name}</span>
 <small>{caption}{note&&<span className="gdm-large">  /  {note}</span>}
 <span className="gdm-mobile">  ·  {progress}</span>
 {g.orderConflict&&' · Conflicting order'}
 {s.filtered&&' · '+g.visibleIds.length+' matching'}</small>
 <span className="gdm-done">{progress}<Bar progress={p}/></span>
 <span className="gdm-mobile gdm-chevron" aria-hidden="true">›</span>
 </button>
 {expanded&&<>
 <div className="gdm-tasks">{g.visibleIds.map(id=><TaskRow key={id} task={s.tasks.get(id)} state={s}/>)}</div>
 <GroupActions group={g} state={s}/>
 </>}
 </div>
}

function Milestones({state:s}){
 const list=useRef(null)
 const groups=s.road.groups.filter(g=>g.visibleIds.length)
 const [folds,setFolds]=useRoadmapState('folds',[])
 const [scroll,setScroll]=useRoadmapState('map-scroll',0)
 const [previous,setPrevious]=useRoadmapState('map-filters',null)
 const selection=JSON.stringify(s.filters)
 const changed=selection!==previous
 useLayoutEffect(()=>{
  if(changed){
   setPrevious(selection)
   setFolds([])
  }
  list.current.scrollTop=changed?0:scroll
 },[selection])
 const overrides=new Map(changed?[]:folds)
 const focus=groups.find(g=>g.visibleIds.includes(s.active?.id))||groups[0]
 const show=(g)=>overrides.get(g.id)??(s.filtered||g===focus)
 function toggle(group){
  overrides.set(group.id,!show(group))
  setFolds([...overrides])
 }
 return <div className="gdm-milestones" role="region" aria-label="Milestones" ref={list}
  aria-busy={s.road.state==='pending'} onScroll={e=>setScroll(e.currentTarget.scrollTop)} tabIndex={0}>
 {groups.map(g=><Milestone key={g.id} state={s} group={g} expanded={show(g)} toggle={()=>toggle(g)}/>)}
 {!groups.length&&<div className="gw-stack">
 <h2>{s.road.state==='pending'?'Loading tasks…':!s.road.scope.valid?'Unavailable development':
 s.road.summary.recordCount==null?'Tasks unavailable':s.filtered?'No matching tasks':'No tasks yet'}</h2>
 {s.filtered&&<div className="gw-bar">{s.filters.query&&<Button onClick={()=>s.update({query:''})}>Clear search</Button>}
 <Button onClick={s.clear}>Clear filters</Button></div>}</div>}
 </div>
}

function DependencyOrder({state:s}){
 const {active:t,road}=s
 if(!t)return null
 // Only show a linear segment within this milestone. The inspector keeps every branch.
 function neighbor(edges,key){
  const local=edges.filter(e=>!e.issue&&!e.external).map(e=>s.tasks.get(e[key])).filter(n=>n&&n.milestoneId===t.milestoneId)
  return local.length===1?local[0]:null
 }
 const before=neighbor(s.incoming.get(t.id)||[],'from')
 const after=neighbor(road.edges.filter(e=>e.from===t.id),'to')
 return <div className="gdm-nodes">
 <h3>Dependency order</h3>
 {[before,t,after].filter(Boolean).map(n=><TaskLink key={n.id} state={s} task={n} origin="dependency"
  aria-current={t===n?'true':undefined} className="gdm-node">
 <span>{n.id}  {n.title}<small>{n.label}{n===t&&n.target&&'  ·  '+n.target}</small></span>
 <span aria-hidden="true">›</span></TaskLink>)}
 </div>
}

function Breakdown({state:s}){
 const {demo,url,route}=useDevelopment()
 const {work,road,active}=s
 const p=work?.progress
 return <aside className="gdm-aside" aria-label="Task breakdown">
 <div className="gdm-info">
 <span className="gdm-tag">{demo?'AI breakdown　/　Simulation':'Task breakdown'}</span>
 {work?<><h2><a href={url(route.change===work.id?'development-path':'roadmap',{change:work.id})}>{work.title}  ↗</a></h2>
 <small>{work.id}{work.stage&&'　/　'+work.stage}</small>
 <Bar progress={p}/>
 {p?.total>0&&<strong>{p.done} / {p.total} tasks complete</strong>}</>:<h2>{road.scope.label}</h2>}
 <p>{road.plan?.reason||active?.blockedReason||'No planning rationale was recorded.'}</p>
 </div>
 <DependencyOrder state={s}/>
 <div className="gdm-actions">
 <Button kind="gdm-chosen" onClick={()=>s.history()}>Attempt history</Button>
 <Button onClick={()=>s.dependencies()}>Dependencies</Button>
 <Button onClick={s.plan}>AI plan</Button>
 </div>
 </aside>
}

export function Status({state:s}){
 const {road:{summary:{progress:p,matched,recordCount},issues=[]}}=s
 return <>
 {s.expired&&<p role="status">The previous milestone is outside this scope. Its filter was cleared.</p>}
 {p&&recordCount!=null&&p.percent==null&&<p role="status">{p.total?'Incomplete task status. Progress unavailable.':'No active tasks.'}</p>}
 {issues.length>0&&<details open={!s.road.scope.valid}><summary>{issues.length} data {issues.length===1?'issue':'issues'}</summary>
 {issues.map((issue,i)=><p key={i}>{issue.reason}</p>)}</details>}
 {s.filtered&&<div className="gdm-results" role="status">{matched??'—'} of {recordCount??'—'} records
 <button onClick={s.clear}>Clear filters</button></div>}
 </>
}

export default function Roadmap(){
 const s=useRoadmap()
 const {recordCount}=s.road.summary
 return <div className="gd-roadmap">
 <RoadmapHeader state={s}/>
 <ProgressStrip state={s}/>
 <Status state={s}/>
 <div className="gdm-main">
 <div className="gdm-track">
 <TaskFilters state={s}/>
 <Milestones state={s}/>
 <div className="gdm-footer">
 <span className="gdm-large">{recordCount??'—'} records  ·  Scroll for milestones<span className="gdm-wide">　/　Cancelled tasks excluded from progress</span></span>
 <Button kind="gdm-compact" onClick={()=>s.dependencies()}><span className="gdm-mobile">Why blocked?</span><span className="gdm-large">Dependencies</span></Button>
 <Button kind="gdm-mobile" onClick={()=>s.history()}>Task history</Button>
 </div>
 </div>
 <Breakdown state={s}/>
 </div>
 </div>
}

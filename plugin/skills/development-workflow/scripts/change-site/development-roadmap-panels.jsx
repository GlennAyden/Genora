import React,{useState} from 'react'
import {Button,Row} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {intentURL} from './development-route.mjs'

export function ScopePicker({scope}){
 const {data,route,url}=useDevelopment()
 const [q,set]=useState('')
 const items=data.allDevelopments.items.filter(w=>w.id&&!w.ambiguous&&!w.identityIssue&&
  [w.id,w.title].some(s=>s?.toLowerCase().includes(q.trim().toLowerCase())))
 const href=change=>url(route.page,{change,mode:route.mode})
 return <div className="gw-stack">
 <input type="search" aria-label="Find a development" value={q} onChange={e=>set(e.target.value)}
  onKeyDown={e=>{if(e.key==='Escape'&&q){e.preventDefault();set('')}}}/>
 <Row href={href()} title="Entire project" current={scope.kind==='project'}/>
 <div>{items.map(w=><Row key={w.id} title={w.title} detail={w.id} current={scope.changeId===w.id} href={href(w.id)}/>)}
 {!items.length&&<p>{q?'No matching developments.':'No developments available.'}</p>}</div>
 </div>
}

export function ProgressRules({road}){
 const {progress:p,recordCount,remaining,matched}=road.summary
 return <div className="gw-stack"><h3>{road.scope.label}</h3>
 <p>Progress is the share of completed tasks among all tasks that have not been cancelled. Filters only change which tasks you see.</p>
 {p&&recordCount!=null?<><dl>
 <div><dt>Records</dt><dd>{recordCount}</dd></div>
 <div><dt>Completed</dt><dd>{p.done} / {p.total}{p.percent!=null&&'  ·  '+percentLabel(p)}</dd></div>
 <div><dt>Remaining</dt><dd>{remaining??'Unknown'}</dd></div>
 <div><dt>Cancelled</dt><dd>{p.cancelled} excluded</dd></div>
 <div><dt>Matching</dt><dd>{matched??'Unknown'}</dd></div></dl>
 {!p.total?<p>No active tasks.</p>:p.percent==null?<p>Some records or statuses are unavailable. A percentage cannot be reported.</p>:
 p.done<p.total&&p.percent===100?<p>Progress rounds to 100%. Tasks are still open.</p>:null}</>:<p>Task totals are unavailable.</p>}
 </div>
}

export function percentLabel(p){
 if(p?.percent==null)return '—'
 return p.percent===100&&p.done<p.total?'<100%':p.percent+'%'
}

export function RoadmapGuide({state}){
 const {url,close,openSettings}=useDevelopment()
 return <div className="gw-stack">
 <p>Choose a development to narrow the roadmap. Expand a milestone to see its tasks. Dependencies show what each task needs and what it holds up.</p>
 <div>
 <Row title="Find a task" onClick={state.search}/>
 <Row title="Filter tasks" onClick={state.filtersDialog}/>
 <Row title="Dependencies" onClick={state.dependencies}/>
 <Row title="Attempt history" onClick={state.history}/>
 <Row title="AI plan" onClick={state.plan}/>
 <Row title="All developments" href={url('all-developments')}/>
 <Row title="Developer Tools" onClick={()=>openSettings('Developer Tools')}/>
 <Row title="Settings" onClick={()=>openSettings()}/>
 </div><Button onClick={close}>Close map</Button>
 </div>
}

export function AttemptHistory({task,road}){
 const {demo}=useDevelopment()
 const href=intentURL(task?.destination,demo)
 const attempts=task?.attempts||[]
 return <div className="gw-stack">
 {task&&<h3>{task.id}　{task.title}</h3>}
 {road.plan?.activeTask===task?.id&&road.plan?.reason&&<p>{road.plan.reason}</p>}
 {attempts.length?<div>{attempts.map(a=><Row key={a.id} title={'Attempt '+a.id}
  detail={[a.status,a.revision].filter(Boolean).join(' · ')} note={a.current?'Current':null}/>)}</div>:
 <p>No attempts recorded for this task.</p>}
 {href&&<Button href={href}>Task detail</Button>}
 </div>
}

export function PlanInspector({road,work}){
 const {demo,url}=useDevelopment()
 const {plan}=road
 const destination=intentURL(plan?.destination,demo)
 const implementation=intentURL(plan?.implementation,demo)
 return <div className="gw-stack">
 {work&&<h3>{work.id}　{work.title}</h3>}
 <p>{plan?.reason||'No planning rationale was recorded for this scope.'}</p>
 {plan?.activeTask&&<p>{plan.activeTask}{plan.attempt?' · Attempt '+plan.attempt:' · No active attempt'}</p>}
 {plan?.source?.id&&<p>Source　{plan.source.id}</p>}
 <div className="gw-bar">
 {work&&<Button href={url('development-path',{change:work.id})}>Development path</Button>}
 {destination&&<Button href={destination}>{plan.destination.page==='planning'?'Planning':'Implementation'}</Button>}
 {implementation&&implementation!==destination&&<Button href={implementation}>Implementation</Button>}
 </div>
 </div>
}

export function Dependencies({road,tasks,task}){
 const {demo,url,open}=useDevelopment()
 const [selected,select]=useState(task?.id||'')
 const current=tasks.get(selected)
 const edges=selected?road.edges.filter(e=>e.to===selected||e.from===selected):road.edges
 const conflicts=road.groups.filter(g=>g.orderConflict)
 return <div className="gw-stack">
 <select value={selected} aria-label="Task dependencies" onChange={e=>select(e.target.value)}>
 <option value="">All dependencies</option>
 {road.tasks.map(t=><option key={t.id} value={t.id}>{t.id} · {t.title}</option>)}
 </select>
 {current&&<p>{[current.id,current.label,current.blockedReason].filter(Boolean).join(' · ')}</p>}
 {conflicts.length>0&&<p>Conflicting order · {conflicts.map(g=>g.name||g.id).join(', ')}</p>}
 {!edges.length&&<p>No dependencies recorded.</p>}
 <div>{edges.map((e,i)=>{
  const other=tasks.get(e.from===selected?e.to:e.from)
  const issue=e.issue?String(e.issue):null
  const label=issue?e.to+' · Prerequisite '+e.from:e.to+' depends on '+e.from
  const note=[issue,e.external&&'Outside this scope',other?.label].filter(Boolean).join(' · ')
  return <Row key={i} title={label} detail={note}
   onClick={other&&!issue?()=>select(other.id):null}/>
 })}</div>
 <div className="gw-bar">
 {selected&&<Button onClick={()=>select('')}>All dependencies</Button>}
 {task&&task.id!==selected&&<Button onClick={()=>select(task.id)}>Back to {task.id}</Button>}
 {current&&intentURL(current.destination,demo)&&<Button href={intentURL(current.destination,demo)}>Open {current.id}</Button>}
 {current&&<Button onClick={()=>open('Attempt history',<AttemptHistory road={road} task={current}/>)}>Attempt history</Button>}
 {road.scope.changeId&&edges.some(e=>e.external)&&<Button href={url('roadmap')}>Entire project</Button>}
 </div></div>
}

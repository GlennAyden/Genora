import React,{useLayoutEffect,useMemo,useRef,useSyncExternalStore} from 'react'
import {Button} from './workspace-ui.jsx'
import {useDevelopment,useRoadmapState} from './development-ui.jsx'
import {selectBoardList} from './development-data.mjs'
import {RoadmapHeader,ProgressStrip,TaskFilters,Status,TaskLink,useRoadmap} from './development-roadmap.jsx'
import TaskTable from './development-board-list-table.jsx'
import './development-board-list.css'

// Adapt the reading order and the table headers along with the layout.
const phone=matchMedia('(max-width:600px), (min-width:851px) and (max-width:930px)')
const tablet=matchMedia('(max-width:1230px)')
const layout=()=>phone.matches?'phone':tablet.matches?'tablet':'desktop'
function subscribe(refresh){
 for(const media of [phone,tablet])media.addEventListener('change',refresh)
 return ()=>{for(const media of [phone,tablet])media.removeEventListener('change',refresh)}
}

function TaskCard({state:s,card}){
 const task=s.tasks.get(card.task)
 const target=card.target?.replace(/\s*\+\s*/g,'+')||card.targetLabels.join('+')
 const after=task.depends.length?'← '+task.depends.join(', '):null
 const note=[card.milestoneId||'No milestone',target,after].filter(Boolean).join(' · ')
 const info=[card.changeIds.join(', '),card.milestone,card.blockedReason].filter(Boolean).join(' · ')
 return <TaskLink state={s} task={task} origin="board" className="gdb-card"
  data-task={task.id} data-label={card.label} draggable={false} title={info||undefined}
  aria-current={task.id===s.active?.id?'true':undefined}>
 <span className="gdb-card-top">{task.id}<span className="gdb-badge">{card.label}</span></span>
 <span className="gdb-title">{task.title}</span>
 <small>{note}</small>
 {info&&<span className="gdb-info">{info}</span>}
 </TaskLink>
}

function StatusColumn({state:s,column,cards}){
 const {state,ids,count}=column
 return <section className="gdb-column" data-column={state} aria-label={state}>
 <h2>{state}<span>{count??'—'}</span></h2>
 {ids.map(id=><TaskCard key={id} state={s} card={cards.get(id)}/>)}
 {!ids.length&&<small>No tasks</small>}
 </section>
}

function StatusBoard({state,view,format}){
 const cards=new Map(view.cards.map(c=>[c.task,c]))
 const columns=new Map(view.columns.map(c=>[c.state,c]))
 const extras=view.columns.filter(c=>!['Planned','In progress','Blocked','Review','Done'].includes(c.state)).map(c=>c.state)
 // Stack shorter columns in the tablet layout. Archives and local statuses always remain reachable.
 const lanes=format==='phone'?[view.columns.map(c=>c.state)]:format==='tablet'?
  [['In progress','Review'],['Blocked','Done',...extras],['Planned']]:
  [['Planned'],['In progress'],['Blocked'],['Review'],['Done',...extras]]
 return <div className="gdb-board">
 {lanes.map((lane,i)=><div key={i}>{lane.map(key=>columns.has(key)&&
  <StatusColumn key={key} state={state} column={columns.get(key)} cards={cards}/>)}</div>)}
 </div>
}

function Empty({state:s}){
 const {state,scope,summary}=s.road
 const title=state==='pending'?'Loading tasks…':!scope.valid?'Unavailable development':
  summary.recordCount==null?'Tasks unavailable':s.filtered?'No matching tasks':'No tasks yet'
 return <div className="gw-stack"><h2>{title}</h2>
 {s.filtered&&s.filters.query&&<div><Button onClick={()=>s.update({query:''})}>Clear search</Button></div>}
 </div>
}

function Results({state:s,view,children}){
 const el=useRef(null)
 const [position,save]=useRoadmapState(view.mode+'-position',{})
 const selection=JSON.stringify(s.filters)
 const visible=useMemo(()=>new Set(view.selection.visibleIds),[view])
 const lost=position.selection===selection&&position.task&&!visible.has(position.task)
 useLayoutEffect(()=>{
  el.current.scrollTop=position.selection===selection?position.top||0:0
  if(lost)el.current.focus({preventScroll:true})
 },[selection,lost])
 function remember(task){
  save({selection,task,top:el.current.scrollTop})
 }
 return <div className="gdb-results" ref={el} tabIndex={0} role="region"
  aria-label={view.mode==='board'?'Task board':'Task list'} aria-busy={s.road.state==='pending'}
  onScroll={()=>remember(position.selection===selection?position.task:null)}
  onFocus={e=>{const task=e.target.closest('[data-task]');if(task)remember(task.dataset.task)}}>
 {lost&&<p role="status">The previously selected task is no longer in these results.</p>}
 {visible.size?children:<Empty state={s}/>}
 </div>
}

function Actions({state:s}){
 const {recordCount}=s.road.summary
 return <div className="gdm-footer">
 <span className="gdm-wide">{recordCount??'—'} tasks　/　Select a task for details　·　Cancelled tasks excluded from progress</span>
 <span className="gdm-tablet">{recordCount??'—'} records  ·  Scroll for milestones</span>
 <Button kind="gdm-compact" onClick={()=>s.dependencies()}><span className="gdm-mobile">Why blocked?</span><span className="gdm-large">Dependencies</span></Button>
 <Button kind="gdm-mobile" onClick={()=>s.history()}>Task history</Button>
 </div>
}

export default function BoardList(){
 const {pageData,route}=useDevelopment()
 const s=useRoadmap()
 const format=useSyncExternalStore(subscribe,layout)
 const view=useMemo(()=>s.filtered||s.filters.sort!=='order'?
  selectBoardList(s.road,{viewMode:route.mode,task:route.task,attempt:route.attempt}):pageData,
  [s.road,s.filtered,s.filters.sort,route,pageData])
 return <div className="gd-roadmap gd-board-list" data-mode={view.mode} data-format={format}>
 <RoadmapHeader state={s}/>
 <ProgressStrip state={s}/>
 <Status state={s}/>
 {view.reason&&<p role="status">{view.reason}</p>}
 <div className="gdb-tools">
 <TaskFilters state={s}/>
 <Button kind="gdm-wide" onClick={()=>s.history()}>Attempt history</Button>
 <Button kind="gdm-wide" onClick={()=>s.dependencies()}>Dependencies</Button>
 </div>
 <Results state={s} view={view}>
 {view.mode==='board'?<StatusBoard state={s} view={view} format={format}/>:<TaskTable state={s} view={view} format={format}/>}
 </Results>
 <Actions state={s}/>
 </div>
}

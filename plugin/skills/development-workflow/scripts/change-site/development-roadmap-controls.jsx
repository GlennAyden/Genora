import {RoadmapReview} from './development-roadmap-review.jsx'
import React,{useMemo,useState} from 'react'
import {Button,Icon,Row} from './workspace-ui.jsx'
import {useSimulation} from './workspace-simulation-tools.jsx'
import {useDevelopment,useRoadmapState} from './development-ui.jsx'
import {selectRoadmap} from './development-data.mjs'
import {AttemptHistory,Dependencies,PlanInspector,ProgressRules,RoadmapGuide,ScopePicker,percentLabel} from './development-roadmap-panels.jsx'

const defaults={query:'',status:'all',milestone:null,ungrouped:false,sort:'order'}
const statuses={all:'All statuses',open:'Open',done:'Done',blocked:'Blocked',reopened:'Reopened',ready:'Ready',review:'Review',cancelled:'Cancelled',planned:'Planned','in progress':'In progress'}
const orders={order:'Dependency order',name:'Task name','most-open':'Most open'}
const index=rows=>new Map(rows.map(item=>[item.id,item]))

// Persist only primitive selections. Each history entry owns its own snapshot.
export function useRoadmap(){
 const {data:{roadmap:source,allDevelopments},route,open,close,go,demo}=useDevelopment()
 const [input,set]=useRoadmapState('filters',defaults)
 const groups=useMemo(()=>index(source.groups),[source])
 const tasks=useMemo(()=>index(source.tasks),[source])
 const statusChoices=useMemo(()=>{
  const choices=new Map(Object.entries(statuses))
  for(const task of source.tasks){
   const label=task.column?.trim()
   if(!label)continue
   const value=label.normalize('NFKC').toLowerCase()
   if(!choices.has(value))choices.set(value,label)
  }
  return choices
 },[source])
 const incoming=useMemo(()=>{
  const byTask=new Map()
  for(const edge of source.edges){
   if(!byTask.has(edge.to))byTask.set(edge.to,[])
   byTask.get(edge.to).push(edge)
  }
  return byTask
 },[source])
 const works=useMemo(()=>index(allDevelopments.items),[allDevelopments])
 const expired=input.milestone&&!groups.has(input.milestone)
 const filters=useMemo(()=>expired?{...input,milestone:null}:input,[expired,input])
 const road=useMemo(()=>selectRoadmap(source,filters),[source,filters])
 const work=works.get(road.plan?.changeId||road.scope.changeId)
 const active=tasks.get(road.plan?.activeTask)
 const filtered=!!(filters.query.trim()||filters.ungrouped||filters.milestone||filters.status!=='all')
 const update=values=>set({...filters,...values})
 function reset(){
  if(route.change)go(route.page,{mode:route.mode},demo,{reset:true})
  else set({...defaults})
 }
 function choose(field,title){
  const options=field==='status'?[...statusChoices]:Object.entries(orders)
  open(title,<>{options.map(([value,label])=>
   <Row key={value} title={label} current={filters[field]===value} onClick={()=>{update({[field]:value});close()}}/>)}</>)
 }
 const state={source,road,tasks,works,groups,work,active,incoming,filters,filtered,expired,update,reset,
  statusTitle:statusChoices.get(filters.status)||filters.status,
  dependencies:(task=active)=>open('Delivery dependencies',<Dependencies {...{road,task,tasks}}/>),
  history:(task=active)=>open('Attempt history',<AttemptHistory {...{road,task}}/>),
  plan:()=>road.plan?.destination?.page==='planning'&&work?.id===road.scope.changeId&&work?
   open('AI plan',<RoadmapReview {...{road,work,update}}/>,true):open('AI plan',<PlanInspector {...{road,work}}/>),
  guide:()=>open('Roadmap map',<RoadmapGuide state={state}/>),
  search:()=>open('Find a task',<FindTask state={state}/>),
  filtersDialog:()=>open('Filter tasks',<Filters state={state}/>),
  statuses:()=>choose('status','Filter by status'),
  order:()=>choose('sort','Order by'),
  milestones:()=>open('Milestones',<Milestones state={state}/>),
  clear:()=>set({...defaults})}
 return state
}

function FindTask({state:{filters,update,source}}){
 const {close}=useDevelopment()
 const [query,set]=useState(filters.query)
 const matches=useMemo(()=>selectRoadmap(source,{...filters,query}).summary.matched,[source,filters,query])
 function change(text){set(text);update({query:text})}
 return <div className="gw-stack">
 <input type="search" aria-label="Find task or ID" placeholder="Find task or ID…" value={query}
  onChange={e=>change(e.target.value)} onKeyDown={e=>{
   if(e.nativeEvent.isComposing)return
   if(e.key==='Escape'&&query){e.preventDefault();change('')}
   if(e.key==='Enter'){e.preventDefault();close()}
  }}/>
 <p role="status">{matches??'—'} matching {matches===1?'task':'tasks'} in this scope</p>
 <div className="gw-bar"><Button kind="primary" onClick={close}>Show results</Button>
 <Button onClick={()=>change('')}>Clear search</Button></div>
 </div>
}

function Filters({state:s}){
 const {close}=useDevelopment()
 return <><Row title="Find task or ID…" note={s.filters.query} onClick={s.search}/>
 <Row title={s.statusTitle} onClick={s.statuses}/>
 <Row title="Milestones" note={s.filters.ungrouped?'No group':s.filters.milestone} onClick={s.milestones}/>
 <Row title="Order" note={orders[s.filters.sort]} onClick={s.order}/>
 <Row title="Clear filters" onClick={()=>{s.clear();close()}}/>
 <Row title="Roadmap map" onClick={s.guide}/></>
}

function Milestones({state:{source,filters,update}}){
 const {close}=useDevelopment()
 function pick(milestone=null,ungrouped=false){update({milestone,ungrouped});close()}
 return <><Row title="All milestones" current={!filters.milestone&&!filters.ungrouped} onClick={()=>pick()}/>
 <Row title="No group" current={filters.ungrouped} onClick={()=>pick(null,true)}/>
 {source.groups.map(g=><Row key={g.id} title={g.id===g.name?g.name:[g.id,g.name].filter(Boolean).join(' · ')} current={g.id===filters.milestone}
  note={g.taskIds.length+(g.taskIds.length===1?' task':' tasks')} onClick={()=>pick(g.id)}/>)}</>
}

export function RoadmapHeader({state:s}){
 const {data,open,openSettings,url,route,demo,preview}=useDevelopment()
 const {change}=useSimulation()
 const {scope}=s.road
 const tools=()=>openSettings('Developer Tools')
 const all=<Button href={url('all-developments')}>All developments<span className="gdm-wide" aria-hidden="true">↗</span></Button>
 const subtitle=<small>{data.project.title}　/　{demo?'AI-generated tasks　·　Simulation':'Development tasks'}</small>
 return <>
 <div className="gdm-top">
 <a href={url('overview')} aria-label="Development overview"><span className="gdm-tablet">Genora Studio</span><span className="gdm-mobile">Genora</span>　/　Development</a>
 <Button kind="gdm-tablet" onClick={preview}>Preview</Button>
 <span className="gdm-tablet">{all}</span>
 <button className="gdm-find" onClick={s.search} data-task-search="" aria-label="Find task or ID" title="Find task or ID" aria-haspopup="dialog"><Icon name="i19"/></button>
 <Button aria-haspopup="dialog" title="Preview Desktop in Developer Tools" onClick={()=>{change({viewport:'Desktop'});tools()}}>Desktop</Button>
 </div>
 <header className="gdm-head"><div><h1>Roadmap{route.page==='board-list'&&(route.mode==='list'?'  /  List':'  /  Board')}</h1>{subtitle}</div>
 <div className="gdm-controls">
 <Button kind="gdm-wide" onClick={s.guide}>Map</Button>
 <Button kind="gdm-wide" onClick={preview}>States</Button>
 <Button kind="gdm-mid" onClick={s.search} data-task-search="" aria-label="Find task or ID">Find task…</Button>
 <Button onClick={tools}>Devices</Button>
 <span className="gdm-wide">{all}</span>
 </div></header>
 <div className="gdm-modes">
 <div role="navigation" aria-label="Task views">{['roadmap','board','list'].map(mode=>{
  const map=mode==='roadmap'
  const current=map?route.page==='roadmap':route.mode===mode
  return <Button key={mode} kind={current?'gdm-chosen':''} aria-current={current?'page':undefined}
   data-return={'mode-'+mode} href={url(map?'roadmap':'board-list',{change:route.change,mode:map?null:mode})}>
   {mode[0].toUpperCase()+mode.slice(1)}</Button>
 })}</div>
 <div className="gdm-mobile">{subtitle}</div>
 <div className="gdm-scope"><Button data-return="roadmap-scope" aria-haspopup="dialog"
  onClick={()=>open('Choose scope',<ScopePicker scope={scope}/>)}>{scope.label||route.change||'Entire project'} <span aria-hidden="true">⌄</span></Button>
 <Button data-return="roadmap-reset" onClick={s.reset}>Reset</Button></div>
 </div>
 </>
}

export function Bar({progress:p}){
 return p?.percent==null?null:<span className="gdm-bar" aria-hidden="true"><span style={{width:(p.total?p.done*100/p.total:0)+'%'}}/></span>
}

export function ProgressStrip({state:{road,update}}){
 const {open}=useDevelopment()
 const {summary:{progress:p,recordCount,remaining},scope}=road
 const known=p&&recordCount!=null
 const completed=known?p.done+' / '+p.total:'—'
 const explain=()=>open('Progress rules',<ProgressRules road={road}/>)
 const status=value=>()=>update({status:value})
 const cards=[
  ['progress',scope.kind==='project'?'Project progress':'Path progress',known?percentLabel(p):'—',explain],
  ['completed','Completed',completed,explain],
  ['remaining','Remaining',remaining??'—',status('open')],
  ['cancelled','Cancelled · excluded',known?p.cancelled:'—',status('cancelled')]]
 return <div className="gdm-metrics" aria-label="Scope progress" role="group">
 {cards.map(([key,title,value,action])=><button key={key} data-metric={key} onClick={action}>
 <span>{title}</span><strong>{value}</strong>{key==='progress'&&known&&<Bar progress={p}/>}</button>)}
 <button className="gdm-mobile" onClick={explain}><strong>{completed} done</strong>
 <span>{remaining??'—'} left  ·  {known?p.cancelled:'—'} cancelled</span>{known&&<Bar progress={p}/>}</button>
 </div>
}

export function TaskFilters({state:s}){
 const {filters:f,groups,update}=s
 return <div className="gdm-tools">
 <Button kind="gdm-wide" onClick={s.search} data-task-search="" aria-label="Find task or ID">{f.query||'Find task or ID…'}</Button>
 <Button kind="gdm-wide" onClick={s.statuses}>{s.statusTitle} <span aria-hidden="true">⌄</span></Button>
 <Button kind="gdm-wide" onClick={s.milestones}>{f.ungrouped?'No group':groups.get(f.milestone)?.name||'Milestones'} <span aria-hidden="true">⌄</span></Button>
 <Button kind="gdm-wide" onClick={s.order}>{f.sort==='order'?'Order':orders[f.sort]} <span aria-hidden="true">↓</span></Button>
 <Button kind="gdm-compact" aria-pressed={f.status==='blocked'} onClick={()=>update({status:f.status==='blocked'?'all':'blocked'})}>Blocked</Button>
 <Button kind="gdm-compact" aria-pressed={f.ungrouped} onClick={()=>update({ungrouped:!f.ungrouped,milestone:null})}>No group</Button>
 <Button kind="gdm-compact" aria-pressed={!s.filtered} onClick={s.filtered?s.clear:s.filtersDialog}>All tasks</Button>
 <Button kind="gdm-tablet" onClick={s.guide}>Map</Button>
 </div>
}

import React,{useEffect,useLayoutEffect,useRef,useSyncExternalStore} from 'react'
import {Button,Empty} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {Route} from './development-requirements-evidence.jsx'
import {openHistory,selectHistory} from './development-change-history-panels.jsx'
import {titles} from './development-route.mjs'
import marks from './development-history-marks.json'
import './development-change-history.css'

const phone=matchMedia('(max-width:600px)'),compact=matchMedia('(max-width:1099px)')
function subscribe(fn){
 for(const q of [phone,compact])q.addEventListener('change',fn)
 return ()=>{for(const q of [phone,compact])q.removeEventListener('change',fn)}
}
const layout=()=>phone.matches?'phone':compact.matches?'tablet':'desktop'
const categories=[['timeline','Timeline','All'],['decisions','Decisions'],['activity','Activity','AI'],['evidence','Evidence','Proof'],['notes','Notes']]
const courseCategories=[['timeline','All events'],['activity','Scope'],['notes','Notes']]

function CoursePath({children='Course path',id='course-path'}){
 const {pageData:page,url}=useDevelopment()
 return <Button href={url('development-path',{change:page.work.id})} data-return={'history-'+id}>{children}</Button>
}

function Trigger({name,kind,children}){
 const api=useDevelopment()
 return <Button kind={kind} data-return={'history-'+name} aria-haspopup="dialog"
  onClick={()=>openHistory(api,name)}>{children}</Button>
}
function Workspace(){
 const {pageData:page,openStageWorkspace,demo}=useDevelopment()
 return <Button data-return="history-workspace" aria-label={demo?'Workspace preview':'Open Workspace in a new tab'}
 onClick={()=>openStageWorkspace(page.actions.workspace)}>Workspace ↗</Button>
}
function Header({screen,course}){
 const api=useDevelopment()
 const {pageData:page,data,demo,url,openStageContext,openStageViews,light,toggleTheme}=api
 const {work}=page
 const desktop=screen==='desktop',mobile=screen==='phone'
 const heading=work?.title||'Select a development'
 const change=<Trigger name="changes">{work?.id||'Choose work'}  ⌄</Trigger>
 const progress=work?.progress
 const tasks=progress?.total!=null&&progress.done!=null&&!progress.unknown?progress.done+' of '+progress.total+' tasks':'Progress unavailable'
 const stage=course?work.stage:data.developmentPath.stages.find(s=>s.key===data.developmentPath.currentStage)?.label||work?.stage
 return <>
 <div className="gdh12-top">
 {desktop?<><a data-return="history-overview" href={url('overview')}>Development</a><span>/</span></>:<>
 <Button aria-label="Stage context" data-return="history-context" aria-haspopup="dialog" onClick={openStageContext}>≡</Button>
 {change}</>}
 {!mobile&&<button className="gdh12-work" data-return="history-work" aria-haspopup="dialog" onClick={()=>openHistory(api,'source')}>
 {heading}{desktop&&work&&<span className="gdh12-chip">{work.id}</span>}</button>}
 {desktop?<>{course?<CoursePath/>:<Trigger name="handoff">Handoff</Trigger>}<Workspace/>
 <Button data-return="history-theme" onClick={toggleTheme}>{light?'Dark':'Light'}</Button></>:
 !mobile&&<Trigger name="map">Map</Trigger>}
 <Button data-return="history-views" aria-haspopup="dialog" onClick={openStageViews}>Views</Button>
 </div>
 <div className="gdh12-intro">
 <div className="gdh12-title"><h1>Change history</h1><span className="gdh12-chip">{demo?'Simulation':'Read only'}</span></div>
 {!mobile&&<div className="gdh12-tools">
 {desktop&&<Trigger name="map">Map</Trigger>}{course?<CoursePath id="course-stage"/>:<Trigger name="states">States</Trigger>}
 {desktop?change:<Trigger kind="gdh12-outline" name="compare">Compare</Trigger>}
 </div>}
 <div className="gdh12-info">
 <button data-return="history-source" aria-haspopup="dialog" onClick={()=>openHistory(api,'source')}>
 {mobile?heading:stage||'Source stage'}</button>
 {work&&<> / {tasks}{!mobile&&<> · {course?'Course catalog required':'Event order shown where timestamps are unavailable'}</>}</>}</div>
 </div>
 </>
}
function Filters({screen,course}){
 const api=useDevelopment()
 const {pageData:page}=api
 return <div className="gdh12-tabs" role="group" aria-label="History categories">
 {(course?courseCategories:categories).map(([id,name,short])=><Button key={id} data-category={id} data-return={'history-filter-'+id}
  aria-pressed={page.selection.category===id}
  onClick={()=>selectHistory(api,{category:id})}>{screen==='phone'&&short||name}</Button>)}
 {screen==='desktop'&&<Trigger name="compare" kind="primary">Compare</Trigger>}
 {screen!=='phone'&&<Trigger name="documents">{course?'Course documents':'Documents'}</Trigger>}
 </div>
}
const demoMark={H10:'gold',H09:'green',H08:'purple',H07:'red',H06:'purple',H05:'purple',H04:'teal',H03:'green',H02:'purple',H01:'blue'}
function tone(item){
 if(item.example&&Object.hasOwn(demoMark,item.id))return demoMark[item.id]
 const label=item.label||item.status||''
 if(/fail|reject/i.test(label))return 'red'
 if(/pass|accept/i.test(label))return 'green'
 if(/evidence|defer|pending/i.test(label))return 'gold'
 if(/dependency/i.test(label))return 'teal'
 return 'purple'
}
function Timeline({mobile,course}){
 const api=useDevelopment()
 const {pageData:page,viewState,entry}=api
 const {visible,selection:s}=page
 const list=useRef(null)
 // Keep scroll local to this entry and view. No event text or search tokens in the key.
 const key=entry+'|history-scroll'
 useLayoutEffect(()=>{
  const n=list.current
  n.scrollTop=viewState.get(key)||0
  return ()=>viewState.set(key,n.scrollTop)
 },[key,viewState])
 useLayoutEffect(()=>{
  const prior=viewState.get(key+'-view')
  if(prior&&(prior.category!==s.category||prior.order!==s.order||prior.query!==s.query))list.current.scrollTop=0
  viewState.set(key+'-view',{category:s.category,order:s.order,query:s.query})
 },[s.category,s.order,s.query,viewState,key])
 return <div className="gdh12-timeline gdh12-box">
 <div className="gdh12-caption">
 <h2>{course?'Course activity':mobile?'Events':'Event timeline'}</h2>
 {!mobile&&<span className="gdh12-chip">{visible.length} event{visible.length!==1&&'s'}</span>}
 {!course&&<Button data-return="history-order" onClick={()=>selectHistory(api,{order:s.order==='oldest'?'newest':'oldest'})}>
 {s.order==='oldest'?'Oldest first ↑':'Newest first ↓'}</Button>}
 <Trigger name="find" kind={s.query?'gdh12-outline':''}>Find</Trigger>
 </div>
 <div className="gdh12-rows" ref={list} role="region" aria-label="History events">
 {visible.map(e=><button key={e.key} data-event={e.id||e.key} data-return={'history-event-'+e.key}
  data-tone={tone(e)} aria-haspopup="dialog" onClick={()=>openHistory(api,'event',e)}>
 <img alt="" src={marks[tone(e)]}/>
 <b>{e.title||e.summary||e.label||'Event'}</b>
 <small>{[e.id,e.meta||[e.stage,e.revision].filter(Boolean).join(' · ')].filter(Boolean).join(mobile?'  /  ':' / ')}
 {!page.example&&<span>  ·  {e.at||'Time unknown'}</span>}</small>
 <strong>{e.label||e.status||e.category}</strong>{!mobile&&<span aria-hidden="true">›</span>}
 </button>)}
 {!visible.length&&<div className="gdh12-empty">
 <Empty>{s.query?'No matching events.':page.reason||'No events in this category.'}</Empty>
 {s.query?<Button data-return="history-clear-empty" onClick={()=>selectHistory(api,{query:''})}>Clear search</Button>:
 s.category!=='timeline'&&<Button data-return="history-reset-filter" onClick={()=>selectHistory(api,{category:'timeline'})}>Show timeline</Button>}
 </div>}
 </div>
 {!mobile&&<div className="gdh12-hint">{s.query&&visible.length>0?<Button data-return="history-clear-query" onClick={()=>selectHistory(api,{query:''})}>Clear search</Button>:
 <>{visible.length>6&&'Scroll for more ↓  /  '}Select an event for its source</>}</div>}
 </div>
}
function Focus({screen,course}){
 const api=useDevelopment()
 const {pageData:page}=api
 const item=page.selected
 if(!item)return <div className="gdh12-focus gdh12-box"><Empty>{page.reason||'Select an event to inspect its source.'}</Empty></div>
 const decision=course&&item.id==='F03'||item.categories?.includes('decisions')
 const action=item.destination
 return <div className="gdh12-focus gdh12-box" data-focus={item.id} aria-live="polite">
 <b>{decision?'Decision':'Event'} in focus</b>
 <h2>{item.detailTitle||item.title||item.id}</h2>
 {screen==='desktop'&&<div>{[item.id,item.stage].filter(Boolean).join('  /  ')}</div>}
 <p>{item.summary||item.reason||item.label}</p>
 {screen!=='phone'&&item.reason&&item.reason!==item.summary&&<p>{item.reason}</p>}
 <div className="gdh12-actions">
 <Button kind="primary" data-return="history-review" aria-haspopup="dialog" onClick={()=>openHistory(api,'event',item)}>
 {course&&item.id==='F03'?'Open decision':decision?'Review decision':'Review event'}</Button>
 {course?<CoursePath id="course-source">Open course path</CoursePath>:
 <Route intent={action} id="history-open-stage">Open {titles[action?.page]||item.stage||'source'}</Route>}
 {screen==='tablet'&&<Route intent={item.task||page.actions.task} id="history-focus-task">Related task</Route>}
 </div></div>
}
function Related({course}){
 const {pageData:page,data}=useDevelopment()
 const task=page.actions.task
 const id=task?.params?.task
 const row=data.roadmap.tasks.find(t=>t.id===id)
 const summary=page.summary
 const passed=summary?.passed!=null&&summary.applicable!=null?summary.passed+' of '+summary.applicable+' criteria passed':'Review criteria'
 return <div className="gdh12-related gdh12-box">
 <h2>Related work</h2>
 {id&&<Route id="history-task" intent={task}><span>{course?'Filter options':row?.title||id}<small>{id} / Open task and dependencies</small></span>
 <span aria-hidden="true">›</span></Route>}
 {course?<CoursePath id="related-course"><span>{page.title}<small>Open course path</small></span><span aria-hidden="true">›</span></CoursePath>:
 <Route id="history-validation" intent={page.actions.validation}><span>Final validation<small>{passed} / Open D10</small></span>
 <span aria-hidden="true">›</span></Route>}
 <Trigger name="sources">Sources and limits  ↗</Trigger></div>
}
function Footer({mobile,course}){
 const {url,pageData:page}=useDevelopment()
 return <div className="gdh12-footer">{mobile?<><Trigger name="map">Map</Trigger>
 <Trigger name="compare">Compare</Trigger>{course?<CoursePath/>:<Trigger name="states">States</Trigger>}<Trigger name="documents">Docs</Trigger></>:
 <><Trigger name="stage">Stage</Trigger><Trigger name="sources">Sources</Trigger>
 <Button data-return="history-roadmap" href={url('roadmap',{change:page.work?.id})}>Roadmap</Button><Workspace/></>}</div>
}
export default function ChangeHistory(){
 const {pageData:page,url}=useDevelopment()
 const screen=useSyncExternalStore(subscribe,layout),mobile=screen==='phone'
 const course=page.example&&page.work?.id==='CHG-002'
 useEffect(()=>{
  function shortcut(e){
   if(e.defaultPrevented||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||
    e.target.closest('input,select,textarea,[contenteditable=true]')||document.querySelector('#gw dialog[open]'))return
   const name={m:'map',v:'views'}[e.key.toLowerCase()]
   const trigger=name&&document.querySelector('.gdh12 [data-return="history-'+name+'"]')
   if(!trigger)return
   e.preventDefault();trigger.focus({preventScroll:true});trigger.click()
  }
  window.addEventListener('keydown',shortcut)
  return ()=>window.removeEventListener('keydown',shortcut)
 },[])
 return <div className="gdh12" data-state={page.state} data-revision={page.revision} data-work={page.work?.id}
  data-category={page.selection.category} data-order={page.selection.order}>
 <Header screen={screen} course={course}/>
 <div className="gdh12-content">
 {!page.work?<div className="gdh12-box gdh12-empty">
 <Empty>{page.state==='pending'?'Loading history…':page.reason||'Choose a development to read its history.'}</Empty>
 <Button data-return="history-all" href={url('all-developments')}>All Developments</Button></div>:<>
 {page.state==='partial'&&<p role="status">{page.reason||'Some history is unavailable.'}</p>}
 <Filters screen={screen} course={course}/>
 <div className="gdh12-grid"><Timeline mobile={mobile} course={course}/>
 <Focus screen={screen} course={course}/>{screen==='desktop'&&<Related course={course}/>}</div>
 {screen!=='desktop'&&<Footer mobile={mobile} course={course}/>}</>}
 </div></div>
}

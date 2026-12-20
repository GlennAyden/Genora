import React,{useEffect,useLayoutEffect,useState,useRef,useMemo} from 'react'
import {model as project,useDetails} from './studio-model.jsx'
import {workspaceData} from './workspace-data.mjs'
import {link} from './workspace-route.mjs'
import {Button,Context,Icon,Dialog,Row,Empty} from './workspace-ui.jsx'
import {SettingsPanel} from './workspace-settings.jsx'
import {SimulationProvider} from './workspace-simulation-tools.jsx'
import {usePreferences} from './workspace-preferences.jsx'
import {developmentData,developmentDemo,implementationDemoModel} from './development-data.mjs'
import {DevelopmentContext,Preview,Search,useDevelopment} from './development-ui.jsx'
import {draftSelection,transferRoadmap,transferPlanning,taskLayer,stageLayer,stageSelection,criterionFocus,readDevelopment,developmentURL,intentURL,titles} from './development-route.mjs'
import Overview from './development-overview.jsx'
import {SummarySheet,WorkSheet} from './development-overview-panels.jsx'
import type from './workspace-type.json'
import {version} from './package.json'
import './development.css'
import StageSide,{stagePages,StageContext,StageViews} from './development-stage.jsx'

import AllDevelopments,{WorkPreview} from './development-all-developments.jsx'
import NewDevelopment from './development-new-development.jsx'
import DevelopmentPath from './development-development-path.jsx'
import Roadmap from './development-roadmap.jsx'
import BoardList from './development-board-list.jsx'
import TaskDetail from './development-task-detail.jsx'
import Discovery from './development-discovery.jsx'
import Requirements from './development-requirements.jsx'
import ImpactAnalysis from './development-impact-analysis.jsx'
import ImpactRisk from './development-impact-risk.jsx'
import Design from './development-design.jsx'
import DesignDecision from './development-design-decision.jsx'
import Planning from './development-planning.jsx'
import Implementation from './development-implementation.jsx'
import FinalValidation from './development-final-validation.jsx'
import CompletionHandoff from './development-completion-handoff.jsx'
import ChangeHistory from './development-change-history.jsx'
const views={overview:Overview}
views['change-history']=ChangeHistory
views['completion-handoff']=CompletionHandoff
views['final-validation']=FinalValidation
views['implementation']=Implementation
views['planning']=Planning
views['design-decision']=DesignDecision
views['design']=Design
views['impact-risk']=ImpactRisk
views['impact-analysis']=ImpactAnalysis
views['requirements']=Requirements
views['discovery']=Discovery
views['task-detail']=TaskDetail
views['board-list']=BoardList
views['roadmap']=Roadmap
views['development-path']=DevelopmentPath
views['new-development']=NewDevelopment
views['all-developments']=AllDevelopments
const compact=matchMedia('(max-width: 850px)')
if(window.FontFace){
 const face=new FontFace('StudioInter',Uint8Array.from(atob(type.woff2),c=>c.charCodeAt(0)),{weight:'100 900'})
 face.load().then(f=>document.fonts.add(f)).catch(()=>{})
}
function Side({search}){
 const {route,data,url,open,openSettings,preview,demo}=useDevelopment()
 const home=route.page==='overview'&&!route.invalid
 const tasks=['roadmap','board-list'].includes(route.page)
 const scoped=change=>url(route.page,{mode:route.mode,change})
 function local(e,show){
  if(!show||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button)return
  e.preventDefault()
  show()
 }
 return <div className="gw-nav"><b>DEVELOPMENT</b>
 {['overview','all-developments','roadmap'].map((p,i)=><a key={p} href={url(p)} aria-label={titles[p]} title={titles[p]} aria-current={p===route.page||tasks&&i===2?'page':undefined}
 onClick={e=>local(e,i===0&&home&&!route.change&&preview)}>
 {i===2?<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.25" aria-hidden="true"><path d="M1.5 5 6.5 2.5 11.5 5l5-2.5V13l-5 2.5-5-2.5-5 2.5zM6.5 2.5V13M11.5 5v10.5"/></svg>:<Icon name={i===0?p===route.page?'overviewActive':'overview':'i20'}/>}<span>{titles[p]}</span></a>)}
 {['active','planned'].map(k=>{
  const list=data.overview[k]||[],count=data.overview.summary?.[k],caption=k==='active'?'Active':'Planned'
  function showGroup(){
   open(caption+' work',tasks?<>
    {list.map(w=><Row key={w.id} href={scoped(w.id)} title={w.title} detail={w.id} note={w.status}/>)}
    {!list.length&&<Empty state={data.overview.availability.work}/>}
   </>:<SummarySheet bucket={k} caption={caption} count={count}/>)
  }
  return <div className="gd-group" key={k}>
  <a className="gd-group-link" href={url('all-developments',{status:k})} onClick={e=>local(e,(home||tasks)&&showGroup)}>{k} · {count??'—'}<span>›</span></a>
  {list.slice(0,k==='active'?4:3).map((w,i)=>{
   const current=home&&w.id===data.overview.focus?.changeId&&data.overview.actions.continue
   const href=w.id&&!w.ambiguous&&!w.identityIssue?(tasks?scoped(w.id):current?intentURL(current,demo):url('development-path',{change:w.id})):null
   const inspect=href&&!current&&(home||route.page==='all-developments')
   return <a key={w.id||i} href={href||undefined} aria-disabled={!href||undefined} title={w.title}
    aria-current={!tasks&&!home&&route.change===w.id?'location':undefined}
    data-return={'sidebar-'+w.id} aria-haspopup={inspect?'dialog':undefined}
    onClick={e=>local(e,inspect&&(()=>open(w.title,home?<WorkSheet work={w}/>:<WorkPreview id={w.id}/>)))}>
   <i style={{background:w.blocked||/block|decision/i.test(w.status||'')?'var(--gold)':k==='active'?'var(--link)':'var(--dim)'}}/>{w.title||w.id}</a>
  })}</div>
 })}
 <div className="gw-foot"><button onClick={()=>search(true)} aria-label="Function map"><Icon name="functionmap"/><span>Function map</span></button>
 <button className="gd-local" onClick={()=>openSettings('General')} aria-label="Local preview settings"><small><b>●</b> Local preview <span>{version}</span></small></button></div></div>
}
function RouteNotice(){
 const {route,url,data}=useDevelopment()
 const scope=data.roadmap?.scope
 const change=scope?.valid&&scope.changeId===route.change?route.change:undefined
 const selection=route.page==='final-validation'&&!route.invalid&&data.requirements?.selection
 return <section className="gw-panel"><h1>{route.invalid?'Invalid Development link':titles[route.page]}</h1>
 <p>{route.invalid?'Open a valid project link to continue.':'This view is not available in this build yet.'}</p>
 {selection?.criterion&&<p data-selected-criterion={selection.criterion} data-selected-target={selection.target}>
  Selected check · {selection.criterion}{selection.target&&' / '+selection.target}
 </p>}
 <div className="gw-bar">
 {['board-list','task-detail'].includes(route.page)&&<Button href={url('roadmap',{change})}>{change?'Roadmap':'Project roadmap'}</Button>}
 <Button href={url('overview')}>Overview</Button><Button href="?view=Tasks">Classic tasks</Button></div></section>
}
function locationEntry(){
 return {route:readDevelopment(location.search),entry:history.state?.developmentEntry||'initial'}
}
export default function Development(){
 const loading=useDetails('Integrasi')
 const [{route,entry},setLocation]=useState(locationEntry)
 const {preferences,setPreferences,light,mini}=usePreferences(project.id||project.title||location.pathname)
 const [menu,setMenu]=useState(false),[modal,setModal]=useState(null)
 const [small,setSmall]=useState(compact.matches)
 const [offline,setOffline]=useState(!navigator.onLine)
 const store=useRef(new Map()),counter=useRef(0),root=useRef(null)
 const {page,demo}=route
 // Keep the demonstration isolated. Every page reads the same reconstructed, in-memory project.
 const [run,setRun]=useState(null)
 const baseDemo=useMemo(()=>demo?developmentDemo():null,[demo])
 const model=useMemo(()=>demo?(run?implementationDemoModel(baseDemo,run):baseDemo):project,[demo,baseDemo,run])
 useEffect(()=>{if(!demo)setRun(null)},[demo])
 const workspace=useMemo(()=>loading?null:workspaceData(model),[model,!!loading])
 const draftContext=store.current.get(entry+'|draft')??null
 const focusContext=store.current.get(entry+'|focus')??null
 const data=useMemo(()=>loading?null:developmentData(model,{workspace,...route,...draftContext,...focusContext,offline,viewMode:route.mode,mode:demo?'demo':undefined}),[workspace,route,draftContext,focusContext,offline,!!loading])
 const panel=page==='task-detail'&&!route.invalid
 const layer=panel?store.current.get(entry+'|task')??taskLayer(null,route,entry):null
 const overlay=stageLayer(route,entry,store.current.get(entry+'|parent'))
 const Overlay=overlay&&views[page]
 const origin=layer?.origin||overlay?.origin
 const activeRoute=origin?.route||route,activeEntry=origin?.entry||entry
 const activePage=activeRoute.page
 const background=useMemo(()=>{
  if(!origin||loading)return data
  return developmentData(model,{workspace,...activeRoute,...store.current.get(activeEntry+'|draft'),...store.current.get(activeEntry+'|focus'),
   offline,viewMode:activeRoute.mode,mode:demo?'demo':undefined})
 },[origin,data,activeRoute,activeEntry,workspace,model,offline,demo,!!loading])
 const Page=!activeRoute.invalid&&views[activePage]||RouteNotice
 const url=(p,opts)=>developmentURL(p,opts,demo)
 function open(title,body,standalone=false){
  setMenu(false)
  const trigger=document.activeElement?.closest('[data-return]')?.dataset.return
  setModal(prev=>({title,body,standalone,trigger:trigger||prev?.trigger}))
 }
 function close(){setModal(null)}
 function openSettings(tab='General'){open('Settings',<SettingsPanel initial={tab}/>,true)}
 function preview(){open('Preview states',<Preview/>)}
 function search(map=false){
  const taskSearch=Array.from(root.current?.querySelectorAll('[data-task-search]')||[]).find(el=>el.getClientRects().length)
  if(taskSearch&&!map){
   if(taskSearch.matches('input'))taskSearch.focus()
   else taskSearch.click()
   return
  }
  open(map?'Function map':'Search Studio',<Search map={map}/>)
 }
 function refresh(){
  setMenu(false);close();setLocation(locationEntry())
 }
 function visit(href,draft,{reset=false,taskTab,focus}={}){
  if(!href)return
  const dest=new URL(href,location.href)
  if(dest.origin!==location.origin||dest.pathname!==location.pathname)return
  if(!dest.searchParams.has('development')){location.assign(dest.href);return}
  const trigger=document.activeElement
  const from=trigger?.closest('[data-return]')?.dataset.return||modal?.trigger
  const anchor=trigger?.closest('a')?.getAttribute('href')
  const target=readDevelopment(dest.search)
  const context=target.demo===demo&&draftSelection(draft,target,data.newDevelopment?.requests)
  const selected=stageSelection({route,entry},target,store.current,focus)??criterionFocus(route,target,focus)
  // A corrected follow-up and its saved work may share the exact same URL.
  if(location.search!==dest.search||context||draftContext||selected||reset){
   history.replaceState({...history.state,developmentY:window.scrollY,from,anchor},'')
   const key=Date.now()+'-'+ ++counter.current
   transferRoadmap(store.current,route,target,entry,key,reset)
   if(!reset)transferPlanning(store.current,route,target,entry,key,data.planning?.revision)
   if(stageLayer(target,key,{route,entry})?.direct===false)store.current.set(key+'|parent',{route,entry})
   if(selected)store.current.set(key+'|focus',selected)
   if(!target.invalid&&target.demo===demo&&target.change&&target.change===route.change&&target.page==='completion-handoff'){
    store.current.set(key+'|source',{page,entry})
   }
   if(!target.invalid&&target.demo===demo&&page!=='change-history'&&
      target.page==='change-history'&&target.change&&(!route.change||route.change===target.change)){
    const {change,task,attempt,stage}=route
    const context=page==='final-validation'?data.finalValidation.selection:focusContext
    const params={change:change??target.change,task,attempt,stage,mode:route.mode,criterion:context?.criterion,target:context?.target}
    const historyOrigin={area:'development',page,params}
    store.current.set(key+'|source',{page,entry})
    store.current.set(key+'|focus',{...selected,historyOrigin})
   }
   const finished=data.completionHandoff
   if(!target.invalid&&demo&&target.demo&&page==='completion-handoff'&&target.page==='all-developments'&&
      target.status==='completed'&&finished?.stage==='confirmed'&&finished.completedCount===1&&finished.completedExample){
    store.current.set(key+'|focus',{change:route.change,completionHandoffSelection:finished.selection})
    store.current.set(key+'|exampleSource',entry)
   }
   if(context){
    store.current.set(key+'|draft',context)
    store.current.set(key+'|draftOrigin',route.page)
   }
   if(target.page==='task-detail'&&!target.invalid&&target.demo===demo){
    store.current.set(key+'|task',taskLayer(layer,route,entry,taskTab||trigger?.closest('[data-task-tab]')?.dataset.taskTab))
   }
   history.pushState({developmentEntry:key},'',dest.href)
  }
  refresh()
 }
 function go(p,opts,simulate=demo,options){visit(developmentURL(p,opts,simulate),null,{taskTab:opts?.tab,...options})}
 function setChangeHistory(next){
  if(page!=='change-history'||route.invalid||!next?.selection)return
  store.current.set(entry+'|focus',{...focusContext,changeHistorySelection:next.selection})
  setLocation(current=>({...current}))
 }
 function setCompletionHandoff(next){
  if(page!=='completion-handoff'||route.invalid||!next?.selection||next.actionReason)return
  store.current.set(entry+'|focus',{...focusContext,completionHandoffSelection:next.selection})
  setLocation(current=>({...current}))
 }
 function exitCompleted(){
  if(!demo||page!=='all-developments'||!focusContext?.completionHandoffSelection)return
  const prior=store.current.get(entry+'|exampleSource')
  if(prior){
   const {completionHandoffSelection,...focus}=store.current.get(prior+'|focus')||{}
   store.current.set(prior+'|focus',focus)
  }
  store.current.delete(entry+'|focus')
  store.current.delete(entry+'|exampleSource')
  refresh()
 }
 function setFinalValidation(next,action){
  if(page!=='final-validation'||route.invalid||!next?.selection||next.actionReason||
     next.work?.id!==data.finalValidation.work?.id||next.revision!==data.finalValidation.revision)return
  store.current.set(entry+'|focus',{finalValidationSelection:next.selection})
  if(demo&&next.example&&action!=='select'&&next.implementationSelection)setRun(next.implementationSelection)
  // Update this entry without a route change, preserving scroll and the focused criterion.
  setLocation(current=>({...current}))
 }
 function setImplementationSelection(selection,action,next){
  const current=data.implementation
  if(!demo||!current?.example||page!=='implementation'||route.invalid)return
  if(action!=='reset'&&!selection)return
  const reset=action==='reset'
  setRun(reset?null:selection)
  if(!route.task||!route.attempt||current.focus?.taskId!==route.task)return
  if(!reset&&!['reopen','attempt','repair'].includes(action))return
  // Replace only an explicit attempt. A link without one keeps following the active selection.
  const attempt=reset?developmentData(baseDemo,{page,mode:'demo',change:route.change,task:route.task}).implementation.latestAttemptId:
   next?.selectedAttemptId??selection.selectedAttemptId
  if(!attempt||attempt===route.attempt)return
  const href=developmentURL(page,{...route,attempt},true)
  if(href&&href!==location.search){
   history.replaceState({...history.state,developmentY:window.scrollY},'',href)
   setLocation(locationEntry())
  }
 }
 function returnToOperations(){
  const source=data.discovery?.actions?.back
  if(!demo&&source?.area==='workspace'&&source.page==='Operations'){
   follow(source)
   return
  }
  // Keep synthetic records inside the isolated source preview.
  if(demo&&draftContext){
   if(store.current.get(entry+'|draftOrigin')==='new-development')history.back()
   else follow({area:'development',page:'new-development'},draftContext)
   return
  }
  if(demo){go('new-development');return}
  visit(link('Operations'))
 }
 function closeOverlay(){
  if(!overlay)return
  if(!overlay.direct){history.back();return}
  const {route:parent,entry:parentKey}=overlay.origin
  history.replaceState({developmentEntry:parentKey},'',url(parent.page,parent))
  refresh()
 }
 function closeTask(){
  if(layer&&!layer.direct){history.go(-layer.depth);return}
  const scope=data.roadmap?.scope
  const href=url('roadmap',{change:scope?.valid?scope.changeId:null})
  history.replaceState({developmentEntry:'return-'+entry},'',href)
  refresh()
 }
 function backTask(){if(layer?.hasParentTask)history.back();else closeTask()}
 function follow(intent,draft,focus=intent?.params){
  const href=intentURL(intent,demo)
  if(href)visit(href,draft,{taskTab:intent.params?.tab,focus})
  else open('Unavailable',<p>{intent?.reason||'No verified destination is available.'}</p>)
 }
 function navigate(e){
  const a=e.target.closest('a[href^="?development="]')
  if(!a||a.target||e.defaultPrevented||e.button||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
  e.preventDefault()
  visit(a.getAttribute('href'))
 }
 function toggle(){
  if(compact.matches)setMenu(v=>!v)
  else setPreferences({sidebar:mini?'expanded':'collapsed'})
 }
 function dismiss(){
  setMenu(false)
  root.current?.querySelector('[aria-controls=gw-side]')?.focus({preventScroll:true})
 }
 useEffect(()=>{
  const resize=()=>{setSmall(compact.matches);setMenu(false)},network=()=>setOffline(!navigator.onLine)
  const key=e=>{
   if(e.defaultPrevented||e.isComposing||document.querySelector('#gw dialog[open]'))return
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!root.current?.querySelector('.gd-page-all-developments')){
    e.preventDefault();search()
   }
   if(e.key==='Escape'&&root.current?.classList.contains('menu'))dismiss()
  }
  compact.addEventListener('change',resize)
  addEventListener('keydown',key);addEventListener('popstate',refresh)
  addEventListener('online',network);addEventListener('offline',network)
  return ()=>{
   compact.removeEventListener('change',resize)
   removeEventListener('keydown',key);removeEventListener('popstate',refresh)
   removeEventListener('online',network);removeEventListener('offline',network)
  }
 },[])
 useLayoutEffect(()=>{
  if(loading)return
  const caption=page==='board-list'?(route.mode==='list'?'List':'Board')+' · Roadmap':titles[page]
  document.title=caption+' · Development · '+(data.project.title||'Genora')
  if(panel||overlay)return
  const {from,anchor,developmentY}=history.state||{}
  const target=from?Array.from(root.current.querySelectorAll('[data-return]')).find(n=>n.dataset.return===from):
   anchor?Array.from(root.current.querySelectorAll('a')).find(n=>n.getAttribute('href')===anchor):null
  const frame=requestAnimationFrame(()=>{
   const el=target?.getClientRects().length?target:root.current?.querySelector('.gd-body')
   el?.focus({preventScroll:true})
   window.scrollTo(0,developmentY||0)
  })
  return ()=>cancelAnimationFrame(frame)
 },[route,!!loading])
 useEffect(()=>{if(menu)root.current?.querySelector('#gw-side [aria-current],#gw-side a')?.focus()},[menu])
 if(loading)return <div id="gw"><main className="gw-load"><div className="gw-panel">{loading}</div></main></div>
 const pageData=data[page.replace(/-(.)/g,(_,x)=>x.toUpperCase())]
 const stage=stagePages.has(activePage)&&!activeRoute.invalid
 function openStageWorkspace(request){
  const intent=request?.area==='workspace'?request:pageData?.actions?.workspace
  if(demo){
   open('Workspace',<p>This simulation is separate from your project. Open Workspace in project mode to inspect the recorded sources.</p>)
   return
  }
  const href=intent?.area==='workspace'?intentURL(intent):page==='impact-analysis'?link('Architecture','Impact'):link('Overview')
  if(href)window.open(href,'_blank','noopener')
  else open('Workspace',<p>{intent?.reason||'The linked source is unavailable.'}</p>)
 }
 const fullPage=(stage||['new-development','development-path'].includes(activePage)||
  activePage==='discovery'&&background.discovery?.request?.area==='Operations'||
  small&&['roadmap','board-list','discovery','requirements'].includes(activePage))&&!activeRoute.invalid
 const api={model,data,workspace,route,entry,viewState:store.current,draftContext,demo,pageData,open,close,go,url,follow,preview,openSettings,
  sourcePage:store.current.get(entry+'|source')?.page,setChangeHistory,setCompletionHandoff,exitCompleted,
  setFinalValidation,setImplementationSelection,closeOverlay,closeTask,backTask,hasParentTask:!!store.current.get(entry+'|task')?.hasParentTask,taskTab:layer?.taskTab,
  light,toggleTheme:()=>setPreferences({theme:light?'dark':'light'}),openStageWorkspace,
  openStageContext:()=>open('Stage context',<StageContext/>),openStageViews:()=>open('Views',<StageViews/>),
  focusContext,returnToOperations,available:Object.keys(views)}
 const behind=origin?{...api,route:activeRoute,entry:activeEntry,data:background,draftContext:store.current.get(activeEntry+'|draft'),focusContext:store.current.get(activeEntry+'|focus'),
  pageData:background[activePage.replace(/-(.)/g,(_,x)=>x.toUpperCase())]}:api
 return <SimulationProvider><Context.Provider value={{model,data:workspace,page:'Development',preferences,setPreferences,open,close,go:visit,showSettings:openSettings,returnToWorkspace:close}}>
 <DevelopmentContext.Provider value={behind}>
 <div id="gw" ref={root} className={['gd',mini?'mini':'',menu?'menu':'',light?'light':''].join(' ')} onClick={navigate}>
 {!fullPage&&<><div className="gw-top">
 <div className="gw-brand"><Icon name="imgImage" size={28}/><strong>Genora Studio</strong>
 <button onClick={toggle} aria-label="Toggle sidebar" aria-controls="gw-side" aria-expanded={compact.matches?menu:!mini}><Icon name="i22"/></button></div>
 <div className="gw-modes"><a aria-label="Workspace" title="Workspace" href={link('Overview')}><Icon name="i21"/>Workspace</a>
 <a href={url('overview')} aria-label="Development" title="Development" aria-current="page"><Icon name="i20"/>Development</a></div>
 <button className="gw-search" aria-label="Search Studio" onClick={()=>search()}><Icon name="i19"/><span>Search Studio</span><kbd>Ctrl K</kbd></button>
 <button aria-label="Change theme" onClick={()=>setPreferences({theme:light?'dark':'light'})}><Icon name="i18"/></button>
 <button aria-label="Settings" aria-haspopup="dialog" onClick={()=>openSettings()}><Icon name="i16"/></button>
 </div>
 {menu&&<button className="gw-dim" onClick={dismiss} aria-label="Close navigation"/>}
 <div id="gw-side" role="navigation" aria-label="Development"><Side search={search}/></div></>}
 {stage&&<StageSide/>}
 <div role="main" tabIndex={-1} inert={menu?true:undefined} className={'gw-body gd-body gd-page-'+activePage+(fullPage?' gd-full':'')}>
 {offline&&<p role="status">Offline · Showing the local snapshot</p>}
 <Page key={activeEntry+activePage}/></div>
 {Overlay&&<DevelopmentContext.Provider value={api}><div className={'gd-page-'+page+' gd-stage-layer'}>
  <Overlay key={entry}/>
 </div></DevelopmentContext.Provider>}
 {panel&&<DevelopmentContext.Provider value={api}><div className="gd-page-task-detail">
  <TaskDetail key={entry}/>
 </div></DevelopmentContext.Provider>}
 {modal&&<Dialog {...modal} close={close}/>}
 </div></DevelopmentContext.Provider></Context.Provider></SimulationProvider>
}

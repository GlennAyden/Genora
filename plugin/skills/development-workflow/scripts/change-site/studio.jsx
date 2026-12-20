import {RouteNotice} from './studio-ui.jsx'
import {FullScreen} from './full-screen.jsx'
import {Review} from './review.jsx'
import {useWorkspaceHistory} from './workspace-history.jsx'
import Catalog from './experience-catalog.jsx'
import {Screens,ScreenLinks} from './screen-inventory.jsx'
import {restartPoint} from './prototype-player.mjs'
import {destination,canvasSelection} from './experience-model.mjs'
import {resumePrototype,useExperienceNavigation} from './experience-navigation.jsx'
import {BackToProduct} from './product-navigation.jsx'
import {featureRouteScope,scopedRows} from './route-scope.mjs'
import {screenURL,readScreen} from './record-links.mjs'
import {viewLabel,statusLabel,routeName} from './ui-labels.mjs'
import React,{useState,useLayoutEffect,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import {Home,usePage} from './home.jsx'
import {Sidebar,CanvasTabs,ToolFocus} from './navigation.jsx'
import {workViews,canvasModes as graphModes} from './navigation.mjs'
import ProductSummary from './product-summary.jsx'
import {Integration} from './engineering.jsx'
import {ScreenChooser} from './design-controls.jsx'
import {Prototype,Designs} from './canvas-view.jsx'
import {Documents} from './documents.jsx'
import {TestingHeader} from './testing-header.jsx'
import {Validation} from './project-panels.jsx'
import {variants,variantLabel,devices,initialState,named,photo,states,targets,transitions,unique,visibleScreens} from './canvas-model.mjs'
import '@xyflow/react/dist/style.css'
import './studio.css'
import './canvas.css'
import './workspace-styles.css'

import {model as m,useDetails} from './studio-model.jsx'
import {lazyGraph} from './lazy-graph.jsx'
const Graph=lazyGraph(()=>import('./graph.jsx'),'canvas')
const roles=unique([...m.screens.flatMap(a=>a.roles||[]),...(m.flows||[]).map(f=>f.roleId&&named(m.roles,f.roleId))])

const flowModes=['User flow','Wireflow','Prototipe']

function Details({a,links,mode,v,d,s,collapsed,toggle}){
 const player=mode==='Prototipe'
 return <aside id="xp-inspector" tabIndex={-1} aria-label="Screen details">
  {player?<><button className="pp-return" onClick={()=>document.getElementById('xp-details-button')?.focus()}>↑ Back to player</button>
   <small>{a.id} / {statusLabel(a.status||'Perlu definisi')}</small>
   <h2>Screen details</h2>
   {a.goal&&<p>{a.goal}</p>}
   <small>{[...a.roles||[],d,s,v.orientation,v.theme].filter(Boolean).join(' · ')}</small>
   {a.route&&<p><code>{a.route}</code></p>}<hr/>
   <ScreenLinks {...{m,a,v,mode,device:d,state:s}}/>
  </>:<>
   <button type="button" className="xp-fold" aria-expanded={!collapsed} aria-controls="xp-inspector-content"
    aria-label={(collapsed?'Expand':'Collapse')+' screen details'} title={collapsed?'Expand screen details':'Collapse screen details'} onClick={()=>toggle(!collapsed)}>
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
     <rect x="2" y="3" width="16" height="14" rx="2.5"/><path d="M13 3v14"/><path d={collapsed?'M9 7l-3 3 3 3':'M6 7l3 3-3 3'}/>
    </svg>
    <span>{collapsed?'Details':'Screen details'}</span>
   </button>
   <div id="xp-inspector-content" hidden={collapsed}>
    <div className="xp-identity">
     <small>{a.id} · {statusLabel(a.status||'Perlu definisi')}</small>
     <h2 tabIndex={-1}>{a.name}</h2>{a.route&&<code>{a.route}</code>}
     {a.goal&&<p>{a.goal}</p>}{!!a.roles?.length&&<small>{a.roles.join(' · ')}</small>}
    </div>
    <details open><summary>Actions</summary>{links||<p>No actions mapped.</p>}</details>
    <ScreenLinks {...{m,a,v,mode,device:d,state:s}} foldable/>
   </div>
  </>}
 </aside>
}
const readSelection=()=>canvasSelection(m,readScreen(location.search),new URLSearchParams(location.search),roles)

function App(){
 const page=usePage(m),{mode,go}=page
 const loading=useDetails(mode)
 const requestedView=new URLSearchParams(location.search).get('view')
 const {workspace,back}=useExperienceNavigation(mode,m,!!loading)
 useWorkspaceHistory(mode,workspace,!!loading)
 const [steps,saveSteps]=useState(()=>history.state?.prototypeSteps||[])
 const [expanded,expand]=useState(false)
 const graph=graphModes.includes(mode)
 const panelKey='genora-inspector:'+JSON.stringify([m.id||m.title,location.pathname])
 const [collapsed,collapse]=useState(()=>{
  try{return sessionStorage.getItem(panelKey)==='closed'}catch{return false}
 })
 function toggle(value){
  collapse(value)
  try{sessionStorage.setItem(panelKey,value?'closed':'open')}catch{}
 }
 function showDetails(afterAction=false){
  if(graph&&collapsed)toggle(false)
  requestAnimationFrame(()=>{
   const panel=workspace.current?.querySelector('#xp-inspector')
   if(!panel)return
   if(!graph)return panel.focus()
   const heading=panel.querySelector('.xp-identity h2')
   if(!heading)return
   panel.scrollTop=0
   const target=afterAction?heading:panel
   target.focus({preventScroll:true})
   target.scrollIntoView({block:afterAction?'nearest':'start',inline:'nearest'})
  })
 }
 const flowMode=flowModes.includes(mode)
 const canvas=graph||['Desain','Peta layar','Prototipe'].includes(mode)
 const filter=useMemo(()=>mode==='Validasi'&&!loading?featureRouteScope(m):null,[mode,!!loading])
 const screens=useMemo(()=>scopedRows(m.screens,filter,'screens'),[filter])
 const withScreens=canvas||(mode==='Validasi'&&screens.length>0)
 const home=[...workViews,'Tugas','Releases','Usage','Overview','Perubahan',...m.review.domains].includes(mode)
 const [initial]=useState(readSelection)
 const [role,setRole]=useState(initial.role),[flowId,setFlow]=useState(initial.flow)
 const [current,setCurrent]=useState(initial.current)
 const [message,announce]=useState(initial.message)
 useLayoutEffect(()=>{
  function restore(){
   const restored=readSelection()
   setCurrent(restored.current);announce(restored.message)
   setRole(restored.role);setFlow(restored.flow);saveSteps(history.state?.prototypeSteps||[])
  }
  window.addEventListener('popstate',restore)
  return ()=>window.removeEventListener('popstate',restore)
 },[])
 const flows=(m.flows||[]).filter(f=>!role||!f.roleId||named(m.roles,f.roleId)===role)
 const flow=flowMode?flows.find(f=>f.id===flowId):undefined
 const list=visibleScreens(screens,filter||mode==='Peta layar'?'':role,flow)
 const a=list.find(x=>x.id===current.id)||list.find(x=>x.id===flow?.startId)||list[0]||{}
 const options=devices(a)
 const d=(options.includes(current.device)&&current.device)||options[0]||'Desktop'
 const s=current.id===a.id&&current.state||initialState(a,d)
 const choices=variants(a,d,s),v=photo(a,d,s,current.viewId)||{}
 const actions=transitions(a,s,targets(list),flow,d)
 // Opening a screen from the feature list selects it before go() pushes the canvas route.
 // Persist only on the destination, leaving the previous list entry untouched.
 useLayoutEffect(()=>{
  // Keep the active journey during sidebar visits. Explicit picks, flow changes and Restart reset it.
  if(!withScreens||mode==='Peta layar')return
  const url=current.id===a.id&&a.id?screenURL(location.href,{id:a.id,device:d,state:s,viewId:current.viewId}):new URL(location.href)
  for(const [key,value] of Object.entries({role,flow:flow?.id})){
   if(value)url.searchParams.set(key,value)
   else url.searchParams.delete(key)
  }
  if(url.href!==location.href||mode==='Prototipe')history.replaceState({...history.state,prototypeSteps:steps},'',url)
 },[mode,current,a.id,d,s,role,flow?.id,steps,filter])
 function pick(id,state,device=d,viewId,keepSteps=false){
  const next=m.screens.find(x=>x.id===id)
  if(!next)return
  if(!keepSteps)saveSteps([])
  setCurrent(destination(next,device,state,viewId,v,a))
 }
 function goStep(index){
  if(!steps[index])return
  setCurrent(steps[index])
  saveSteps(steps.slice(0,index))
 }
 function restart(){
  const t=restartPoint(flow,steps,{id:a.id,state:s,device:d,viewId:v.id},list)
  pick(t.id,t.state,t.device,t.viewId)
 }
 function openScreen(id){setRole('');setFlow('');pick(id)}
 function start(next){
  const id=next?.startId||list[0]?.id
  const first=m.screens.find(x=>x.id===id)?.actions?.find(t=>t.id&&t.id===next?.actionIds?.[0])
  pick(id,first?.state,first?.device||d)
 }
 function chooseFlow(id){
  announce('')
  const next=flows.find(x=>x.id===id)
  saveSteps([])
  setFlow(id)
  if(next){
   if(next.roleId)setRole(named(m.roles,next.roleId))
   start(next)
  }
 }
 function changeRole(value){
  announce('')
  saveSteps([])
  setRole(value)
  setFlow('')
  const allowed=visibleScreens(screens,value)
  if(!allowed.some(x=>x.id===a.id))pick(allowed[0]?.id)
 }
 function navigate(t){
  if(mode==='Prototipe')saveSteps([...steps,{id:a.id,state:s,device:d,viewId:v.id,action:actions.indexOf(t)}])
  pick(t.to,t.targetState,t.targetDevice||d,t.targetViewId,true)
 }
 const player=mode==='Prototipe',smart=mode==='Desain'||player
 const select=(title,items,value,change)=>smart&&items.length<2?null:<select className="xp-secondary" aria-label={title} value={value} onChange={e=>change(e.target.value)}>{items.map(x=><option key={x}>{x}</option>)}</select>
 const links=!player&&actions.length?<div className="links">{actions.map((t,i)=><button key={t.id||i} onClick={()=>{
  navigate(t)
  showDetails(true)
 }}><span>{t.label}</span><span aria-hidden="true">→</span></button>)}</div>:null
 const detail=<Details {...{a,links,mode,v,d,s,collapsed,toggle}}/>
 const directVariant=mode==='Wireflow'&&choices.length>1
 const selection=[role,d,s,!directVariant&&(v.orientation||v.theme)&&variantLabel(v)].filter(Boolean).join(' · ')
 const testing=mode==='Validasi'
 const controls=<div role={graph?'region':testing?'group':undefined} aria-label={graph?viewLabel(mode)+' controls':testing?'Visual comparison filters':undefined} className="tools xp-tools" data-expanded={expanded} data-graph={graph} data-player={player}>
  {graph?<CanvasTabs mode={mode} go={go}/>:testing?<h2>Visual comparison</h2>:<h1>{viewLabel(mode)}</h1>}
  {withScreens&&<>
   <button className="xp-more xp-filters" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?'Hide filters':'Filters'}</button>
   {(graph||mode==='Prototipe')&&<button className="xp-more" id="xp-details-button" aria-controls="xp-inspector" onClick={()=>showDetails()}>Details ↓</button>}
   {!filter&&(!smart||roles.length>0)&&<select className="xp-secondary" aria-label="Role" value={role} onChange={e=>changeRole(e.target.value)}>
    <option value="">All roles</option>{roles.map(x=><option key={x}>{x}</option>)}
   </select>}
   {flowMode&&!!flows.length&&<select aria-label="Flow" value={flowId} onChange={e=>chooseFlow(e.target.value)}>
    <option value="">All flows</option>{flows.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
   </select>}
   {smart?<ScreenChooser {...{list,m,a,pick}}/>:<select aria-label="Screen" title={[named(m.targets,a.platformId),a.name].filter(Boolean).join(" · ")} disabled={filter?.kind==='screen'} value={a.id} onChange={e=>pick(e.target.value)}>
    {list.map(x=><option key={x.id} value={x.id}>{x.platformId&&m.targets?.length?named(m.targets,x.platformId)+' · ':''}{x.name}</option>)}
   </select>}
   {select('Device',options.length?options:[d],d,value=>pick(a.id,states(a,value).includes(s)?s:null,value))}
   {select('State',unique([...states(a,d),s]),s,value=>pick(a.id,value))}
   {choices.length>1&&<select className={directVariant?undefined:"xp-secondary"} aria-label="Variant" value={v.id} onChange={e=>pick(a.id,s,d,e.target.value,mode==='Prototipe')}>{choices.map(t=><option key={t.id} value={t.id}>{t.orientation||t.theme?variantLabel(t):'Default'}</option>)}</select>}
   {graph&&!expanded&&<small className="xp-selection" title={selection}>{selection}</small>}
   <FullScreen canvas={graph} fallback={testing?()=>document.getElementById('tc-wide')?.showModal():undefined}/>
  </>}
 </div>
 function panel(){
  if(mode==='Ringkasan'||mode==='Features')return <ProductSummary key={mode} direct={mode!=='Ringkasan'} model={m} go={go} pick={openScreen}/>
  if(mode==='Review')return <Review model={m.review} experienceBack={!!back}/>
  if(mode==='Dokumen')return <Documents m={m}/>
  if(mode==='Integrasi')return <Integration m={m}/>
  if(home)return <Home key={mode} {...{mode,go,m}}/>
  if(canvas&&!list.length)return <section>
   {graph&&<CanvasTabs mode={mode} go={go}/>}
   <h1>{viewLabel(mode)}</h1>
   <p>{m.content?.hasUI===false?'This profile requires no screens.':'No screens mapped yet. Map your flow with Codex in Experience, then refresh Studio.'}</p>
   <button onClick={()=>go('Experience')}>Open Experience →</button>
   {!!m.screens.length&&<button onClick={()=>changeRole('')}>Reset filters</button>}
  </section>
  if(mode==='Peta layar')return <Screens {...{m,current,pick}}/>
  if(graph)return <>{controls}<main className="xp-canvas" data-collapsed={collapsed} aria-label={viewLabel(mode)}><h1 className="gw-sr">{viewLabel(mode)}</h1>
    <Graph {...{m,list,mode,d,s,flow,role:role||'All roles',select:pick,active:a.id,variant:v,navigate}}/>
   {detail}
  </main></>
  if(testing)return <TestingHeader>
   <Validation {...{m,a,v,s,filter,controls}}/>
  </TestingHeader>
  return <>{controls}<section>
   {player&&<Prototype {...{m,screen:a,view:v,actions,navigate,flow,goStep,steps,screens:list,device:d,state:s,restart,detail}}/>}
   {mode==='Desain'&&<Designs {...{m,a,d,s,v,onVariant:t=>pick(a.id,t.state,t.device,t.id)}}/>}
   {mode==='Katalog'&&<Catalog m={m}/>}
  </section></>
 }
 return <div className={page.open?'expanded':''}>
  <Sidebar {...page} m={m}/><div ref={workspace} className="workspace" data-view={routeName(mode)} tabIndex={-1} id="studio-content" aria-label={graph?undefined:viewLabel(mode)} role={graph?undefined:"main"} aria-busy={loading?.props.role==='status'}>{loading||<><ToolFocus key={'origin-'+mode} mode={mode}/>
   {(canvas||testing)&&message&&<RouteNotice className="xp-notice" href="?view=ScreenMap" action="All screens" onDismiss={()=>{
    announce('')
    if(a.id&&mode!=='Peta layar')pick(a.id,s,d,v.id,true)
   }}>{message}</RouteNotice>}
   {mode!=='Ringkasan'&&mode!=='Product'&&new URLSearchParams(location.search).has('product_from')&&<div className="pb-return"><BackToProduct/></div>}
   {back}
   {canvas&&current.notice&&<div className="xp-notice" role="status">{current.notice}</div>}
   {mode==='Overview'&&requestedView&&requestedView!=='Overview'&&
    <RouteNotice href="?view=Overview" action="Clear unavailable link">Page unavailable. Showing Overview. Requested · {requestedView}</RouteNotice>}
   {panel()}</>}</div>
 </div>
}
// Resize only. Ordinary scrolling must not pull readers back to a field.
function keepEditorVisible(){
 const field=document.activeElement
 if(!field?.matches('textarea,input:not([type=checkbox],[type=radio],[type=button]),[contenteditable=true]'))return
 const vp=window.visualViewport, top=vp?.offsetTop||0, height=vp?.height||innerHeight
 const box=field.getBoundingClientRect()
 const limit=top+height-12
 if(box.bottom>limit||box.top<top+60){
  field.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
  const rect=field.getBoundingClientRect()
  if(rect.bottom>limit&&rect.height<height-72)window.scrollBy({top:rect.bottom-limit,behavior:'instant'})
 }
}
let scheduled
function onResize(){
 cancelAnimationFrame(scheduled)
 scheduled=requestAnimationFrame(keepEditorVisible)
}
window.visualViewport?.addEventListener('resize',onResize)
window.addEventListener('resize',onResize)
const root=createRoot(document.querySelector('#root'))
if(new URLSearchParams(location.search).has('development')){
 const Development=React.lazy(()=>import('./development-shell.jsx'))
 root.render(<React.Suspense fallback={<p role="status">Loading development…</p>}><Development/></React.Suspense>)
}else if(new URLSearchParams(location.search).has('workspace')){
 const Workspace=React.lazy(()=>import('./workspace-shell.jsx'))
 root.render(<React.Suspense fallback={<p role="status">Loading workspace…</p>}><Workspace/></React.Suspense>)
}else{
 resumePrototype(m)
 root.render(<App/>)
}

import {canvasFrame,restorePositions} from './canvas-routing.mjs'
import {canvasPlan} from './canvas-ranks.mjs'
import {CanvasPaths,edgeTypes,RankGroups} from './canvas-edges.jsx'
import {useResourceFilters} from './resource-filters.jsx'
import {statusLabel} from './ui-labels.mjs'
import React,{useMemo,useEffect,useRef,useState,useContext,createContext} from 'react'
import {ReactFlow,ReactFlowProvider,useReactFlow,useNodesInitialized,useViewportStore,Background,Controls,MiniMap,Position,Handle,MarkerType} from '@xyflow/react'
import {graphLayout} from './graph-layout.mjs'
import {named,unique,photo,targets,transitions,initialState,states} from './canvas-model.mjs'
import {canvasMatches,neighbourhood,cameraContains,readCamera,sitemapMode,sitemapLayout} from './graph-focus.mjs'
import './graph-focus.css'

const Focus=createContext(null)
const compactScale=store=>store.transform[2]<.55
function Screen({data:{a,d,s,wire,platform}}){
 const {active,near,matches,select,variant}=useContext(Focus)
 const compact=useViewportStore(compactScale)
 const current=a.id===active
 const v=photo(a,d,s,current?variant?.id:null)
 const path=current?'current':near.has(a.id)?'near':'other'
 return <div className="screen" data-compact={compact} data-wire={wire} data-path={path} data-match={matches?matches.has(a.id):undefined}>
  <Handle type="target" position={Position.Left}/>
  <button aria-current={current?'true':undefined} onClick={()=>select(a.id,s)}>
   <small className="badge" data-status={a.status}>{a.id} · {statusLabel(a.status||'Perlu definisi')}</small>
   {platform&&<small className="gf-platform" title={platform}>{platform}</small>}
   <strong title={a.name}>{a.name}</strong>
   {wire&&(v?.actual||v?.design?<img draggable="false" alt="" src={v.actual||v.design}/>:<em><span aria-hidden="true">▧</span>No preview yet</em>)}
   <small className="gf-route" title={a.route}>{wire?(v?.actual?'Capture · ':v?.design?'Design · ':''):''}{a.route}</small>
  </button>
  <Handle type="source" position={Position.Right}/>
 </div>
}
const types={screen:Screen}
function ViewControls({active,storageKey,layout,camera,...explorer}){
 const {fitView,getNodes,setNodes,getNode,getViewport,setViewport}=useReactFlow()
 const width=useViewportStore(s=>s.width)
 const height=useViewportStore(s=>s.height)
 const frame=useRef(null)
 useEffect(()=>()=>cancelAnimationFrame(frame.current),[])
 function reset(){
  // Keep the mounted canvas and camera. Move only cards displaced from the layout.
  cancelAnimationFrame(frame.current)
  try{localStorage.setItem(storageKey,'{}')}catch{}
  const moved=new Map()
  for(const {id,position} of getNodes()){
   const target=layout.get(id)
   if(target&&(position.x!==target.x||position.y!==target.y))moved.set(id,{from:position,target})
  }
  if(!moved.size)return
  const start=performance.now()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  function update(now){
   const t=reduced?1:Math.min(1,Math.max(0,(now-start)/180))
   const k=1-(1-t)**3
   for(const node of getNodes())if(node.dragging)moved.delete(node.id)
   if(!moved.size)return
   setNodes(nodes=>nodes.map(node=>{
    const move=moved.get(node.id)
    if(!move||node.dragging)return node
    const {from,target}=move
    const position=t===1?target:{x:from.x+(target.x-from.x)*k,y:from.y+(target.y-from.y)*k}
    return {...node,position}
   }))
   if(t<1)frame.current=requestAnimationFrame(update)
  }
  if(reduced)update(start)
  else frame.current=requestAnimationFrame(update)
 }
 const ready=useNodesInitialized()
 const init=useRef(camera?active:null)
 const fitted=useRef(null)
 function frameAll(nodes=getNodes()){
  const view=canvasFrame(nodes,width,height)
  if(view){fitted.current=view;setViewport(view)}
 }
 function focus(){
  fitted.current=null
  fitView({nodes:[{id:active}],minZoom:1,maxZoom:1})
 }
 useEffect(()=>{
  if(!ready||!active||!width||!height)return
  // Only re-evaluate on mount, screen changes or pane resize. Never fight manual pan.
  const frameId=requestAnimationFrame(()=>{
   const current=getViewport()
   const same=init.current===active
   const keepFit=same&&fitted.current&&['x','y','zoom'].every(k=>Math.abs(fitted.current[k]-current[k])<.01)
   const overview=!init.current&&!camera&&width>600&&!new URLSearchParams(location.search).get('screen')
   init.current=active
   if(keepFit||overview)frameAll()
   else if(!same||!cameraContains(getNode(active),current,width,height))focus()
  })
  return ()=>cancelAnimationFrame(frameId)
 },[ready,active,width,height,fitView,getNode,getViewport])
 return <Explorer {...explorer} active={active} focus={focus} frameAll={frameAll} reset={reset}/>
}
function Explorer({model,list,connections,filters,setFilters,results,active,focus,frameAll,reset,mapMode}){
 const {getNodes}=useReactFlow()
 const {select,navigate,matches,showAll,setAll,extra}=useContext(Focus)
 const [panel,toggle]=useState('')
 const finder=useRef(null),paths=useRef(null)
 const screens=new Map(list.map(a=>[a.id,a]))
 const featureIds=unique(list.flatMap(a=>a.featureIds||[]))
 const platformIds=unique(list.map(a=>a.platformId))
 const pop=panel==='find'
 function close(){
  const trigger=pop?finder:paths
  toggle('')
  trigger.current?.focus({preventScroll:true})
 }
 function choose(id,action){
  close()
  if(action)return navigate?navigate(action):select(action.to,action.targetState)
  if(id===active)focus()
  else select(id,getNodes().find(node=>node.id===id)?.data.s)
 }
 const filter=(label,key,ids,source)=>!!ids.length&&<select aria-label={'Canvas '+label} value={filters[key]} onChange={e=>setFilters({...filters,[key]:e.target.value})}>
  <option value="">All {label}s</option>{ids.map(id=><option value={id} key={id}>{named(source,id)}</option>)}
 </select>
 return <div className="view-switch gf-tools" onKeyDown={e=>{if(e.key==='Escape'&&panel){e.preventDefault();close()}}}>
  <div role="group" aria-label="Explore screens">
   <button ref={finder} aria-expanded={pop} onClick={()=>toggle(pop?'':'find')}>Find screens{matches?' · '+matches.size:''}</button>
   <button ref={paths} aria-expanded={panel==='paths'} onClick={()=>toggle(panel==='paths'?'':'paths')}>Connections · {connections.length}</button>
  </div>
  <div role="group" aria-label="Canvas layout">
   {extra>0&&<button aria-pressed={!showAll} title={showAll?'Hide cross-links and returns':extra+' more links including cross-links and loops'} onClick={()=>setAll(!showAll)}>{showAll?'Simplify map':'All connections'}</button>}
   <button onClick={focus}>Focus screen</button>
   <button onClick={()=>frameAll()}>Fit all</button>
   <button onClick={reset}>Reset layout</button>
  </div>
  <div className="gf-key" aria-label="Line styles">
   <span title="Follows the selected flow or a path drawn from the available links">{mapMode==='hierarchy'?'Hierarchy':'Main flow'}</span>
   <span>{mapMode==='hierarchy'?'Navigation':'Related'}</span>
   {extra>0&&<small role="status">{showAll?'All links shown':extra+' more via All connections'}</small>}
  </div>
  {panel&&<div key={panel} className="gf-panel nodrag nopan nowheel" role="region" aria-label={pop?'Find screens':'Screen connections'}>
   <div className="gf-title"><strong>{pop?'Find screens':screens.get(active)?.name}</strong><button autoFocus={!pop} onClick={close}>Close</button></div>
   {pop?<>
    <input type="search" aria-label="Search canvas screens" placeholder="Screen, ID or route" autoFocus value={filters.query} onChange={e=>setFilters({...filters,query:e.target.value})}/>
    {filter('feature','feature',featureIds,model.features)}
    {filter('platform','platform',platformIds,model.targets)}
    <div className="gf-title"><span role="status">{results.length} of {list.length} screens</span>
     {matches&&<button onClick={()=>setFilters(emptyFilters)}>Clear filters</button>}
    </div>
    {matches&&results.length>0&&<button onClick={()=>{close();frameAll(getNodes().filter(n=>matches.has(n.id)))}}>Fit matches</button>}
    {results.map(a=><button key={a.id} className="gf-item" aria-current={active===a.id?'true':undefined} onClick={()=>choose(a.id)}>
     {a.name}<small>{[a.id,named(model.targets,a.platformId),a.route].filter(Boolean).join(' · ')}</small>
    </button>)}
   </>:<>
    {connections.length>0&&<small>{mapMode==='navigation'?'Navigation only. No parent links in this view.':!showAll&&extra?'Includes connections outside the simplified map.':'All mapped connections for this screen.'}</small>}
    {!connections.length&&<span>No connections in this view.</span>}
    {connections.map(e=><button key={e.id} className="gf-item" onClick={()=>choose(e.peer,e.action)}>
     <small>{e.direction}{e.label?' · '+e.label:''}</small>{screens.get(e.peer)?.name} · {e.peer}
    </button>)}
   </>}
  </div>}
 </div>
}
function readLayout(key,previous){
 try{
  const stored=localStorage.getItem(key)
  if(stored)return JSON.parse(stored)||{}
  const old=localStorage.getItem(previous)
  if(old){localStorage.setItem(key,old);return JSON.parse(old)||{}}
 }catch{}
 return {}
}

export default function Graph({m,list,mode,d,s,select,role,active,flow,variant,navigate}){
 const wire=mode==='Wireflow'
 const [showAll,setAll]=useState(true)
 const key=JSON.stringify(['genora-layout',m.id||m.title,mode,role,flow?.id])
 const previous=JSON.stringify([m.id||m.title,mode,role,list.map(a=>a.id)])
 const {nodes,edges,layout,groups,mapMode}=useMemo(()=>{
  const ordered=[...list].sort((a,b)=>a.id.localeCompare(b.id))
  const ids=targets(ordered)
  const mapMode=mode==='Sitemap'?sitemapMode(ordered,ids):null
  const byPlatform=ordered.some(a=>a.platformId)
  const gap=84,height=wire?246:byPlatform?146:120
  const routes=new Map()
  function add(source,target,label,action){
   if(!ids.has(source)||!ids.has(target))return
   const route=JSON.stringify([source,target])
   const edge=routes.get(route)
   if(edge){
    if(!mapMode)edge.label+=' / '+label
    if(action)edge.data.actions.push(action)
    return
   }
   if(mapMode==='navigation')label='Navigation'
   routes.set(route,{id:'e'+routes.size,type:'canvas',source,target,label,data:{actions:action?[action]:[],hierarchy:mapMode==='hierarchy'&&!action},markerEnd:{type:MarkerType.ArrowClosed,color:'var(--edge)'},style:{stroke:'var(--edge)',strokeWidth:2},labelStyle:{fontSize:13,fill:'var(--text)',fontWeight:600},labelBgStyle:{fill:'var(--paper)',fillOpacity:1},labelBgBorderRadius:5})
  }
  const screenState=a=>states(a,d).includes(s)?s:initialState(a,d)
  for(const a of ordered){
   if(mapMode==='hierarchy'){if(a.parent&&a.parent!==a.id)add(a.parent,a.id,'')}
   else for(const x of transitions(a,screenState(a),ids,flow,d))add(a.id,x.to,x.label,x)
  }
  const saved=readLayout(key,previous)
  const ranks=graphLayout(ordered.map(a=>a.id),routes.values(),{width:228,height,ranksep:138,nodesep:gap})
  const positions=byPlatform?sitemapLayout(ordered,ranks,height+gap):ranks
  const names=new Map(ordered.filter(a=>a.platformId).map(a=>[a.platformId,named(m.targets,a.platformId)]))
  const {layout,groups,paths}=canvasPlan(ordered,positions,[...routes.values()],{width:228,height,gap,
   platform:byPlatform,names,flow,hierarchy:mapMode==='hierarchy'})
  // Additional navigation must not change the recorded parent hierarchy.
  // Merge parallel actions into the same directed edge, retaining every label.
  if(mapMode==='hierarchy')for(const a of ordered){
   for(const x of transitions(a,screenState(a),ids,null,d))add(a.id,x.to,x.label,x)
  }
  const platforms=new Map(ordered.map(a=>[a.id,a.platformId]))
  for(const edge of routes.values()){
   edge.data.platformLink=platforms.get(edge.source)!==platforms.get(edge.target)
   edge.data.path=edge.data.hierarchy?'main':paths.get(edge.id)||'extra'
   edge.hidden=!showAll&&edge.data.path==='extra'
   edge.ariaLabel=[edge.source,edge.label,edge.target].filter(Boolean).join(' → ')
  }
  const positionsToShow=restorePositions(layout,saved,228,height,gap)
  const nodes=ordered.map(a=>{
   const platform=byPlatform?(named(m.targets,a.platformId)||'Platform not mapped'):null
   return {id:a.id,type:'screen',zIndex:2,position:positionsToShow.get(a.id),data:{a,d,s:screenState(a),wire,platform}}
  })
  return {nodes,edges:[...routes.values()],layout,groups,mapMode}
 },[key,d,s,previous])
 function savePosition(e,node){
  const saved=readLayout(key,previous)
  try{localStorage.setItem(key,JSON.stringify({...saved,[node.id]:node.position}))}catch{}
 }
 const viewKey=JSON.stringify([key,d,s,list.map(a=>a.id)])
 return <FocusedCanvas key={viewKey} {...{m,list,mode,mapMode,showAll,setAll,active,nodes,edges,layout,groups,select,navigate,savePosition,viewKey,variant}} storageKey={key}/>
}

const emptyFilters={query:'',feature:'',platform:''}
function CompactLabels(){
 const {active,showAll}=useContext(Focus)
 const compact=useViewportStore(compactScale)
 const {setEdges}=useReactFlow()
 useEffect(()=>{
  setEdges(edges=>edges.map(e=>{
   const direct=e.source===active||e.target===active
   const direction=direct?e.source===active?'out':'in':'other'
   const primary=e.data.path==='main'
   const color=direct||primary?'var(--link)':'var(--edge)'
   return {...e,hidden:!showAll&&e.data.path==='extra',markerEnd:{...e.markerEnd,color,width:direct?16:18,height:direct?16:18},
    style:{...e.style,stroke:color,strokeWidth:direct?2.6:primary?2.2:1.8},className:'gf-'+e.data.path+' gf-'+direction+(compact?' gf-compact':''),zIndex:direct?1:0}
  }))
 },[active,compact,showAll,setEdges])
 return null
}

function FocusedCanvas({m,list,mode,mapMode,showAll,setAll,active,nodes,edges,layout,groups,select,navigate,savePosition,viewKey,variant,storageKey}){
 const shown=useMemo(()=>showAll?edges:edges.filter(e=>e.data.path!=='extra'),[edges,showAll])
 const extra=useMemo(()=>edges.filter(e=>e.data.path==='extra').length,[edges])
 const cameraKey='genora-camera:'+location.pathname+viewKey
 const [camera]=useState(()=>{
  try{return readCamera(sessionStorage.getItem(cameraKey),active)}catch{return undefined}
 })
 // The viewport callback also receives programmatic fit/zoom changes.
 // Keep high-frequency pointer updates out of storage and React rendering.
 const latest=useRef(null)
 function remember(viewport){
  latest.current={...viewport,id:active}
 }
 useEffect(()=>{
  function persist(){
   try{if(latest.current)sessionStorage.setItem(cameraKey,JSON.stringify(latest.current))}catch{}
  }
  window.addEventListener('pagehide',persist)
  return ()=>{window.removeEventListener('pagehide',persist);persist()}
 },[cameraKey])
 const [filters,setFilters]=useResourceFilters('xpfind',emptyFilters)
 const {near,connections}=useMemo(()=>neighbourhood(edges,active,mapMode==='hierarchy'),[edges,active,mapMode])
 const results=useMemo(()=>canvasMatches(list,filters),[list,filters])
 const matches=filters.query.trim()||filters.platform||filters.feature?targets(results):null
 return <div className="graph" data-mode={mode} data-sitemap={mapMode}>
  <Focus.Provider value={{near,active,matches,select,variant,navigate,showAll,setAll,extra}}>
   <ReactFlowProvider defaultNodes={nodes} defaultEdges={edges} initialMinZoom={0.07} initialMaxZoom={3}>
    <ViewControls {...{active,storageKey,layout,camera,list,connections,filters,setFilters,results,mapMode}} model={m}/>
    <CanvasPaths edges={shown}><ReactFlow edgeTypes={edgeTypes} defaultViewport={camera} nodeTypes={types} elevateEdgesOnSelect={false} nodesConnectable={false} deleteKeyCode={null} minZoom={0.07} maxZoom={3} onNodeDragStop={savePosition} onViewportChange={remember}>
     <RankGroups {...{layout,groups}}/>
     <CompactLabels/>
     <Background gap={20} color="var(--dots)"/><Controls showFitView={false}/>
     <MiniMap style={{width:116,height:68}} pannable zoomable nodeColor={n=>n.id===active||matches?.has(n.id)?'var(--link)':'var(--dots)'} maskColor="var(--mask)"/>
    </ReactFlow></CanvasPaths>
   </ReactFlowProvider>
  </Focus.Provider>
 </div>
}

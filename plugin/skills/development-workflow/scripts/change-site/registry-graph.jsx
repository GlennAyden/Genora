import React,{useLayoutEffect,useMemo,useRef,useState} from 'react'
import {ReactFlow,Background,Controls,Position,MarkerType} from '@xyflow/react'
import {graphLayout} from './graph-layout.mjs'
import {typeOf} from './registry-model.mjs'
import {registryTab} from './registry-tools.mjs'

function diagram(model,walk,center,fieldName){
 // Bound layout cost for dense projects. The full path list remains available.
 const ids=walk.ids.slice(0,70),keys=new Map(ids.map((id,i)=>[id,'n'+i]))
 const grouped=new Map()
 for(const edge of walk.edges){
  const source=keys.get(edge.from),target=keys.get(edge.to)
  if(!source||!target)continue
  const id=source+'-'+target
  if(!grouped.has(id))grouped.set(id,{id,source,target,fields:[]})
  grouped.get(id).fields.push(fieldName(edge.field))
 }
 const positions=graphLayout(keys.values(),grouped.values(),{width:210,height:84,nodesep:22})
 const nodes=ids.map(id=>{
  const key=keys.get(id),row=model.index.get(id)
  return {id:key,position:positions.get(key),sourcePosition:Position.Right,targetPosition:Position.Left,
   selected:false,className:id===center?'rg-root':'',data:{label:<div title={[id,row?.name].filter(Boolean).join(' · ')}><small>{id===center?'Focus · ':''}{row?typeOf(row):'Missing reference'}</small><strong>{row?.name||id}</strong><code>{id}</code></div>},focusable:false}
 })
 const edges=[...grouped.values()].map(({fields,...e})=>({...e,ariaLabel:fields.join(', '),markerEnd:{type:MarkerType.ArrowClosed},style:{stroke:'var(--edge)'},focusable:false}))
 return {nodes,edges}
}
export default function MapView({model,walk,center,link,fieldName}){
 const {nodes,edges}=useMemo(()=>diagram(model,walk,center,fieldName),[model,walk,center,fieldName])
 const panel=useRef(),[expanded,expand]=useState(false)
 const [view,setView]=useState(null)
 const [picked,pick]=useState(()=>new URLSearchParams(location.search).get('rg_focus')||center)
 const active=walk.ids.slice(0,nodes.length).includes(picked)?picked:center
 const row=model.index.get(active)
 useLayoutEffect(()=>{
  const el=panel.current
  if(expanded)el.showModal()
  else if(el.open)el.close()
 },[expanded])
 const diagramRef=useRef()
 useLayoutEffect(()=>{
  const node=diagramRef.current
  const adjust=()=>{
   const r=node.getBoundingClientRect()
   if(!expanded&&innerHeight<500&&r.top>innerHeight*.6&&window.scrollY<node.offsetTop)
    node.scrollIntoView({block:'center',behavior:'instant'})
   view?.fitView({maxZoom:1,padding:.13})
  }
  const resize=new ResizeObserver(adjust)
  resize.observe(node)
  return ()=>resize.disconnect()
 },[expanded,view])
 const select=pick
 const content=<>
  <div className="rg-controls"><div aria-live="polite">{row?link(row):active} {active!==center&&row&&<a href={registryTab(new URLSearchParams(location.search),'02',active)}>Focus here</a>}</div>
   <select aria-label="Inspect graph node" title="Inspect graph node" value={active} onChange={e=>select(e.target.value)}>
    {nodes.map((node,i)=><option key={node.id} value={walk.ids[i]}>{walk.ids[i]}</option>)}
   </select>
   <button onClick={()=>expand(!expanded)}>{expanded?'Exit full screen':'Full screen'}</button>
  </div>
  <div className="rg-graph" ref={diagramRef} role="group" aria-label="Reference map">
   <ReactFlow nodes={nodes.map((n,i)=>({...n,selected:walk.ids[i]===active}))} edges={edges} nodesDraggable={false} nodesConnectable={false} edgesFocusable={false}
    onInit={setView} fitView fitViewOptions={{maxZoom:1,padding:0.13}} minZoom={0.01} maxZoom={2.5}
    onNodeClick={(_,node)=>select(walk.ids[Number(node.id.slice(1))])} preventScrolling={false}>
    <Background/><Controls position="bottom-left" showInteractive={false}/>
   </ReactFlow>
  </div>
  <div className="rg-controls"><span>Arrows follow references. Select a node to inspect its ID.</span>
   <button onClick={()=>view?.fitView({nodes:[{id:'n0'}],maxZoom:1})}>Center focus</button>
  </div>
 </>
 return <>
  {!expanded&&content}
  <dialog className="rg-wide" ref={panel} aria-label="Relationship graph" onCancel={()=>expand(false)}>{expanded&&content}</dialog>
 </>
}

import React,{useMemo,useEffect,useRef} from 'react'
import {ReactFlow,Panel,useReactFlow,useNodesInitialized,Background,Controls,MiniMap,Position,Handle,MarkerType} from '@xyflow/react'
import * as dagre from '@dagrejs/dagre'
const photo=(a,d,s)=>a.views?.find(x=>x.device===d&&x.state===s)
function Screen({data:{a,d,s,wire,open}}){
 const v=photo(a,d,s)
 return <div className="screen"><Handle type="target" position={Position.Left}/><button onClick={open}><small className="badge" data-status={a.status}>{a.id} · {a.status||'Perlu definisi'}</small><strong>{a.name}</strong>{wire&&(v?.actual||v?.design?<img draggable="false" src={v.actual||v.design}/>:<em><span aria-hidden="true">▧</span>Belum ada pratinjau</em>)}<small>{wire?(v?.actual?'Capture · ':v?.design?'Desain · ':''):''}{a.route}</small></button><Handle type="source" position={Position.Right}/></div>
}
const types={screen:Screen}
function ViewControls({active,storageKey,layout}){
 const {fitView,getNodes,setNodes}=useReactFlow()
 const frame=useRef(null)
 useEffect(()=>()=>cancelAnimationFrame(frame.current),[])
 function reset(){
  // Keep the mounted canvas and camera. Move only cards displaced from the layout.
  cancelAnimationFrame(frame.current)
  localStorage.removeItem(storageKey)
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
 const focus=()=>fitView({nodes:[{id:active}],minZoom:1,maxZoom:1})
 useEffect(()=>{if(ready&&active)focus()},[ready,active,fitView])
 return <Panel position="top-left" className="view-switch">
  <button onClick={focus}>Fokus layar</button>
  <button onClick={()=>fitView({padding:.1,maxZoom:1})}>Lihat semua</button>
  <button onClick={reset}>Tata ulang</button>
 </Panel>
}
export default function Graph({m,list,mode,d,s,select,role,active}){
 const wire=mode==='Wireflow',key=JSON.stringify([m.id||m.title,mode,role,list.map(a=>a.id)])
 const {nodes,edges,layout}=useMemo(()=>{
 const g=new dagre.graphlib.Graph().setGraph({rankdir:'LR',ranksep:138,nodesep:52}).setDefaultEdgeLabel(()=>({}))
 const height=wire?245:105
 for(const a of list)g.setNode(a.id,{width:228,height})
 const edges=[]
 function add(source,target,label){
 if(!g.hasNode(source)||!g.hasNode(target))return
 g.setEdge(source,target)
 edges.push({id:'e'+edges.length,source,target,label,markerEnd:{type:MarkerType.ArrowClosed,color:"var(--edge)"},style:{stroke:'var(--edge)',strokeWidth:2},labelStyle:{fontSize:13,fill:'var(--text)',fontWeight:600},labelBgStyle:{fill:'var(--paper)'},labelBgBorderRadius:5})
 }
 for(const a of list)if(mode==='Sitemap'){if(a.parent)add(a.parent,a.id,'')}else for(const x of a.actions||[])add(a.id,x.to,x.label)
 dagre.layout(g)
 const saved=JSON.parse(localStorage.getItem(key)||'{}')
 const layout=new Map()
 const nodes=list.map(a=>{
  const {x,y}=g.node(a.id)
  const position={x:x-114,y:y-height/2}
  layout.set(a.id,position)
  return {id:a.id,type:'screen',position:saved[a.id]||position,data:{a,d,s,wire,open:()=>select(a.id)}}
 })
 return {nodes,edges,layout}
 },[key,d,s])
 function savePosition(e,node){
  const saved=JSON.parse(localStorage.getItem(key)||'{}')
  localStorage.setItem(key,JSON.stringify({...saved,[node.id]:node.position}))
 }
 return <div className="graph">
  <ReactFlow key={key+d+s} defaultNodes={nodes} defaultEdges={edges} nodeTypes={types} nodesConnectable={false} deleteKeyCode={null} minZoom={0.07} maxZoom={3} onNodeDragStop={savePosition}>
   <ViewControls active={active} storageKey={key} layout={layout}/>
   <Background gap={20} color="var(--dots)"/><Controls/><MiniMap pannable zoomable nodeColor="var(--dots)" maskColor="var(--mask)"/>
  </ReactFlow>
 </div>
}

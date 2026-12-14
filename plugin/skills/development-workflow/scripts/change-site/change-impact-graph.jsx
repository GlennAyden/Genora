import React,{useState,useMemo} from 'react'
import {ReactFlow,Background,Controls,Position,MarkerType} from '@xyflow/react'
import {graphLayout} from './graph-layout.mjs'
import {recordURL} from './record-links.mjs'
import {caption} from './product-data.mjs'
import {scopedLinks} from './change-model.mjs'

export default function Graph({g,registry,index,m}){
 const all=useMemo(()=>scopedLinks(g,registry),[g,registry])
 const choices=[...new Set(all.flatMap(e=>[e.from,e.to]))].sort()
 const [center,choose]=useState(()=>[...g.scope.features,...g.directIds||[]].find(id=>choices.includes(id))||'')
 const {nodes,edges}=useMemo(()=>{
  const links=center?all.filter(e=>e.from===center||e.to===center):all
  const ids=new Set(links.flatMap(e=>[e.from,e.to]))
  const positions=graphLayout(ids,links,{width:190,height:82,nodesep:28})
  const nodes=[...ids].map(id=>{
   const row=index.get(id)
   const text=caption(row)
   return {id,position:positions.get(id),sourcePosition:Position.Right,targetPosition:Position.Left,
    className:g.directIds?.includes(id)?'ch-direct':'',data:{label:<a href={recordURL(row?.type,id,m)} title={text}>
     <b>{id}</b>{text!==id&&<span>{text}</span>}</a>}}
  })
  const edges=links.map((e,i)=>({id:'link-'+i,source:e.from,target:e.to,ariaLabel:e.from+' '+e.field+' '+e.to,
   markerEnd:{type:MarkerType.ArrowClosed}}))
  return {nodes,edges}
 },[g,all,center,index,m])
 if(!nodes.length)return <p className="ch-empty">No mapped links within this change. See List view for files and references.</p>
 return <>
  <label className="ch-center">Focus on <select value={center} onChange={e=>choose(e.target.value)}>
   <option value="">All linked items · {choices.length}</option>
   {choices.map(id=><option key={id} value={id}>{id} · {caption(index.get(id))}</option>)}
  </select></label>
  <p className="ch-muted">{center?'Showing immediate connections. ':''}Arrows follow recorded references. Highlighted nodes are direct references.</p>
  <div className="ch-graph"><ReactFlow key={center} fitViewOptions={{minZoom:center?0.74:0.03,maxZoom:1.15}} nodes={nodes} edges={edges} fitView minZoom={0.03} nodesConnectable={false} nodesDraggable={false} preventScrolling={false}>
   <Background/><Controls showInteractive={false}/>
  </ReactFlow></div>
 </>
}

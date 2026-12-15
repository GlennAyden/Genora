import React,{createContext,useContext,useMemo} from 'react'
import {BaseEdge,useNodes,ViewportPortal} from '@xyflow/react'
import {routeCanvas} from './canvas-routing.mjs'

const Paths=createContext(null)
function CanvasEdge({id,markerEnd,style,label,labelStyle,labelBgStyle,labelBgBorderRadius,interactionWidth}){
 const route=useContext(Paths)?.get(id)
 if(!route)return null
 const {path,capacity,labelX,labelY,points,shared}=route
 const text=String(label||'')
 const shown=text.length<=capacity?text:capacity>=5?text.slice(0,capacity-1)+'…':''
 return <>
  {text&&<title>{text}</title>}
  {!shared&&<path d={path} className="gf-underlay" fill="none" strokeWidth={style.strokeWidth+4} pointerEvents="none"/>}
  <circle cx={points[0].x} cy={points[0].y} r={3} fill={style.stroke} pointerEvents="none"/>
  <BaseEdge {...{id,path,markerEnd,style,interactionWidth,labelX,labelY,labelStyle,labelBgStyle,labelBgBorderRadius}} label={shown}/>
 </>
}
export const edgeTypes={canvas:CanvasEdge}
export function CanvasPaths({edges,children}){
 const nodes=useNodes()
 const paths=useMemo(()=>routeCanvas(nodes,edges),[nodes,edges])
 return <Paths.Provider value={paths}>{children}</Paths.Provider>
}
export function RankGroups({groups,layout}){
 const nodes=useNodes()
 if(!groups.length)return null
 const pinned=new Map(nodes.map(n=>[n.id,n.position]))
 return <ViewportPortal>{groups.map(g=>{
  // Never leave a background claiming membership after the user moves cards.
  if(g.ids.some(id=>pinned.get(id)?.x!==layout.get(id).x||pinned.get(id)?.y!==layout.get(id).y))return null
  return <div className="gf-rank" key={g.ids[0]} data-platform={!!g.platform} aria-hidden="true"
   style={{left:g.x-20,top:g.y-(g.platform?92:68),width:g.width+40,height:g.height+(g.platform?114:90)}}>
   <span>{g.title||g.ids.length+' screens at this level'}</span>
  </div>
 })}</ViewportPortal>
}

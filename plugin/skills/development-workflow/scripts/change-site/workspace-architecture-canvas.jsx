import React,{useId,useImperativeHandle,useLayoutEffect,useRef,useState} from 'react'
import {ScreenThumbnail} from './workspace-design-thumbnail.jsx'
import {labels,link} from './workspace-route.mjs'
import {connector,colorFor,relationLabel} from './workspace-architecture-graph.mjs'

function Wires({view,mini=false}){
 const prefix=useId().replace(/[^a-z0-9]/gi,'')
 const seen=new Set()
 return <svg aria-hidden="true" viewBox="0 0 810 724" width="810" height="724" className="am-wires">
 <defs>{['teal','blue','accent','gold'].map(color=><marker key={color} id={prefix+color} orient="auto" markerWidth="9" markerHeight="10" refX="8" refY="5" markerUnits="userSpaceOnUse">
  <path d="M2 0 L8 5 L2 10" stroke={'var(--'+color+')'} strokeWidth="2" fill="none"/>
 </marker>)}</defs>
 {view.links.map((e,i)=>{
  const a=view.layout.get(e.from),b=view.layout.get(e.to),key=JSON.stringify([e.from,e.to])
  if(seen.has(key))return null
  seen.add(key)
  const color=view.title&&b.slot===0?'accent':a.kind==='requirement'?'accent':a.kind==='feature'?colorFor(b.kind):colorFor(a.kind)
  const side=a.slot===0?b:a
  const vertical=a.cx===b.cx
  const text=relationLabel(e)
  const title=[a.title,text,b.title].join(' → ')
  const x=vertical?a.cx+14:side.cx+(side.cx<405?31:-31)
  const y=vertical?(a.cy+b.cy)/2+10:side.cy<a.cy||side.cy<b.cy?side.cy+side.height/2+25:side.cy-side.height/2-16
  return <g key={i}><title>{title}</title>
   <path d={connector(a,b)} stroke={'var(--'+color+')'} markerEnd={!mini&&e.directed!==false?'url(#'+prefix+color+')':undefined} fill="none" strokeWidth={mini?7:1.7}/>
   {!mini&&text&&a!==b&&(vertical||a.slot===0||b.slot===0)&&<text x={x} y={y} textAnchor={vertical?'start':'middle'} fill={'var(--'+color+')'}>{text.length>16?text.slice(0,15)+'…':text}</text>}
  </g>
 })}
 {mini&&view.objects.map(n=><rect key={n.id} x={n.cx-78} y={n.cy-35} width="156" height="70" rx="10" fill={n.slot?'var(--control)':'var(--accent)'} stroke="var(--dim)" strokeWidth="5"/>)}
 </svg>
}
function ObjectNode({node:n,inspect}){
 const {slot,kind,id,image,title,caption}=n
 const active=!slot
 const style={left:n.x,top:n.y,height:n.height,'--node':'var(--'+(n.annotation?'gold':colorFor(kind))+')'}
 return <button className="am-node" type="button" data-kind={kind} aria-pressed={active}
  title={labels([title,id,caption])} style={style} onClick={()=>inspect(n)}>
 <b>{n.badge||kind}{active&&!n.badge?'　/　'+id:''}</b>
 <strong>{title}</strong>
 {image&&slot!==5?<ScreenThumbnail screen={n.screen} variant={active?'focus':undefined}/>:<small>{caption}</small>}
 </button>
}
export default function MapCanvas({view,select,expand,wide,scope,extra,tools,legend,cameraRef,footer}){
 const panel=useRef(null),drag=useRef(null)
 const [fit,setFit]=useState(1),[camera,move]=useState({x:0,y:0,zoom:1})
 const {objects,links}=view,focus=objects[0]
 useLayoutEffect(()=>{
  const measure=()=>setFit(Math.min(panel.current.clientWidth/810,panel.current.clientHeight/724))
  const observer=new ResizeObserver(measure)
  measure();observer.observe(panel.current)
  return ()=>observer.disconnect()
 },[])
 function zoom(action){
  if(action==='fit')move({x:0,y:0,zoom:1})
  else if(action==='native'&&fit)move({x:0,y:0,zoom:1/fit})
  else if(typeof action==='object')move({x:(405-action.cx)*fit*1.5,y:(362-action.cy)*fit*1.5,zoom:1.5})
  else move({x:0,y:0,zoom:Math.min(4,camera.zoom*1.32)})
 }
 useImperativeHandle(cameraRef,()=>zoom)
 function key(e){
  if(e.target!==e.currentTarget)return
  if(e.key==='+'||e.key==='=')zoom('in')
  else if(e.key==='-')move({...camera,zoom:Math.max(.5,camera.zoom/1.3)})
  else if(e.key==='0')zoom('fit')
  else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
   move({...camera,x:camera.x+(e.key==='ArrowLeft'?32:e.key==='ArrowRight'?-32:0),y:camera.y+(e.key==='ArrowUp'?32:e.key==='ArrowDown'?-32:0)})
  }else return
  e.preventDefault()
 }
 function pointer(e){
  if(e.target.closest('button,a')||e.button!==0)return
  drag.current={x:e.clientX-camera.x,y:e.clientY-camera.y}
  e.currentTarget.setPointerCapture(e.pointerId)
 }
 return <div className="am-map" ref={panel} role="region" aria-label="Architecture canvas" tabIndex="0" onKeyDown={key}
  onPointerDown={pointer} onLostPointerCapture={()=>drag.current=null} onPointerMove={e=>{
   const p=drag.current
   if(p&&e.currentTarget.hasPointerCapture(e.pointerId))move({...camera,x:e.clientX-p.x,y:e.clientY-p.y})
  }}>
 <div className="am-overlay"><b>{scope}　/　{footer?view.title||focus.title:objects.length+' OBJECTS　·　'+links.length+' LINKS'}{extra}</b>
 <button onClick={legend}>{footer?'Scope':'Legend'}　↗</button></div>
 <div className="am-plane" style={{transform:'translate('+camera.x+'px,'+camera.y+'px) scale('+(fit*camera.zoom)+')'}}>
 <Wires view={view}/>
 {objects.filter(n=>n.heading).map(n=><span className="am-role" key={'role:'+n.id} style={{left:n.x,top:n.y-37}}>{n.heading}</span>)}
 {objects.map(n=><ObjectNode key={n.id} node={n} inspect={select}/>)}
 </div>
 {footer||<><button aria-label="Mini map" className="am-mini" onClick={tools}><Wires view={view} mini/></button>
 <div className="am-overlay am-bottom">
 <button onClick={()=>zoom('fit')}>−　Fit all</button><button onClick={()=>zoom('in')}>+　Focus</button>
 <button onClick={()=>zoom('native')}>1:1</button><button onClick={expand}>{wide?'Exit full screen':'Full screen'}</button>
 <a href={link('Knowledge','Registry',focus.id)}>Relationships　↗</a></div></>}</div>
}

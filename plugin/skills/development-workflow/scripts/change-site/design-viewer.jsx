import React,{useState,useRef,useLayoutEffect} from 'react'
import {zoomImage,zoomLimits} from './experience-preview.mjs'
import './design-viewer.css'

const clamp=(n,l,h)=>Math.min(h,Math.max(l,n))
const initial={zoom:null,x:0,y:0}
function Surface({item,second,mode,amount,position,set,measure,fail,onSize}){
 const ref=useRef(),drag=useRef()
 const [size,resize]=useState([0,0]),[image,loaded]=useState(null)
 useLayoutEffect(()=>{
  const observer=new ResizeObserver(([e])=>resize([e.contentRect.width,e.contentRect.height]))
  observer.observe(ref.current)
  return ()=>observer.disconnect()
 },[])
 const [width,height]=size
 const fit=image?Math.min(width/image.w,height/image.h):1
 const scale=position.zoom??fit
 const w=image?image.w*scale:0,h=image?image.h*scale:0
 const bound=(n,content,box)=>clamp(n,-Math.max(0,content-box)/2,Math.max(0,content-box)/2)
 const x=bound(position.x,w,width),y=bound(position.y,h,height)
 useLayoutEffect(()=>{if(measure&&fit>0)measure(fit)},[fit,measure])
 function pan(dx,dy){
  set(p=>({...p,x:bound(x+dx,w,width),y:bound(y+dy,h,height)}))
 }
 return <div ref={ref} className="dv-canvas" tabIndex={0} role="group" aria-label={item.title+' · Drag or use arrow keys to pan'}
  data-drag={w>width+1||h>height+1}
  onPointerDown={e=>{
   if(e.button||!(w>width+1||h>height+1))return
   ref.current.setPointerCapture(e.pointerId)
   drag.current=[e.clientX,e.clientY]
  }}
  onLostPointerCapture={()=>{drag.current=null}}
  onPointerMove={e=>{
   if(!drag.current||!ref.current.hasPointerCapture(e.pointerId))return
   pan(e.clientX-drag.current[0],e.clientY-drag.current[1])
   drag.current=[e.clientX,e.clientY]
  }}
  onKeyDown={e=>{
   const step={ArrowUp:[0,48],ArrowLeft:[48,0],ArrowDown:[0,-48],ArrowRight:[-48,0]}[e.key]
   if(step&&(w>width+1||h>height+1)){e.preventDefault();pan(...step)}
  }}>
  <div className="dv-layer" style={{width:w||'100%',height:h||'100%',transform:'translate(-50%,-50%) translate('+x+'px,'+y+'px)'}}>
   <img draggable="false" src={item.src} alt={item.title} onError={()=>fail(item.src)} onLoad={e=>{
    const size={w:e.currentTarget.naturalWidth,h:e.currentTarget.naturalHeight}
    loaded(size)
    onSize?.(size)
   }}/>
   {image&&item.overlay}
   {second&&<>
    <img draggable="false" src={second.src} alt={second.title} onError={()=>fail(second.src)}
     style={mode==='Overlay'?{opacity:amount/100}:{clipPath:'inset(0 '+(100-amount)+'% 0 0)'}}/>
    {mode==='Slider'&&<i style={{left:amount+'%'}}/>}
   </>}
  </div>
 </div>
}

function ViewerBody({items,mode,close,enlarge,start,present,source}){
 const [dimensions,setDimensions]=useState(null)
 const [position,set]=useState(start?.position||initial),[fit,measure]=useState(1),[amount,adjust]=useState(start?.amount??50)
 const scale=position.zoom??fit
 const paired=mode==='Overlay'||mode==='Slider'
 const change=factor=>set(previous=>zoomImage(previous,fit,factor))
 const [failed,mark]=useState([])
 const fail=src=>mark(list=>list.includes(src)?list:[...list,src])
 const active=paired?items.slice(0,1):items
 const unavailable=item=>(paired?items:[item]).some(t=>failed.includes(t.src))
 const ready=active.find(item=>!unavailable(item))
 const [lower,upper]=zoomLimits(fit)
 return <div className="dv-body">
  <div className="dv-controls" role="group" aria-label="Image controls">
   {source&&!close&&<div className="pv-source">
    {source}
    {ready&&dimensions&&<span>{dimensions.w} × {dimensions.h}</span>}
    {ready&&<a href={ready.src} target="_blank" rel="noreferrer" title="Open original" aria-label={'Open original · '+ready.title}>↗</a>}
   </div>}
   {ready&&<>
   <button aria-label="Zoom out" disabled={scale<=lower} onClick={()=>change(.8)}>−</button>
   <output>{Math.round(scale*100)}%</output>
   <button aria-label="Zoom in" disabled={scale>=upper} onClick={()=>change(1.25)}>+</button>
   <button aria-label="Actual size" onClick={()=>set({...initial,zoom:1})}>1:1</button>
   <button aria-label="Fit image" aria-pressed={position.zoom===null} onClick={()=>set(initial)}>Fit</button>
   <button aria-label="Reset view" onClick={()=>{set(initial);adjust(50)}}>Reset</button>
   </>}
   {close?<button onClick={close} aria-label="Close image viewer">Close ×</button>:
    ready&&<button onClick={present||(()=>enlarge({position,amount}))} title={present?'Open presentation':'Full screen image'} aria-label="Full screen image">⛶</button>}
   {paired&&ready&&<label>{mode==='Slider'?'Reveal':'Opacity'}
    <input type="range" min="0" max="100" value={amount} onChange={e=>adjust(Number(e.target.value))}/>{amount}%
   </label>}
  </div>
  <div className="dr-frames" data-count={active.length}>
   {active.map(item=><figure key={item.field} data-frame={item.field}>
    {(!source||close)&&<figcaption>{(paired?items:[item]).map(t=><span key={t.field}>
     {failed.includes(t.src)?t.title:<a href={t.src} target="_blank" rel="noreferrer" title="Open original">{t.title} ↗</a>}
     {t.detail&&<small>{t.detail}</small>}
    </span>)}</figcaption>}
    {unavailable(item)?<div role="status" className="dv-error">Image unavailable. Check the bundled file or select another source.</div>:
     <Surface key={item.src} {...{item,position,set,mode,amount,fail}} onSize={source&&!close?setDimensions:null} second={paired?items[1]:null} measure={item===ready?measure:null}/>}
   </figure>)}
  </div>
 </div>
}

export function Enlarged({onDismiss,...props}){
 const dialog=useRef()
 useLayoutEffect(()=>{
  const node=dialog.current
  node.showModal()
  return ()=>{node.close()}
 },[])
 return <dialog ref={dialog} aria-label="Image viewer" className="dv-full" onClose={onDismiss}>
  <ViewerBody {...props} close={()=>dialog.current.close()}/>
 </dialog>
}

export function InspectImage({src,title,className=""}){
 const [open,toggle]=useState(false)
 const [failed,mark]=useState(null)
 if(!src||failed===src)return <span className="dv-error" role="status">Preview unavailable</span>
 return <>
  <button className={('dp-image '+className).trim()} aria-label={'Inspect '+title} onClick={()=>toggle(true)}>
   <img src={src} alt={title} onError={()=>mark(src)}/>
  </button>
  {open&&<Enlarged items={[{field:'option',src,title}]} onDismiss={()=>toggle(false)}/>}
 </>
}

export function ImageViewer(props){
 const [large,enlarge]=useState(null)
 return <>
  <ViewerBody {...props} enlarge={enlarge}/>
  {large&&<Enlarged {...props} start={large} onDismiss={()=>enlarge(null)}/>}
 </>
}


import React,{useEffect,useState,useRef} from 'react'

export function FullScreen({fallback,canvas}){
 const [active,show]=useState(()=>!!document.fullscreenElement)
 const button=useRef()
 const [inline,setInline]=useState(false)
 useEffect(()=>{
  if(!canvas||!inline)return
  const region=button.current.closest('.workspace')
  const siblings=[...region.parentElement.children].filter(el=>el!==region&&!el.inert)
  siblings.forEach(el=>el.inert=true)
  const exit=e=>{if(e.key==='Escape')setInline(false)}
  document.addEventListener('keydown',exit)
  return ()=>{siblings.forEach(el=>el.inert=false);document.removeEventListener('keydown',exit)}
 },[canvas,inline])
 const [failed,warn]=useState(false)
 useEffect(()=>{
  const update=()=>show(!!document.fullscreenElement)
  document.addEventListener('fullscreenchange',update)
  return ()=>document.removeEventListener('fullscreenchange',update)
 },[])
 async function toggle(){
  try{
   warn(false)
   if(inline)return setInline(false)
   if(document.fullscreenElement)await document.exitFullscreen()
   else await (canvas?button.current.closest('.workspace'):document.documentElement).requestFullscreen()
  }catch{if(canvas)setInline(true);else{warn(true);fallback?.()}}
 }
 return <><button ref={button} className={canvas?"gf-expand":undefined} data-inline={inline} aria-pressed={active||inline} onClick={toggle}>{active||inline?'Exit full screen':'Full screen'}</button>
  {failed&&<small role="status">Full screen unavailable in this browser.</small>}</>
}

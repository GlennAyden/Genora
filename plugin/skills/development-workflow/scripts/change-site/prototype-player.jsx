import React,{useLayoutEffect,useRef,useState} from 'react'
import {PrototypePanel,hasPrototypeFlow} from './prototype-panel.jsx'
import {ImageViewer} from './design-viewer.jsx'
import {journeyStop,variantName,prototypeFrame} from './experience-preview.mjs'
import {views,named,targets} from './canvas-model.mjs'
import {screenLink} from './experience-model.mjs'
import {Time} from './studio-time.jsx'
import './prototype-player.css'

// Keep the DOM and tab sequence in visual order, including after rotation.
function usePreviewFirst(presenting){
 const query=presenting?'(max-width:760px),(max-height:520px)':'(max-width:760px)'
 const [first,set]=useState(()=>matchMedia(query).matches)
 useLayoutEffect(()=>{
  const media=matchMedia(query)
  const update=()=>set(media.matches)
  update()
  media.addEventListener('change',update)
  return ()=>media.removeEventListener('change',update)
 },[query])
 return first
}

function usePresentation(root){
 const [active,set]=useState(false)
 const opener=useRef(null)
 useLayoutEffect(()=>{
  if(!active)return
  const prior=opener.current,y=window.scrollY
  const isolated=[]
  for(let el=root.current;el&&el!==document.body;el=el.parentElement){
   for(const sibling of el.parentElement.children){
    if(sibling!==el&&!sibling.inert){sibling.inert=true;isolated.push(sibling)}
   }
  }
  const player=root.current,bar=player.querySelector('.pp-journey')
  const reveal=({target})=>{
   if(bar.contains(target))return
   requestAnimationFrame(()=>{
    if(!active||document.activeElement!==target||!player.contains(target))return
    const box=target.getBoundingClientRect(),top=bar.getBoundingClientRect().bottom+8
    const bottom=player.getBoundingClientRect().bottom-8
    if(box.top<top)player.scrollTop-=top-box.top
    else if(box.bottom>bottom)player.scrollTop+=Math.min(box.top-top,box.bottom-bottom)
   })
  }
  player.addEventListener('focusin',reveal)
  player.querySelector('.pp-present').focus()
  const escape=e=>{if(e.key==='Escape')set(false)}
  document.addEventListener('keydown',escape)
  return ()=>{
   player.removeEventListener('focusin',reveal)
   document.removeEventListener('keydown',escape)
   isolated.forEach(el=>el.inert=false)
   window.scrollTo(0,y)
   const target=prior?.isConnected&&prior.getClientRects().length?prior:root.current?.querySelector('.pp-present')
   // React can restore the previously active child during the commit.
   requestAnimationFrame(()=>{
    if(target?.isConnected&&player.dataset.present==='false')target.focus({preventScroll:true})
   })
  }
 },[active])
 return [active,()=>{
  if(!active)opener.current=document.activeElement
  set(v=>!v)
 }]
}

function Guidance({screen,view,state,device,actions}){
 const other=views(screen).find(t=>t!==view&&(t.design||t.actual||t.prototypeImage))
 const open=(mode,v)=>screenLink(mode,screen.id,{device:v?.device||device,state:v?.state||state,variant:v?.id})
 return <div className="pp-empty">
  <strong>No image for this selection.</strong>
  {actions.length>0&&<p>Continue with the listed actions.</p>}
  <div className="xp-actions">
   <a href={open('Design',view)}>Open design review →</a>
   {other&&<a href={open('Design',other)}>View available variant →</a>}
   <a href={open('ScreenMap',view)}>Open screen details →</a>
  </div>
 </div>
}

function Hotspots({actions,run,label,show}){
 return <div className="prototype-frame" data-show={show}>
  {actions.map((action,i)=>{
   const h=action.hotspot
   if(!h)return null
   return <button key={action.id||i} className="prototype-hotspot" data-action-id={action.id} data-choice-index={i} aria-label={label(action)} title={label(action)}
    style={{left:h.x+'%',top:h.y+'%',width:h.width+'%',height:h.height+'%'}}
    onPointerDown={e=>e.stopPropagation()} onClick={()=>run(action)}>
    <span aria-hidden="true">{i+1}</span>
   </button>
  })}
 </div>
}

export function Prototype({m,screen,view,actions,navigate,flow,goStep,steps,screens,device,state,restart,detail}){
 const root=useRef(),title=useRef(),pending=useRef(null)
 const [presenting,present]=usePresentation(root)
 const previewFirst=usePreviewFirst(presenting)
 const [show,toggle]=useState(true)
 const [selection,select]=useState(null)
 const code=screen.codePrototype
 const key=JSON.stringify([screen.id,code?.id,code?.revision])
 const live=!!code&&(selection?.key===key?selection.live:!steps.length&&screen.prototypeState!=='stale')
 const image=view.design||view.actual||view.prototypeImage
 const frame=prototypeFrame(view,live)
 const {src}=frame
 const hasSpots=!live&&image&&actions.some(t=>t.hotspot)
 const label=t=>[t.label,named(screens,t.to)].filter(Boolean).join(' → ')+(t.targetState&&t.targetState!==state?' · '+t.targetState:'')
 const stop=journeyStop(screen,flow,actions,targets(m.screens))
 const context=[named(m.targets,screen.platformId),variantName({...view,device,state:view.state?'':state})].filter(Boolean).join(' · ')
 function move(change,focus=-1){
  pending.current=focus
  select({key,live:false})
  change()
 }
 const run=t=>move(()=>navigate(t))
 const jump=i=>move(()=>goStep(i),steps[i]?.action)
 useLayoutEffect(()=>{
  if(pending.current===null)return
  const button=root.current.querySelectorAll('.prototype-buttons button')[pending.current]
  pending.current=null
  const head=title.current
  const focus=button||head
  focus.focus({preventScroll:true})
  head.scrollIntoView({block:'start',behavior:'instant'})
  if(button)button.scrollIntoView({block:'nearest',behavior:'instant'})
 })
 const viewer=src&&<ImageViewer key={JSON.stringify([src,view.id,steps.length])}
  present={present}
  items={[{...frame,
   detail:live?'Saved image only':'Simulated navigation only',
   overlay:hasSpots?<Hotspots {...{actions,run,label,show}}/>:null}]}/>
 return <div className="split pp-split">
  <article ref={root} className="prototype pp-player" data-present={presenting}
   role={presenting?'dialog':undefined} aria-modal={presenting||undefined} aria-label="Prototype player">
   <div className="pp-journey">
    <div aria-live="polite" aria-atomic="true">
     <small>{live?'Live prototype':(flow?.name?flow.name+' · ':'')+'Step '+(steps.length+1)} · {context}</small>
     <h2 tabIndex={-1} ref={title}>{screen.name}{view.state&&' · '+view.state}</h2>
    </div>
    <div className="pp-controls">
     {!live&&<>
      <button disabled={!steps.length} onClick={()=>jump(steps.length-1)}>Previous step</button>
      <button onClick={()=>move(restart)}>Restart</button>
     </>}
     <button className="pp-present" aria-pressed={presenting} onClick={present}>{presenting?'Exit presentation':'Present'}</button>
    </div>
   </div>
   {code&&<div role="group" aria-label="Preview mode" className="pp-switch">
    <button aria-pressed={!live} onClick={()=>select({key,live:false})}>Simulation</button>
    <button aria-pressed={live} onClick={()=>select({key,live:true})}>Live prototype</button>
   </div>}
   {!live&&<>
    {previewFirst&&viewer}
    {steps.length>0&&<ol className="pp-trail" aria-label="Journey history">
     {steps.map((t,i)=><li key={i}>
      <button onClick={()=>jump(i)} title={[t.device,t.state,t.viewId].filter(Boolean).join(' · ')}>
       {i+1}. {named(screens,t.id)} · {t.state}
      </button>
     </li>)}
     <li aria-current="step">{steps.length+1}. {screen.name}</li>
    </ol>}
    <div className="pp-actionbar">
     <strong>Actions</strong>
     {hasSpots&&<label><input type="checkbox" checked={show} onChange={e=>toggle(e.target.checked)}/> Show hotspots</label>}
    </div>
    <div className="prototype-buttons" role="group" aria-label="Actions">
     {actions.length?actions.map((t,i)=><button key={t.id||i} data-prototype-choice={i} aria-label={label(t)} onClick={()=>run(t)}>
      <span aria-hidden="true">{i+1}</span>{label(t)}
     </button>):<p role="status">{stop}</p>}
    </div>
    {!previewFirst&&viewer}
   </>}
   {(hasPrototypeFlow(screen)||code)&&<div hidden={!!code&&!live}>
    <PrototypePanel key={key} screen={screen} presenting={presenting}>
     {live&&(viewer||<p>No saved prototype image for this variant. Use Simulation for mapped actions.</p>)}
    </PrototypePanel>
   </div>}
   {!image&&!view.prototypeImage&&<Guidance {...{screen,view,state,device,actions}}/>}
   {view.actual&&!live&&!presenting&&<details className="pp-image pp-capture" key={view.actual}>
    <summary>Implementation preview · Saved capture</summary>
    <small>Static image{view.captured&&<> · <Time at={view.captured}/></>}{view.captureMeta?.revision&&' · '+view.captureMeta.revision}</small>
    {view.actual!==src&&<a href={view.actual} target="_blank" rel="noreferrer"><img loading="lazy" src={view.actual} alt={'Implementation capture · '+screen.name}/></a>}
   </details>}
  </article>
  {detail}
 </div>
}


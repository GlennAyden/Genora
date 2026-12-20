import React,{useLayoutEffect,useRef,useState} from 'react'
import {devices,states,initialState,variantLabel} from './canvas-model.mjs'
import {previewStates,previewSources,variantName} from './experience-preview.mjs'
import {ImageViewer} from './design-viewer.jsx'
import './preview-gallery.css'

const paths={
 desktop:'M2 4h20v13H2z M8 21h8 M12 17v4',
 tablet:'M5 2h14v20H5z M11 19h2',
 mobile:'M7 2h10v20H7z M11 19h2',
 other:'M3 4h18v16H3z M3 9h18 M9 9v11',
 collapse:'M3 4h18v16H3z M9 4v16 M16 9l-3 3 3 3',
 expand:'M3 4h18v16H3z M9 4v16 M14 9l3 3-3 3',
 previous:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',
 missing:'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M15 8h1'
}
function Icon({name}){
 return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round">
  <path d={paths[name]}/>
 </svg>
}
function deviceType(name){
 if(/tablet|ipad/i.test(name))return 'tablet'
 if(/mobile|phone|android|ios/i.test(name))return 'mobile'
 return /desktop|web|laptop/i.test(name)?'desktop':'other'
}
export function PreviewDevices({a,d,s,onVariant}){
 const options=devices(a)
 function select(device){
  if(device!==d)onVariant({device,state:states(a,device).includes(s)?s:initialState(a,device)})
 }
 if(options.length>4||options.some(name=>name.length>14))return <select className="pv-device-select" aria-label="Device" value={d} onChange={e=>select(e.target.value)}>
  {options.map(name=><option key={name}>{name}</option>)}
 </select>
 return <div className="pv-devices" role="group" aria-label="Device">
  {(options.length?options:[d]).map(name=><button type="button" key={name} aria-pressed={d===name} onClick={()=>select(name)}>
   <Icon name={deviceType(name)}/>{name}
  </button>)}
 </div>
}

function Thumbnail({src}){
 const [failed,fail]=useState(false)
 return <span className="pv-thumb">{src&&!failed?<img src={src} loading="lazy" alt="" onError={()=>fail(true)}/>:<Icon name="missing"/>}</span>
}
function StateRail({rows,index,onVariant,collapsed,toggle}){
 const rail=useRef()
 useLayoutEffect(()=>{
  if(collapsed)return
  const el=rail.current
  function reveal(){
   const active=el.querySelector('[aria-pressed=true]')
   if(!active)return
   el.scrollTop=active.offsetTop-(el.clientHeight-active.offsetHeight)/2
   el.scrollLeft=active.offsetLeft-(el.clientWidth-active.offsetWidth)/2
  }
  reveal()
  const observer=new ResizeObserver(reveal)
  observer.observe(el)
  return ()=>observer.disconnect()
 },[index,rows.length,collapsed])
 const label=collapsed?'Expand states':'Collapse states'
 return <div className="pv-states">
  <button className="pv-fold" type="button" aria-controls="preview-states"
   aria-expanded={!collapsed} aria-label={label} title={label} onClick={toggle}>
   <span>States</span><span className="pv-count">{rows.length}</span>
   <Icon name={collapsed?'expand':'collapse'}/>
  </button>
  <div className="pv-rail" id="preview-states" hidden={collapsed} ref={rail} role="group" aria-label="Screen states">
   {rows.map(({view,state,variants},i)=>{
    const image=view.design||view.prototypeImage||view.actual||view.before
    const status=!image?'No image':view.warning?'Check evidence':view.comparison?.verified?'Verified':
     variants.length>1?variants.length+' variants':!view.design?(view.prototypeImage?'Prototype':view.actual?'Capture':'Previous'):null
    return <button key={state} type="button" aria-pressed={i===index}
     title={[variantName(view),view.note].filter(Boolean).join(' · ')}
     onClick={()=>{if(i!==index)onVariant(view)}}>
     <Thumbnail key={image} src={image}/>
     <span>{state}{status&&<small>{status}</small>}</span>
    </button>
   })}
  </div>
 </div>
}

export function PreviewGallery({a,d,s,v,info,onVariant,children,project}){
 const storageKey='genora:preview-states:'+JSON.stringify([project,location.pathname])
 const [collapsed,setCollapsed]=useState(()=>{
  try{return sessionStorage.getItem(storageKey)==='closed'}catch{return false}
 })
 function toggle(){
  setCollapsed(!collapsed)
  try{sessionStorage.setItem(storageKey,collapsed?'open':'closed')}catch{}
 }
 const [preferred,setPreferred]=useState('design')
 const selector=useRef(null),restoreFocus=useRef(false)
 const rows=previewStates(a,d,s,v)
 const index=rows.findIndex(row=>row.state===s)
 const choices=rows[index]?.variants||[]
 const sources=previewSources(v)
 const current=sources.includes(preferred)?preferred:sources[0]
 const change=offset=>{if(rows[index+offset])onVariant(rows[index+offset].view)}
 useLayoutEffect(()=>{
  if(restoreFocus.current)selector.current?.focus({preventScroll:true})
  restoreFocus.current=false
 },[preferred])
 const source=sources.length>1?<select ref={selector} aria-label="Preview source" value={current} onChange={e=>{
  restoreFocus.current=true
  setPreferred(e.target.value)
 }}>
  {sources.map(field=><option key={field} value={field}>{info[field].title}</option>)}
 </select>:<strong>{info[current]?.title}</strong>
 return <div className="pv-gallery" data-folded={collapsed}>
  <StateRail {...{rows,index,onVariant,collapsed,toggle}}/>
  <div className="pv-stage" data-portrait={v.orientation==='portrait'||v.height>v.width||(!v.width&&deviceType(d)==='mobile')}>
   <div className="pv-heading">
    <h2>{a.name||a.id}</h2>
    {choices.length>1&&<select aria-label="Variant" value={v.id} onChange={e=>onVariant(choices[e.target.selectedIndex])}>
     {choices.map((t,i)=><option key={t.id||i} value={t.id}>{t.orientation||t.theme?variantLabel(t):t.id||'Default'}</option>)}
    </select>}
    <div className="pv-pager" role="group" aria-label="State navigation">
     <span className="pv-current" title={s}>{s}</span>
     <button type="button" aria-label="Previous state" disabled={index<=0} onClick={()=>change(-1)}><Icon name="previous"/></button>
     <span role="status" aria-atomic="true"><span className="gw-sr">{s} </span>{index+1} / {rows.length}</span>
     <button type="button" aria-label="Next state" disabled={index<0||index>=rows.length-1} onClick={()=>change(1)}><Icon name="next"/></button>
    </div>
   </div>
   {current?<ImageViewer key={JSON.stringify([d,s,v.id,current,v[current]])} items={[info[current]]} source={source}/>:children}
  </div>
 </div>
}

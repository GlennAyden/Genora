import React,{useEffect,useRef,useState} from 'react'
import {Enlarged} from './design-viewer.jsx'
import {optionPreview,variantName,viewedOption} from './experience-preview.mjs'
import './exploration-view.css'

export const direction=o=>[...new Set([o.id,o.name].filter(Boolean))].join(' · ')
const paths={
 previous:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',
 expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
 external:'M14 4h6v6m0-6L9 15M10 5H5v14h14v-5',
 lock:'M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v2'
}
function Icon({name}){
 return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}

function CandidateImage({src,title,onOpen,onError}){
 const [portrait,setPortrait]=useState(false)
 if(!src)return <div className="ex-unavailable" role="status">No image for this variant.</div>
 return <button type="button" className="ex-image" data-portrait={portrait} aria-label={'Inspect '+title} onClick={onOpen}>
  <img src={src} alt={title} onError={onError} onLoad={e=>setPortrait(e.currentTarget.naturalHeight>e.currentTarget.naturalWidth)}/>
 </button>
}

export function ExplorationViewer({a,d,s,v,active,browse,picked,failed,fail}){
 const [large,enlarge]=useState(false)
 const rail=useRef()
 const options=a.options,index=options.indexOf(active)
 const {image}=optionPreview(active,d,s,v)
 const title=direction(active)+' · '+(a.name||a.id)
 const description=[active.name!==active.id&&active.name,active.note].filter(Boolean).join(' · ')
 const move=i=>{if(options[i])browse(options[i])}
 useEffect(()=>{
  const parent=rail.current,button=parent.querySelector('[aria-pressed=true]')
  if(button&&parent.scrollWidth>parent.clientWidth)parent.scrollLeft=button.offsetLeft-(parent.clientWidth-button.offsetWidth)/2
 },[index])
 function navigate(e){
  const to={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:options.length-1}[e.key]
  if(to==null||e.altKey||e.metaKey||e.ctrlKey)return
  e.preventDefault()
  if(options[to]){
   move(to)
   rail.current.querySelectorAll('button')[to].focus({preventScroll:true})
  }
 }
 return <div className="ex-viewer">
  <div className="ex-header">
   <div aria-live="polite" aria-atomic="true"><h2>Option {active.id}</h2>{description&&<p>{description}</p>}</div>
   <div className="ex-controls">
    <button type="button" aria-label="Previous option" disabled={index===0} onClick={()=>move(index-1)}><Icon name="previous"/></button>
    <span>{index+1} / {options.length}</span>
    <button type="button" aria-label="Next option" disabled={index===options.length-1} onClick={()=>move(index+1)}><Icon name="next"/></button>
    <button type="button" aria-label="Full screen option" disabled={!image||failed.has(image)} onClick={()=>enlarge(true)}><Icon name="expand"/></button>
   </div>
  </div>
  <div className="ex-stage">
   {failed.has(image)?<div className="ex-unavailable" role="status">Preview unavailable. Check the file or choose another option.</div>:
    <CandidateImage key={image} src={image} title={title} onOpen={()=>enlarge(true)} onError={()=>fail(image)}/>}
  </div>
  <div className="ex-strip" ref={rail} role="group" aria-label="Design options" onKeyDown={navigate}>
   {options.map(o=>{
    const {image:src}=optionPreview(o,d,s,v)
    return <button key={o.id} className="ex-thumb" type="button" aria-pressed={o===active}
      title={o.note||direction(o)} aria-label={'View option '+direction(o)+(picked===o.id?' · Selected':'')} onClick={()=>browse(o)}>
     <strong>{o.id}</strong>
     {src&&!failed.has(src)?<img src={src} alt="" onError={()=>fail(src)}/>:<small>No image</small>}
     {picked===o.id&&<span aria-hidden="true">✓</span>}
    </button>
   })}
  </div>
  {large&&image&&<Enlarged items={[{field:'option',src:image,title}]} onDismiss={()=>enlarge(false)}/>}
 </div>
}

export function OptionInfo({active,d,s,v,failed}){
 const {image,variant}=optionPreview(active,d,s,v)
 return <div className="ex-original">
  {image&&!failed.has(image)&&<a href={image} target="_blank" rel="noreferrer"><Icon name="external"/>Open original</a>}
  {image&&<small>{variant?variantName(variant)+' · '+active.views.length+(active.views.length===1?' variant':' variants'):'General preview'}</small>}
 </div>
}

export function ReadOnlyOption({options,active,browse}){
 return <label className="ex-field">Viewing option
  <select aria-label="Viewing option" value={active.id} onChange={e=>browse(options[e.target.selectedIndex])}>
   {options.map(o=><option key={o.id} value={o.id}>{direction(o)}{o.note&&o.id===o.name?' · '+o.note:''}</option>)}
  </select>
 </label>
}

export function ReadOnlyNotice(){
 return <div className="design-picker-readonly"><Icon name="lock"/><div><b>Read-only preview</b>
  <p>Open an editable local Studio session to select and save a design.</p></div></div>
}

export function useExploration(a){
 const [viewing,setViewing]=useState(()=>viewedOption(a,new URLSearchParams(location.search)).id)
 const active=a.options.find(o=>o.id===viewing)||a.options[0]
 const [failed,setFailed]=useState(()=>new Set())
 function browse(option){
  const url=new URL(location.href)
  url.searchParams.set('screen',a.id)
  url.searchParams.set('xp_option',option.id)
  url.searchParams.set('xp_design','Exploration')
  history.replaceState({...history.state,xpSpot:null},'',url)
  setViewing(option.id)
 }
 return {active,browse,failed,fail:src=>setFailed(prev=>new Set(prev).add(src))}
}

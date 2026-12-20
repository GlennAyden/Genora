import React,{useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {designAsset} from './development-design-assets.mjs'
import {designImage,Picture,pairName} from './development-design-panels.jsx'
import {safeMedia,labels} from './workspace-route.mjs'
import {useDevelopment} from './development-ui.jsx'
import {selectDesignDecision} from './development-data.mjs'

export function sourceImage(page,option){
 if(!option)return designImage({example:page.example,selection:page},page.example)
 if(!option.matches||option.screenId!==page.context.screenId)return null
 return page.example?designAsset(option.sourceId):safeMedia(option.preview)
}

export function Comparison({page,option}){
 const {comparison,proposal,reference}=page
 const edit=page.mode==='small-edit'
 const beforeId=option?.beforeId??comparison.before?.id
 const archives=page.references.filter(r=>r.kind==='archive'&&(r.asset?.id??r.sourceId)===beforeId)
 const before=page.example&&option?.beforeId?designAsset(option.beforeId):
  page.example&&beforeId===reference?.sourceId?sourceImage(page):
   beforeId&&archives.length===1?safeMedia(archives[0].preview):null
 return <div className="gddc-compare">
 <div className="gddc-card"><h3>Before</h3>
 <Picture src={before} description={'Before · '+pairName(page.variant,' ')}/>
 <p>{labels([pairName(page.variant,' '),beforeId])}</p>
 {page.example&&option?.beforeId&&<small>Provisional desktop capture</small>}</div>
 <div className="gddc-card"><h3>Planned</h3>
 {edit?<>{page.example&&proposal.heading&&<div className="gddc-sample">
 <small>RUANG BELAJAR</small><strong>{proposal.heading}</strong><span>{proposal.cta}</span></div>}
 <p>{labels([proposal.id,proposal.title])}</p></>:
 <><Picture src={sourceImage(page,option)} description={'Option '+option.id}/>
 <p>{labels([option.id,option.label,option.sourceId])}</p></>}
 </div></div>
}

const titles={exploration:'Exploration',compare:'Compare',prototype:'Prototype'}
const tabStyle=`
 body{background:#101116;color:#f7f7fb;margin:0;font:16px/1.5 system-ui,sans-serif}
 body.light{background:#f6f7fc;color:#191b24}
 main{width:min(1100px,92%);margin:4vh auto}
 small{color:#b8abff;font-weight:600;text-transform:uppercase;letter-spacing:.04em}
 .light small{color:#543ab6}
 h1,h3,p{margin:8px 0}
 .gddc-compare{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px}
 .gddc-card{padding:16px;border:1px solid #727691;border-radius:14px;margin:16px 0}
 img{display:block;object-fit:contain;max-width:100%;max-height:55vh;margin:auto}
 button{cursor:pointer;padding:12px 20px;border-radius:10px;font:inherit;background:#6f52e7;color:white;border:none;margin:8px 10px 8px 0}
 button[aria-current]{outline:2px solid currentColor;outline-offset:-4px}
`

function DemoTab({popup}){
 const {child,container,kind,page,option}=popup
 const [step,setStep]=useState(0)
 const {variant,proposal,screen}=page
 const prototype=kind==='prototype'
 const title=titles[kind]+(option&&!prototype?' '+option.id:'')
 const id=kind==='compare'?option?.compareId:prototype?page.prototypeSourceId:option?.explorationSourceId
 const steps=prototype?proposal?.flow?.split(' → ')||[]:[]
 return createPortal(<main data-tab={kind} data-option={option?.id} data-variant={variant.viewId}>
 <style>{tabStyle}</style>
 <small>Workspace · Design · Simulation only</small>
 <h1>{title} · {screen.name}</h1><p>{labels([pairName(variant,' '),id])}</p>
 {kind==='compare'?<>
 <Comparison page={page} option={option}/>
 <p>{page.comparison.reason}</p></>:<>
 <div className="gddc-card">
 <Picture src={sourceImage(page,prototype?null:option)} description={labels([screen.name,prototype?'Archive A':option.label])}/>
 <p>{prototype?labels([page.reference.label,page.reference.sourceId]):labels([option.label,option.sourceId])}</p>
 </div>
 {prototype?<><p>Image walkthrough only. This does not verify an option or run application code.</p>
 <div>{steps.map((s,i)=><button key={i} aria-current={i===step?'step':undefined} onClick={()=>setStep(i)}>{i+1} · {s}</button>)}</div>
 <p aria-live="polite">{steps[step]}</p></>:<p>{option.note}</p>}</>}
 <button onClick={()=>child.close()}>Close preview</button>
 </main>,container)
}

// The demonstration can open only its own embedded illustrations. A project
// link is resolved by the Studio router and never enters a demonstration tab.
export function useSourceTab(page,option){
 const {demo,openStageWorkspace,light}=useDevelopment()
 const [popup,setPopup]=useState(null)
 const [blocked,setBlocked]=useState(false)
 useEffect(()=>{
  if(!popup)return
  const {child,trigger,container}=popup
  function closed(){
   setPopup(null)
   if(trigger.isConnected)trigger.focus({preventScroll:true})
  }
  const tabWindow=container.ownerDocument.defaultView
  tabWindow?.addEventListener('pagehide',closed,{once:true})
  return ()=>{
   if(container.ownerDocument.defaultView){
    tabWindow.removeEventListener('pagehide',closed)
    if(!child.closed)child.close()
   }
  }
 },[popup])
 function launch(kind,trigger){
  if(!demo)return openStageWorkspace(page.actions[kind])
  if(!page.example)return
  const child=window.open('','_blank')
  setBlocked(!child)
  if(!child)return
  child.opener=null
  child.document.title=titles[kind]+' · Design simulation'
  child.document.documentElement.lang='en'
  child.document.body.className=light?'light':''
  const target=kind==='compare'&&!option?page.options.find(o=>o.id===page.reference?.optionId):option
  const preview=target&&!option?selectDesignDecision(page,{action:'view',optionId:target.id}):page
  setPopup({child,container:child.document.body,kind,page:preview,option:target,trigger})
 }
 return {launch,blocked,tab:popup&&<DemoTab key={popup.kind} popup={popup}/>}
}

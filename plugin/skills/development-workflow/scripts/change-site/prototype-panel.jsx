import React,{useEffect,useRef,useState} from 'react'
import {prototypeMessage} from './canvas-model.mjs'
import {Time} from './studio-time.jsx'
import {requestSelection} from './design-picker.jsx'
import {localPreview} from './prototype-player.mjs'
import './prototype-panel.css'

export const hasPrototypeFlow=a=>!!a.prototypeState
const labels={missing:'Unavailable',review:'Awaiting approval',approved:'Approved',stale:'Needs review'}
export const prototypeLabel=a=>labels[a.prototypeState]||labels.missing

function Approval({screen,token}){
 const [reason,setReason]=useState(''),[plan,setPlan]=useState(null)
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[saved,setSaved]=useState(false)
 const lock=useRef(false),heading=useRef(null),trigger=useRef(null)
 useEffect(()=>{if(plan)heading.current?.focus()},[plan])
 const p=screen.codePrototype
 async function submit(confirm=false){
  if(lock.current||saved||!reason.trim()||!!plan!==confirm)return
  lock.current=true
  setBusy(true)
  setError('')
  try{
   const data=await requestSelection(token,{kind:'prototype',screenId:screen.id,reason:reason.trim(),...(confirm?{confirm:plan.ticket}:{})})
   if(confirm){
    if(!data.saved)throw Error('Save not confirmed. Check the source before continuing.')
    setSaved(true)
    setPlan(null)
   }else{
    if(!data.ticket||data.screenId!==screen.id||data.revision!==p.revision||!Number.isInteger(data.views)||data.views<1)
     throw Error('The review scope changed. Reload Studio to check the latest version.')
    setPlan(data)
   }
  }catch(e){
   setPlan(null)
   setError(e.message)
  }finally{
   lock.current=false
   setBusy(false)
  }
 }
 if(saved)return <p role="status">Approval saved. Studio will refresh the preview.</p>
 return <div className="pp-review">
  {plan?<section className="pp-plan" data-prototype-plan="" aria-label="Confirm prototype">
   <h3 ref={heading} tabIndex={-1}>Review prototype approval</h3>
   <p><b>{screen.name}</b> · {plan.screenId} · {plan.views} {plan.views===1?'variant':'variants'}</p>
   <p>Revision <code>{plan.revision}</code> · {reason.trim()}</p>
   <p>Approval sets the interaction reference. Production implementation requires separate authorization.</p>
   <div className="pp-actions">
    <button type="button" data-prototype-cancel="" disabled={busy}
     onClick={()=>{setPlan(null);requestAnimationFrame(()=>trigger.current?.focus())}}>Cancel</button>
    <button type="button" className="primary" data-prototype-confirm="" disabled={busy}
     onClick={()=>submit(true)}>{busy?'Saving…':'Approve prototype'}</button>
   </div>
  </section>:<>
   <label>Prototype review notes
    <textarea data-prototype-reason="" rows={2} maxLength={500} required disabled={busy} value={reason}
     onChange={e=>{setReason(e.target.value);setError('')}} placeholder="What works well on this screen?"/>
   </label>
   <div className="pp-actions">
    <button type="button" data-prototype-preview="" ref={trigger} disabled={busy||!reason.trim()}
     onClick={()=>submit()}>{busy?'Checking…':'Review approval'}</button>
   </div>
  </>}
  {error&&<p role="alert">{error}</p>}
 </div>
}

function Runtime({href}){
 const [status,report]=useState('Unchecked'),active=useRef()
 useEffect(()=>()=>active.current?.abort(),[])
 async function check(){
  if(active.current)return
  const controller=new AbortController()
  active.current=controller
  const timer=setTimeout(()=>controller.abort(),4000)
  report('Checking…')
  try{
   const response=await fetch(href,{method:'HEAD',mode:'no-cors',credentials:'omit',
    referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal})
   if(controller.signal.aborted||(!response.ok&&response.type!=='opaque'))throw Error()
   report('Available')
  }catch{
   report('Unavailable')
  }finally{
   clearTimeout(timer)
   active.current=null
  }
 }
 return <div className="pp-runtime">
  <div className="pp-controls">
   <strong role="status" data-runtime={status}>Local server · {status}</strong>
   <button disabled={status==='Checking…'} onClick={check}>{status==='Unavailable'?'Retry':'Check availability'}</button>
   <a className="primary" data-prototype-open="" onClick={check} href={href} target="_blank" rel="noopener noreferrer">{status==='Unavailable'?'Open directly ↗':'Open local prototype ↗'}</a>
  </div>
  <small>{status==='Unavailable'?'Could not reach the local preview. Start the server or check browser permissions.':
   'Checks server reachability only. Review interactions in the separate tab using sample data.'}</small>
 </div>
}

export function PrototypePanel({screen,children,presenting}){
 const token=document.querySelector('meta[name="genora-selection"]')?.content
 const p=screen.codePrototype,state=screen.prototypeState||'missing'
 const href=localPreview(screen)
 return <div className="prototype-panel" data-prototype-state={state}>
  <div className="pp-title">
   <b>{p?'Revision '+p.revision:'Code prototype'}{Array.isArray(p?.views)&&' · '+p.views.length+(p.views.length===1?' variant':' variants')}</b>
   <strong>{prototypeLabel(screen)}</strong>
  </div>
  {screen.prototypeReason&&<p>{prototypeMessage(screen.prototypeReason)}</p>}
  {p?<div className="pp-body">
   {p.runtime==='native'?<p>Test on the target device or runtime. Studio shows only the recorded visuals.</p>:
    href?<Runtime key={href} href={href}/>:<p>Local web preview unavailable.</p>}
   {p.instructions&&<p className="pp-instructions">{p.instructions}</p>}
   {children}
   <div hidden={presenting}>
    <details className="pp-image"><summary>Source & scope</summary>
     <p>{[p.id,screen.platformId,p.runtime,href].filter(Boolean).join(' · ')}</p>
     <code>{p.source}</code>
     {Array.isArray(p.views)&&<p>{p.views.map(t=>t.viewId).join(' · ')}</p>}
    </details>
    {p.approval&&<p><b>Approval recorded</b> · <Time at={p.approval.at}/><br/>{p.approval.reason}</p>}
    {state==='review'&&(token?<Approval screen={screen} token={token}/>:
     <p>Read-only. Approve the prototype in local Studio.</p>)}
   </div>
  </div>:!screen.prototypeReason&&<p>Create one code prototype from the selected design.</p>}
 </div>
}

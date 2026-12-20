import React,{useRef,useState,useLayoutEffect} from 'react'
import {Button} from './workspace-ui.jsx'
import {useDevelopment} from './development-ui.jsx'
import {selectCompletionHandoff} from './development-data.mjs'
import {join,refs,Route} from './development-requirements-evidence.jsx'

// Preserve only the selector's opaque selection in the shell. Recipient text
// stays in the current projection and the clipboard requires an explicit click.
export function step(api,action,selection={}){
 const {pageData:page,setCompletionHandoff}=api
 const next=selectCompletionHandoff(page,{action,baseRevision:page.revision,...selection})
 if(!next.actionReason)setCompletionHandoff(next)
 return next
}

function Choice({label,options,value,change}){
 return <label>{label}<select aria-label={label} value={value} onChange={e=>change(e.target.value)}>
 {options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></label>
}

function Instruction({page}){
 const {handoff:h,result,work}=page
 return <div className="gdh11-card gw-stack">
 <h3>{join([h.id,work.id,page.revision])}</h3>
 <p>{result.goal}</p>
 <p>{join([work.stage,h.lastTask,h.attempt&&'Attempt '+h.attempt])}</p>
 {!!result.openCriteria.length&&<p>Open checks · {result.openCriteria.join(', ')}</p>}
 {h.permissions.map((v,i)=><p key={'allow'+i}>{v}</p>)}
 {h.prohibited.map((v,i)=><p key={'deny'+i}>{v}</p>)}
 {!!h.decisions.length&&<p>Decisions · {refs(h.decisions)}</p>}
 {!!h.sources.length&&<p>References · {refs(h.sources)}</p>}
 {!!h.proofs.length&&<p>Current evidence · {refs(h.proofs.map(p=>p.ref))}</p>}
 {h.next&&<p>Next step · Review {h.next.page.replaceAll('-',' ')}</p>}
 </div>
}

export function HandoffDraft({open,initialReason}){
 const api=useDevelopment()
 const {pageData:page,close,demo,light,toggleTheme}=api
 const {preview,handoff:h,stage}=page
 const [notice,setNotice]=useState(initialReason)
 const [stale,setStale]=useState(false)
 const [session,setSession]=useState('')
 const [busy,setBusy]=useState(false)
 const current=useRef(null),headline=useRef(null)
 const outdated=stage==='stale'||stale
 const viewing=stage==='preview'
 const canRead=!outdated&&preview?.allowed&&!!preview.text
 const title=outdated?'Draft out of date':session==='recipient'?'Recipient instructions':
  session==='continue'?'Next session':viewing?'Preview instructions':'Choose purpose and recipient'
 useLayoutEffect(()=>{
  const el=headline.current
  el.closest('dialog').scrollTop=0
  el.focus({preventScroll:true})
 },[title])
 useLayoutEffect(()=>{
  current.current=page.selection
  setBusy(false)
  return ()=>{current.current=null}
 },[page.selection])
 function change(action,choices){
  setNotice('')
  const next=step(api,action,choices)
  if(next.actionReason){setNotice(next.actionReason);return}
  if(action==='cancel'){close();return}
  if(action==='reload')setStale(false)
  setSession('')
 }
 async function copy(){
  if(busy||!canRead||!viewing)return
  const next=selectCompletionHandoff(page,{action:'copy',baseRevision:preview.revision,
   purpose:h.purpose,recipientKind:h.recipientKind})
  if(next.actionReason||!next.copyRequested||!next.preview.allowed||next.preview.text!==preview.text){
   setNotice(next.actionReason||'Review this draft again before copying.')
   setStale(true)
   return
  }
  if(demo||next.preview.simulateOnly){
   if(demo&&next.preview.simulateOnly)setSession('recipient')
   return
  }
  if(!next.preview.canCopy)return
  setBusy(true)
  setNotice('')
  const selected=page.selection
  try{
   await navigator.clipboard.writeText(next.preview.text)
   if(current.current===selected)setNotice('Copied to the clipboard. Nothing was sent.')
  }catch{
   if(current.current===selected)setNotice('Copy failed. The preview is still available. Nothing was sent.')
  }finally{if(current.current===selected)setBusy(false)}
 }
 return <>
 <h3 tabIndex={-1} ref={headline}>{title}</h3>
 {outdated?<><p role="status">{notice||page.actionReason||'The source or permissions changed. Reload the draft.'}</p>
 <Button kind="primary" onClick={()=>change('reload')}>Reload draft</Button></>:<>
 {!viewing&&<>
 <Choice label="Purpose" options={page.purposes} value={h.purpose} change={purpose=>change('select',{purpose})}/>
 <Choice label="Recipient" options={page.recipients} value={h.recipientKind} change={recipientKind=>change('select',{recipientKind})}/>
 </>}
 {canRead&&(viewing?<p className="gdh11-card gdh11-text" data-preview={preview.revision}>{preview.text}</p>:<Instruction page={page}/>)}
 {!canRead&&<p>{join([page.work.id,page.work.stage,page.revision])}</p>}
 {preview?.reason&&<p role="status">{preview.reason}</p>}
 {notice&&<p role="status">{notice}</p>}
 {demo&&canRead&&session&&<div className="gdh11-card gw-stack">
 <h3>{session==='recipient'?'Review the handoff before continuing':'Session check'}</h3>
 <p>{join([page.work.id,h.lastTask,h.attempt&&'Attempt '+h.attempt])}</p>
 {page.result.openCriteria.includes('AC-2')&&<p>AC-2 · Check the phone and build before requesting a fresh Mobile capture.</p>}
 {page.result.openCriteria.includes('AC-101')&&<p>AC-101 · Map a test for a new device on Web.</p>}
 <p>Review only. The recipient must confirm the current source and permissions.</p>
 {session==='continue'&&<Route intent={h.next}>Review next step</Route>}
 </div>}
 <div className="gw-bar">
 {!viewing&&<Button kind="primary" onClick={()=>change('preview')}>Preview</Button>}
 {canRead&&viewing&&!session&&(demo&&preview.simulateOnly||!demo&&preview.canCopy)&&
  <Button kind="primary" disabled={busy} onClick={copy}>{demo?'Simulate copy':'Copy'}</Button>}
 {canRead&&session==='recipient'&&<Button kind="primary" onClick={()=>setSession('continue')}>Check session</Button>}
 {viewing&&<Button onClick={()=>session?setSession(session==='continue'?'recipient':''):change('select')}>Back</Button>}
 {demo&&<Button onClick={toggleTheme}>{light?'Dark':'Light'}</Button>}
 <Button onClick={()=>open('closure')}>Review closure</Button>
 </div>
 </>}
 <Button onClick={()=>change('cancel')}>Cancel</Button>
 </>
}

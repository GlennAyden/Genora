import React,{useLayoutEffect,useRef,useState} from 'react'
import {standardValue} from './standard-value.mjs'
import {statusLabel} from './ui-status.mjs'
import {pendingReview,reviewState} from './review-state.mjs'

export function Panel({title,close,children}){
 const ref=useRef(null)
 useLayoutEffect(()=>{
  const el=ref.current
  el.showModal()
  return ()=>el.close()
 },[])
 return <dialog className="rv-panel" ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close()}}>
  <div className="rv-heading"><h2>{title}</h2><button onClick={close}>Close</button></div>
  {children}
 </dialog>
}
function Paragraphs({text}){
 return text.split(/\n\n+/).map((p,i)=><p key={i}>{p.split('`').map((part,j)=>j%2?<code key={j}>{part}</code>:part)}</p>)
}
function PlatformGuide({url}){
 const [text,setText]=useState(''),[state,setState]=useState('idle')
 async function load(){
  if(state==='loading'||text)return
  setState('loading')
  try{
   const response=await fetch(url)
   if(!response.ok)throw Error()
   const body=await response.json()
   if(typeof body!=='string'||!body.trim())throw Error()
   setText(body.replace(/^# /,''))
   setState('loaded')
  }catch{setState('error')}
 }
 return <details onToggle={e=>{if(e.currentTarget.open)load()}}>
  <summary>Platform guidance</summary>
  {state==='loading'&&<p role="status">Loading guidance…</p>}
  {state==='error'&&<p role="alert">Guidance unavailable. <button onClick={load}>Retry</button></p>}
  {text&&<div lang="id"><Paragraphs text={text}/></div>}
 </details>
}
export function Guidelines({library,topic,filter}){
 return <Panel title="Project guidelines" close={()=>filter({topic:''})}>
  <label>Topic <select value={topic.id} onChange={e=>filter({topic:e.target.value})} aria-label="Standard topic">
   {library.map(x=><option key={x.id} value={x.id}>{x.id} · {x.title}</option>)}
  </select></label>
  <div className="standard-body" key={topic.id}>
   <Paragraphs text={topic.body}/>
   {topic.platformGuide&&<PlatformGuide url={topic.platformGuide}/>}
   {topic.sections?.map(s=><details key={s.label}><summary>{s.label}</summary><p>{s.text.split('`').map((part,j)=>j%2?<code key={j}>{part}</code>:part)}</p></details>)}
   {Object.entries(topic.values).map(([name,fields])=><dl key={name}>{Object.entries(fields).map(([key,value])=><div key={key}>
    <dt>{name==='statusAliases'?'Legacy aliases':key}</dt><dd>{standardValue(value,name)}</dd>
   </div>)}</dl>)}
  </div>

 </Panel>
}
function Version({item}){
 return item?<div><b>{statusLabel(item.state)}</b><small> · {item.revision}</small><p>{item.note||'No note'}</p></div>:<p>No saved entry</p>
}
function draftLabel(item){
 return [item.source,item.location?'Folder identity':'Project ID','Revision '+item.revision,item.at||'Date unavailable'].join(' · ')
}
export function DraftSources({draft,session}){
 const {notice,recovery,conflicts,writing}=draft
 return <>
  {notice&&<p role="alert">{notice}</p>}
  {draft.damaged&&<div className="rv-scope">
   <p role="alert">The active browser draft is unreadable. Export the visible notes before leaving. Import a valid review or compare the visible notes to recover.</p>
   <button disabled={writing||!!Object.keys(conflicts).length} onClick={session.restoreCurrent}>Compare visible notes</button>
  </div>}
  {!!recovery.length&&<details className="rv-scope">
   <summary>Saved drafts · {recovery.length}</summary>
   <p>Compare before replacing. A folder identity may refer to an earlier project in the same location.</p>
   {recovery.map((item,i)=><div className="rv-actions" key={i}>
    <span>{draftLabel(item)} · {Object.keys(item.checks).length} entries{item.active?' · Loaded at opening':''}</span>
    <button disabled={writing||!!Object.keys(conflicts).length} onClick={()=>session.recover(item)}>Compare draft {i+1}</button>
   </div>)}
  </details>}
 </>
}
export function DraftTools({session,draft,revision,open,close}){
 const {preview,checks,conflicts,writing}=draft
 const entries=Object.entries(conflicts)
 if(preview){
  const {incoming,delta}=preview
  const stale=Object.values(incoming).filter(x=>reviewState(x,revision)===pendingReview).length
  return <Panel title="Compare draft" close={session.cancel}>
   {preview.source&&<><p>{draftLabel(preview.source)}</p>
    {Object.entries(incoming).map(([key,entry])=><p key={key}><strong>{key}</strong> · {statusLabel(reviewState(entry,revision))} · {entry.note}</p>)}</>}
   <p>Replacing this draft changes the local copy for this project and revision. The project files stay unchanged.</p>
   {preview.original!==null&&<p role="alert">The active browser draft is unreadable. Counts compare only the visible notes. Replace draft will first save the damaged copy separately in this browser.</p>}
   <h3>{Object.keys(incoming).length} incoming · {stale} to recheck</h3>
   <p>{delta.added} added · {delta.changed} changed · {delta.removed} removed</p>
   {entries.length>0&&<p role="alert">Close this preview and resolve changes in other tabs first.</p>}
   <div className="rv-actions"><button onClick={session.download}>Export current draft</button><button onClick={session.cancel}>Cancel</button>
    <button className="primary" disabled={writing||!!entries.length} onClick={session.confirm}>Replace draft</button></div>
  </Panel>
 }
 if(!entries.length||!open)return null
 return <Panel title="Resolve changes" close={close}>
  <p>Another tab changed the same check. Choose a version to save. Export first to keep your current draft.</p>
  <button onClick={session.download}>Export my draft</button>
  {entries.map(([id,other])=><div className="rv-diff" key={id}>
   <h3>{id} · This tab</h3><Version item={checks[id]}/>
   <h3>Saved in another tab</h3><Version item={other}/>
   <div className="rv-actions"><button disabled={writing} onClick={()=>session.resolve(id,true)}>Keep mine</button>
   <button disabled={writing} onClick={()=>session.resolve(id,false)}>Use saved version</button></div>
  </div>)}
 </Panel>
}

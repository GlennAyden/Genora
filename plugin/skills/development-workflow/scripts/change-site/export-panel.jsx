function rowsForLink(documents,link,selected){
 return documents.filter(d=>selected.has(d.id)&&d.links.some(l=>l.id===link.id)).map(d=>d.path).join(', ')
}
import React,{useId,useMemo,useState} from 'react'
import {previewMode,localPackages,preflight,toggle} from './export-model.mjs'
import './export-panel.css'

function PlanActions({plan}){
 const [message,set]=useState('')
 const text=JSON.stringify(plan,null,2)
 async function copy(){
  try{await navigator.clipboard.writeText(text);set('Plan copied.')}
  catch{set('Copy unavailable. Download the plan instead.')}
 }
 function download(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}))
  a.download='export-plan.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  set('Plan download requested.')
 }
 return <>
  <div className="ep-actions">
   <button type="button" onClick={download}>Download plan</button>
   <button type="button" onClick={copy}>Copy plan</button>
   <span role="status">{message}</span>
  </div>
  <p>Build locally from the generator folder. Replace the paths and choose a new output folder.</p>
  <p>Repeat the original --change and --reference options when using additional sources. Keep the plan outside the shared site.</p>
  <code>node open.mjs export &lt;source&gt; --plan export-plan.json --out &lt;folder&gt;</code>
 </>
}

function Planner({documents}){
 const group=useId()
 const [profile,setProfile]=useState('public')
 const [selected,select]=useState(()=>new Set())
 const [assets,approve]=useState(()=>new Set())
 const [links,allow]=useState(()=>new Set())
 const packages=useMemo(()=>localPackages(documents),[documents])
 const {count,blocked,findings,plan,images,references}=preflight(documents,selected,assets,links)
 function change(keys,checked){
  const next=toggle(selected,keys,checked)
  select(next)
  if(!checked){
   const scope=preflight(documents,next,assets,links)
   approve(new Set(scope.images.filter(x=>assets.has(x.id)).map(x=>x.id)))
   allow(new Set(scope.references.filter(x=>links.has(x.id)).map(x=>x.id)))
  }
 }
 return <div className="ep-form">
  <div role="radiogroup" aria-label="Export profile" className="ep-actions">
   {['public','internal'].map(p=><label key={p}><input type="radio" name={group} checked={profile===p} onChange={()=>setProfile(p)}/>{p==='public'?'Public':'Internal'}</label>)}
  </div>
  {profile==='internal'?<>
   <p>Full internal build. Includes project metadata, available review notes and referenced evidence. Task history stays local by default. Keep this build private.</p>
   <PlanActions plan={{version:1,profile:'internal'}}/>
  </>:<>
   <p>Choose documents for public review. Packages select local documents only. Review each external source separately.</p>
   {!!packages.length&&<div className="ep-actions" role="group" aria-label="Local packages">
    {packages.map(([name,ids])=><label key={name}><input type="checkbox" checked={ids.every(id=>selected.has(id))}
     ref={el=>{if(el)el.indeterminate=ids.some(id=>selected.has(id))&&!el.checked}}
     onChange={e=>change(ids,e.target.checked)}/>{name} ({ids.length})</label>)}
   </div>}
   <div className="ep-list" role="group" aria-label="Documents to export">
    {documents.map(d=><label key={d.id}>
     <input type="checkbox" checked={selected.has(d.id)} onChange={e=>change([d.id],e.target.checked)}/>
     <span>{d.external?'I reviewed this external source · ':''}{d.title||d.id}
      <small>{d.path}</small>
      {d.issues?.map((issue,i)=><small key={i}>{issue.blocking?'Blocked':'Review'} · {issue.category}{issue.line?' · Line '+issue.line:''}</small>)}
     </span>
    </label>)}
   </div>
   {!!images.length&&<fieldset><legend>Image review</legend>
    <p>Unchecked assets are omitted. Review visible details before approving any PNG.</p>
    {images.map(a=>a.kind==='png'?<label key={a.id}><input type="checkbox" checked={assets.has(a.id)} onChange={e=>approve(toggle(assets,[a.id],e.target.checked))}/>
     <span>I reviewed and approve this PNG · {a.path} · {a.width} × {a.height} px · Metadata removed on export</span></label>:<p key={a.id}>Omitted · {a.path} ({a.kind})</p>)}
    <details><summary>Use a sanitized copy</summary>
     <p>Create a masked PNG with pixel coordinates from the top left. Review the copy before approval.</p><code>node open.mjs redact &lt;source&gt; input.png masked.png x,y,width,height</code><p>In the CLI plan, supply an asset entry with the original id and hash, plus replacement (relative PNG path) and replacementHash (SHA-256 of the reviewed copy).</p>
     {images.map(a=><code key={a.id}>{a.path} · {a.id} · {a.hash}</code>)}
    </details>
   </fieldset>}
   {!!references.length&&<fieldset><legend>External links</legend>
    <p>Review each destination in its source document. Unchecked links are omitted. Approved links lose parameters and fragments. Review visible link text separately.</p>
    {references.map(l=><label key={l.id}><input type="checkbox" checked={links.has(l.id)} onChange={e=>allow(toggle(links,[l.id],e.target.checked))}/>
     <span>I reviewed this link · {l.host} · Line {l.line}{l.query?' · Contains parameters':''}<small>{l.id.slice(0,16)} · {rowsForLink(documents,l,selected)}</small></span></label>)}
   </fieldset>}
   <p role="status">{count} of {documents.length} documents selected · {findings} findings · {blocked} blocking
    {blocked?' · Resolve blocking findings or exclude those documents.':!count?' · Select a document to continue.':
     ' · '+plan.assets.length+' of '+images.length+' assets and '+plan.links.length+' of '+references.length+' links included.'}</p>
   {plan&&<PlanActions key={JSON.stringify(plan)} plan={plan}/>}
  </>}
 </div>
}

export function ExportPanel({sharing}){
 const requested=new URLSearchParams(location.search).get('sharing')==='1'
 const [opened,set]=useState(requested)
 if(!Array.isArray(sharing?.documents)||!sharing.documents.length)return null
 return <details className="ep-panel" open={requested||undefined} onToggle={e=>{if(e.currentTarget.open)set(true)}}>
  <summary>Export plan</summary>
  <p>{previewMode(sharing)} · Prepare a local build plan. No files are published or changed here.</p>
  {opened&&<Planner documents={sharing.documents}/>}
 </details>
}

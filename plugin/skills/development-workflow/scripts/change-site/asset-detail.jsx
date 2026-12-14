import {ResourceInspector} from './resource-filters.jsx'
import React,{useEffect,useState} from 'react'
import {InspectImage} from './design-viewer.jsx'
import {Copy} from './catalog-detail.jsx'
import {related,screenLink} from './experience-resources.mjs'
import {sizeText,statuses} from './asset-model.mjs'

function FontPreview({url,fail}){
 const [family,show]=useState('')
 useEffect(()=>{
  let live=true
  const face=new FontFace('Asset'+url.split('/')[1].split('.')[0],'url("'+url+'")')
  face.load().then(()=>{
   if(live){document.fonts.add(face);show(face.family)}
  }).catch(()=>{if(live)fail()})
  return ()=>{live=false;document.fonts.delete(face)}
 },[url])
 return <p className="ap-font" style={{fontFamily:family}}>{family?'Aa Bb Cc 0123':'Loading font…'}</p>
}
function Media({a}){
 const [error,broken]=useState(false)
 const fail=()=>broken(true)
 if(error||!a.preview&&!a.media)return <p className="si-note">{a.missing?'Source file missing.':error?'Preview cannot be decoded.':a.previewNote||'No preview bundled. The source is indexed.'}</p>
 if(a.preview){
  if(a.preview.startsWith('data:'))return <img className="ap-icon" src={a.preview} alt={a.filename} onError={fail}/>
  return <div onErrorCapture={fail}>
   <InspectImage className="ap-preview" src={a.preview} title={a.identity}/>
   <a href={a.preview} target="_blank" rel="noreferrer">Original image ↗</a>
  </div>
 }
 if(a.kind==='font')return <FontPreview url={a.media} fail={fail}/>
 const Tag=a.kind==='video'?'video':'audio'
 return <Tag controls preload="metadata" src={a.media} onError={fail} aria-label={a.filename}/>
}

export function ContextLinks({a}){
 if(!a.contexts.length)return null
 return <div className="ap-contexts">{a.contexts.map((x,i)=>
  <a key={i} href={x.href} title={x.viewId||x.platformId} aria-label={[x.screenId?'Open Design':'View relationships',x.label,x.screenId,x.viewId,a.id].filter(Boolean).join(' · ')}>
   {x.screenId&&a.usage.includes('Capture')?'Design · ':''}{x.label} ↗</a>)}</div>
}

function Relations({title,ids=[],index,feature=false}){
 if(!ids.length)return null
 return <div className="ap-relations"><h3>{title}</h3>{ids.map(id=>{
  const label=index.name(id)
  return !index.entries.has(id)?<span key={id}>{id} · Not in registry</span>:
   <a key={id} data-asset-owner={feature?undefined:id} data-asset-feature={feature?id:undefined}
    href={feature?'?view=FeaturePassport&feature='+encodeURIComponent(id):related(id)}>
    {label===id?id:label+' · '+id} →</a>
 })}</div>
}

function Usage({a,index}){
 const direct=(a.owners||[]).filter(id=>!a.used.some(s=>s.id===id)&&!a.components.some(r=>r.c.id===id)&&
  !a.featureIds?.includes(id)&&!a.platformIds.includes(id)&&!a.contexts.some(x=>x.viewId===id))
 return <>
  <h3>Screen usage · {a.used.length}</h3>
  {!a.used.length&&<p>No screen mapping confirmed.</p>}
  {a.screenUsage.map(({screen:s,source})=>
   <div className="ap-screen" key={s.id}><a href={screenLink(s.id)}>{s.name} →</a><small>{source}</small></div>)}
  <ContextLinks a={a}/>
  {a.components.length>0&&<><h3>Components</h3>
   {a.components.map(r=><div key={r.key} className="ap-screen">
    {r.stable?<a href={'?view=Catalog&cat_tab=components&'+(r.c.id?'cat_id=':'cat_name=')+encodeURIComponent(r.c.id||r.c.name)}>{r.c.name} →</a>:r.c.name}
    {r.uncertain.length>0&&<small>Ambiguous name · {r.uncertain.length} excluded</small>}
   </div>)}</>}
  <Relations title="Direct users" ids={direct} index={index}/>
  <Relations title="Features" ids={a.featureIds} index={index} feature/>
  <Relations title="Platforms" ids={a.platformIds} index={index}/>
  {a.code.length>0&&<><h3>Related code</h3>{a.code.map(path=><code key={path}>{path}</code>)}</>}
  <a className="ap-related" href={related(a.id)}>View relationships →</a>
 </>
}
function Integrity({a,index}){
 const others=(index.hashes.get(a.hash)||[]).filter(x=>x!==a)
 return <>
  <h3>Integrity</h3>
  {a.issues.length?<ul>{a.issues.map(k=><li key={k}>{statuses[k]}</li>)}</ul>:<p>No issues in indexed data.</p>}
  {!!a.broken.length&&<p>Unresolved IDs · {a.broken.join(', ')}</p>}
  {!!a.stale.length&&<p>Check evidence · {a.stale.join(', ')}</p>}
  {a.shared&&<p>Matching content appears across variants. Check the intended capture in Design.</p>}
  {!!others.length&&<details><summary>Identical files · {others.length}</summary>
   {others.map(x=><div key={x.id} className="ap-screen"><a href={'?view=Assets&as_id='+encodeURIComponent(x.id)}>{x.path}</a>
    <small>{x.contexts.map(c=>c.label).join(', ')||x.usage.join(', ')}</small></div>)}</details>}
  <p className="si-note">Usage reflects recorded links. Check other references before deleting or replacing files.</p>
 </>
}
export function Inspector({a,index,close}){
 return <ResourceInspector title="Asset details" className="ap-detail" close={close}>
  <h2>{a.title}</h2>
  {a.filename!==a.title&&<p className="ap-explain">{a.filename}</p>}
  <Media a={a}/>
  <Usage a={a} index={index}/>
  <h3>File information</h3>
  <p>{a.type} · {sizeText(a.bytes)} · {a.usage.join(' · ')}</p>
  <code>{a.path}</code><Copy label="path" text={a.path}/>
  <code>{a.id}</code><Copy label="ID" text={a.id}/>
  {a.license&&<p>License · {a.license}</p>}
  {a.hash&&<details><summary>Content hash</summary><code>{a.hash}</code><Copy label="hash" text={a.hash}/></details>}
  <Integrity a={a} index={index}/>
 </ResourceInspector>
}

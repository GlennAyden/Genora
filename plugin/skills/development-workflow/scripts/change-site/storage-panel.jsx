import React,{useState} from 'react'
import {storageKey} from './review-state.mjs'
function reviewTotals(model){
 try{
  const prefixes=[model?.id,model?.legacyId].filter(Boolean).flatMap(id=>[storageKey(id,''),'gw-review-backup:'+id+':'])
  let records=0,chars=0
  for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i)
   if(!key||!prefixes.some(prefix=>key.startsWith(prefix)))continue
   records++;chars+=(localStorage.getItem(key)||'').length
  }
  return records+' records · '+chars.toLocaleString()+' characters'
 }catch{return 'Browser storage unavailable'}
}
function Area({title,row}){
 return <div><strong>{title}</strong><p>{row.count} files · {row.bytes.toLocaleString()} bytes{row.oldest?' · Oldest change '+new Date(row.oldest).toLocaleDateString():''}</p>
 <code>{row.location}</code>{!!row.unavailable&&<p>Incomplete inventory · Some entries could not be read.</p>}</div>
}
export function StoragePanel({m}){
 const info=m.sharing?.storage
 const [browser,setBrowser]=useState('')
 if(!info)return null
 return <details className="op-storage" onToggle={e=>{if(e.currentTarget.open)setBrowser(reviewTotals(m.review))}}>
  <summary>Local storage</summary>
  <p>Project snapshot at preview build time. Reopen Studio after storage changes.</p>
  <Area title="Task cache" row={info.cache}/>
  <p>Up to {info.historyLimit} measurements per task. Preview index cleanup for one task before confirming.</p>
  <code>node open.mjs storage &lt;source&gt; --task &lt;ID&gt; --older-than-days 30</code>
  <Area title="Project checkpoints" row={info.recovery}/>
  <p>Checkpoints and recovery copies are retained. File-specific backups are outside this count.</p>
  <strong>Review storage · this browser origin</strong>
  <p>{browser}</p>
  <p>Includes browser backups. Export your draft before clearing browser data or changing preview ports.</p>
 </details>
}

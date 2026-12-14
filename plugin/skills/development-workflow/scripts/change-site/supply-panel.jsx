import React,{useState} from 'react'

export function SupplyPanel({inventory}){
 const [expanded,show]=useState(false)
 if(!inventory)return null
 if(inventory.unavailable)return <p>Studio dependency inventory unavailable. Advisory status unverified.</p>
 const {lockSha256,direct,total,integrity,scripts,packages,advisory}=inventory
 const {status,findings,checkedAt,reason,reviewedScripts}=advisory
 return <details className="te-supply" onToggle={e=>show(e.currentTarget.open)}>
  <summary>Studio dependencies · {total} packages · {status==='reported'?'Report attached':'Advisories unverified'}</summary>
  {expanded&&<>
   <p>Studio runtime lockfile only. These declarations do not certify the project or verify installed files.</p>
   <p>{direct} direct · {total-direct} transitive · {integrity} integrity declarations</p>
   <small>Lockfile SHA-256</small><code>{lockSha256}</code>
   <h3>Advisory report</h3>
   <p>{{missing:'No local report supplied.',invalid:'Invalid local report.',stale:'Stale report.',reported:'Local findings supplied.'}[status]}
    {reason&&' '+reason+'.'} {checkedAt&&<time dateTime={checkedAt}>{checkedAt}</time>}</p>
   {findings&&<p>{Object.entries(findings).map(([level,count])=>level+' '+count).join(' · ')}</p>}
   <h3>Declared install scripts</h3>
   {scripts.length?<ul>{scripts.map(id=><li key={id}>{id} · {reviewedScripts?.includes(id)?'Review recorded':'Review unverified'}</li>)}</ul>:<p>No scripts declared.</p>}
   <details><summary>Package versions</summary>
    <ul>{packages.map((p,i)=><li key={i}>{p.id}{p.direct?' · Direct':''}{p.missingIntegrity?' · Integrity missing':''}</li>)}</ul>
   </details>
  </>}
 </details>
}

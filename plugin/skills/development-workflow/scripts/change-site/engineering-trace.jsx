import React from 'react'
import {engineeringTrace} from './engineering-trace.mjs'
import {outcome} from './feature-results.jsx'

function Result({row}){
 const summary=[row.scope||'Unspecified target',outcome([row]),row.revision||'Revision unavailable',
  ...row.proof.length?row.proof:['No linked evidence']].join(' · ')
 return <li>{row.href?<a href={row.href}>{summary} →</a>:summary}</li>
}

export function Trace({m,ids,target}){
 const {links,cases,platform}=engineeringTrace(m,ids,target)
 if(!links.length&&!cases.length)return <small>Related records and test coverage unknown.</small>
 return <details className="eng-trace">
  <summary>Related records and tests{cases.length?' · '+cases.length+(cases.length===1?' case':' cases'):''}</summary>
  <div className="eng-links">{links.map(x=><a href={x.href} key={x.href}>{x.label} →</a>)}</div>
  {cases.length>0?<small>Latest recorded results{platform?' for '+platform:' by target'}. Open a test for its full history.</small>:
   <p>No linked tests found. Coverage is unknown.</p>}
  {cases.map(item=><div key={item.id}>
   <a href={item.href}>{item.id}{item.name!==item.id&&' · '+item.name} →</a>
   {!item.linked&&<small> Tests a shared operation or service. Implementation coverage is unconfirmed.</small>}
   {item.results.length?<ul>{item.results.map((row,i)=><Result key={i} row={row}/>)}</ul>:<p>No result mapped in this scope.</p>}
  </div>)}
 </details>
}

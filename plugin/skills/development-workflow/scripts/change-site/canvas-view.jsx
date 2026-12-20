import React from 'react'
import {hasPrototypeFlow} from './prototype-panel.jsx'
import {DesignPicker} from './design-picker.jsx'
import {DesignReview} from './design-review.jsx'
export {Prototype} from './prototype-player.jsx'

export function Gallery({items}){
 return <div className="grid">{items.map((v,i)=><article key={v.id||i}>
  <h3>{v.name}</h3>
  {v.image&&<a href={v.image} target="_blank" rel="noreferrer"><img loading="lazy" src={v.image} alt={v.name}/></a>}
  {v.note&&<p>{v.note}</p>}
 </article>)}</div>
}

export function Designs({m,a,d,s,v,onVariant}){
 const decision=a.decision&&<p><b>{a.approval?.optionId&&typeof a.decision==='string'&&a.decision.split(' · ')[0]==='Dipilih '+a.approval.optionId?a.decision.replace(/^Dipilih /,'Selected '):a.decision}</b> {a.approval?.reason}</p>
 return <>
  <DesignReview {...{m,a,v,d,s,onVariant,decision}}>
   {!!a.options?.length&&<DesignPicker m={m} a={a} d={d} s={s} v={v}/>}
  </DesignReview>
  {a.approval&&<details className="spec"><summary>Implementation handoff</summary><div className="practice">
   <p>{[a.id,a.route,a.platformId,...a.featureIds||[],...a.componentIds||[]].filter(Boolean).join(' · ')}</p>
   <code>node open.mjs context studio "&lt;project&gt;/.room" handoff --screen {a.id}</code>
   {hasPrototypeFlow(a)&&a.prototypeState!=='approved'?
    <p>Review and approve the code prototype before starting production work.</p>:
    <p>Stay within the approved scope. Then review the implementation and visual evidence.</p>}
  </div></details>}
 </>
}

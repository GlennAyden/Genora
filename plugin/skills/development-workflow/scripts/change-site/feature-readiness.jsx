import React from 'react'
import {diagnostic} from './ui-labels.mjs'
import {checklist} from './feature-action.mjs'

export function Checklist({f,gate}){
 if(!f.readiness)return <p>Readiness has not been assessed.</p>
 const first=gate==='ready'?'Prerequisites':gate==='done'?'Completion':null
 const groups=checklist(f)
 if(first)groups.sort(([a],[b])=>Number(b===first)-Number(a===first))
 return <div className="ft-checks">{groups.map(([group,rows])=>
  <section key={group} aria-current={group===first?'true':undefined}><strong>{group}{group===first?' · Selected check':''}</strong>
   {rows.length?<ul>{rows.map(({label,href})=><li key={label}>
    {href?<a href={href}>{diagnostic(label)} →</a>:diagnostic(label)}
   </li>)}</ul>:<small>{group==='Completion'&&!f.readiness.done?'See remaining checks':'No gaps recorded'}</small>}
  </section>)}</div>
}

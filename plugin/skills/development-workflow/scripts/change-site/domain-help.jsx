import React from 'react'
import {domainGuidance} from './domain-guidance.mjs'
import './domain-help.css'

export function DomainHelp({m,name}){
 if(m.schemaVersion!==1)return null
 const d=domainGuidance(m,name)
 const content=<div className="dh-content">
  <strong>{d.question}</strong>
  <p>Example · {d.example}</p>
  <p>{d.source?<a href={d.source}>{d.file} →</a>:<>Check the project for <code>{d.file}</code>.</>}</p>
  {name==='Product'&&d.missing&&<p>{d.hasNarrative?'Your brief is visible. Map the first feature in a genora-data block to populate Features.':'Start with a paragraph in Product. Map confirmed details in a genora-data block when ready.'}</p>}
  {d.readOnly&&<small>Review only. Make edits in the original project.</small>}
 </div>
 if(['Product','Engineering'].includes(name)||name==='Experience'&&d.ui)return content
 return <details className="dh-help"><summary>{d.missing?'Get started with ':'Review '}{name}</summary>{content}</details>
}

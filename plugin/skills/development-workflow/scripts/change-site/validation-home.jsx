import {RuntimePanel} from './runtime-panel.jsx'
import {PhaseReviews} from './phase-ui.jsx'
import {PrivacySummary} from './privacy-summary.jsx'
import {DomainHeader} from './studio-ui.jsx'
import React,{useState} from 'react'
import {ManualReview} from './product.jsx'
import {Guides} from './guidance.jsx'
import {releaseSummary} from './overview-readiness.mjs'
import {pendingReview} from './review-state.mjs'
import {statusKey} from './review-filters.mjs'
import {coverage} from './product-data.mjs'
import {testingHref,testSections} from './record-links.mjs'
import {caseHref,validationModel} from './validation-model.mjs'
import './validation-home.css'

function List({rows,render,label}){
 const [expanded,set]=useState(false)
 return <>{(expanded?rows:rows.slice(0,5)).map(render)}
  {rows.length>5&&<button aria-expanded={expanded} onClick={()=>set(!expanded)}>{expanded?'Show fewer':'Show all '+rows.length+' '+label}</button>}</>
}
export function ValidationHome({m,docs,checks,review,prompt}){
 const {actions,metrics,results,runs,total,executed,rerun}=validationModel(m)
 const gate=releaseSummary(m,checks).gates.find(g=>g.label==='Validation')
 const state=gate?.status||'Not assessed'
 const [notice,set]=useState('')
 const instructions=prompt+(actions.length?' Prioritize '+actions.slice(0,4).map(x=>x.detail+' ('+x.badge+')').join(', ')+'. Preserve separate results per target and revision.':'')
 const copy=async()=>{try{await navigator.clipboard.writeText(instructions);set('Copied')}catch{set('Select and copy the instructions above.')}}
 return <section className="product-brief val-home">
  <DomainHeader number={5} title="Validation" description="Test results, outstanding risks and supporting evidence" actions={<a className="val-open primary" href="?view=Testing">Open Testing →</a>}/>
  <RuntimePanel health={m.runtimeHealth} area="validation"/>
  <PrivacySummary sharing={m.sharing} area="validation"/>
  <div className="pb-card pb-pad val-summary">
   <div className="val-head"><h2>Validation status</h2><strong className="val-pill" data-state={state}>Gate · {state}</strong></div>
   <div className="val-metrics">
    <a href={testingHref(m.content?.testing?'matrix':'evidence')}><b>{coverage(m)}</b><span>Verified criteria</span></a>
    {metrics.map(({label,ids})=>{
     const text=<><b>{total?ids.length:'—'}</b><span>{label}</span></>
     return ids.length?<a key={label} data-state={label} href={caseHref(ids)}>{text}</a>:<div key={label}>{text}</div>
    })}
   </div>
   <p>{total?total+(total===1?' mapped case':' mapped cases')+' · '+runs+(runs===1?' run':' runs')+' across '+executed+' of '+total+' cases':'No test cases mapped yet. Coverage cannot be assessed.'}
    {!!rerun&&<> · <a href={testingHref('impact')}>{rerun} to review or rerun →</a></>}</p>
   {m.lastValidation&&<p className="val-note">{m.lastValidation}</p>}
   <div className="val-links">{['matrix','regression','evidence','inventory',...(m.screens?.length?['visual-check']:[])].filter(id=>m.content?.testing||!['matrix','inventory'].includes(id)).map(id=><a key={id} href={testingHref(id)}>{testSections[id]} →</a>)}</div>
  </div>
  <PhaseReviews m={m}/>
  <div className="val-grid">
   <div className="pb-card pb-pad val-actions"><div className="val-head"><h2>Needs attention</h2>{m.content?.testing&&<a href={testingHref('impact')}>Review impact →</a>}</div>
    {!actions.length&&<p>{total?'No pending items in the available mappings.':'Map cases to acceptance criteria to identify gaps.'}</p>}
    <List rows={actions} label="items" render={(item,i)=><a key={i} href={item.href} className="val-row">
     <span><b>{item.name}</b><small>{item.detail}</small></span><strong className="val-pill" data-state={item.badge}>{item.badge}</strong><span aria-hidden="true">→</span></a>}/>
   </div>
   <ManualReview {...review} domain="Validation" recheck={review.href+'&rv_status='+encodeURIComponent(statusKey(pendingReview))+'#review-list'}/>
   <div className="pb-card pb-pad val-targets"><div className="val-head"><h2>Results by target</h2><a href={testingHref('evidence')}>All evidence →</a></div>
    {!results.length&&<p>No target results recorded. See individual cases for any earlier runs.</p>}
    <List rows={results} label="results" render={(r,i)=><a key={i} href={r.href} className="val-row">
     <span><b>{r.name}</b><small>{r.context}</small></span><span>{r.id}<small>{r.proof}</small></span>
     <strong className="val-pill" data-state={r.status}>{r.status}</strong><span aria-hidden="true">→</span></a>}/>
   </div>
   <article className="val-docs"><h2>Documents</h2>{docs.map(d=><p key={d.url}><a href={d.url}>View source · {d.title} →</a></p>)}{!docs.length&&<p>No separate Validation documents in this version.</p>}</article>
   <div className="val-guides"><Guides m={m} domain="Validation"/></div>
   <article className="val-copy"><h2>Continue in Codex</h2><p>{instructions}</p><button onClick={copy}>Copy instructions</button> <span role="status">{notice}</span></article>
  </div>
 </section>
}

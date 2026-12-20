import React from 'react'
import {integrationLink} from './engineering-route.mjs'
export function CodeLink({m,feature,area}){
 const item=m.content?.codeSummary
 if(!item)return null
 const coverage=m.content.syntaxCoverage
 const focus=feature?m.content?.passports?.[feature]?.scope:null
 const links=focus?[...focus.screens||[],...focus.endpoints||[]]:[]
 const regression=m.content?.reviewedImpact?.regression||m.content?.testing?.impact?.regression
 const cases=regression?.cases?.filter(r=>!feature||m.content?.testing?.caseInfo?.[r.caseId]?.featureIds?.includes(feature))||[]
 const id=links.find(x=>item.anchors.includes(x))
 return <details data-code-entry={area} style={{marginBlock:'0.7rem',overflowWrap:'anywhere'}}>
  <summary style={{cursor:'pointer',fontWeight:600}}>{area==='Health'?'Source coverage':area==='Explore'?'Code relationships':'Code impact'} · {area==='Health'?
    (coverage?.inspected??0)+' of '+(coverage?.eligible??0)+' eligible files':feature?
    links.length+' linked screens and operations':item.relations+' static links'}</summary>
  <p>Mapped sources · {item.nodes} objects · {item.limits} scope notes · {item.revision.slice(0,12)}. Static evidence only.</p>
  {area==='Health'&&<p>{coverage?.unsupported||0} unsupported · {coverage?.skipped||0} skipped. {item.note}</p>}
  {feature&&<p>{m.content?.testing?.matrix?.filter(x=>x.featureId===feature&&x.required).length||0} required test categories in the feature matrix.</p>}
  {!!cases.length&&<p>Current retest plan · {cases.length} related cases · {cases.filter(c=>c.regression).length} regressions</p>}
  {area==='Passport'&&<p><a href={'?view=Testing&feature='+encodeURIComponent(feature)+'#impact'}>Review affected tests →</a></p>}
  <a href={integrationLink({tab:'flow',id,q:feature||id||'*'})}>Trace sources and consumers →</a>
 </details>
}

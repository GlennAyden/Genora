import React from 'react'
import {Time} from './studio-time.jsx'
import {statusLabel} from './ui-status.mjs'
import {changeActivity} from './feature-index.mjs'
import {readinessLabel} from './feature-action.mjs'
import {featureURL,featureAnchor} from './feature-model.mjs'
import {recordURL} from './record-links.mjs'

function Neighbours({items,label,feature,state,point}){
 const href=id=>featureURL(state,id,point,feature.id)+featureAnchor(point)
 return <td role="cell" data-label={label} className="ft-links">
  {!items?<small>Not recorded</small>:<>
   <b>{items.length}</b>
   {items.slice(0,3).map(({id,name,available})=>available?
    <a key={id} data-destination={id} href={href(id)} title={id} aria-label={label+' · '+(name||id)+' · '+id}>{name||id}</a>:
    <small key={id}>{name||id} · No passport</small>)}
   {items.length>3&&<a href={href(feature.id)}>View all {items.length} →</a>}
  </>}
 </td>
}

function Activity({feature:f,href}){
 const [transition]=f.stageHistory
 const {latest}=changeActivity(f.changes)
 return <td role="cell" data-label="Activity" className="ft-activity-cell">
  {transition?<a href={href+featureAnchor('09')}>
   {[transition.fromStage,transition.toStage].filter(Boolean).join(' → ')}
   <small><Time at={transition.at}/></small>
  </a>:<small>No stage changes recorded</small>}
  {latest&&<small><a href={recordURL('changes',latest.id)}>{latest.title||latest.id}</a> · <Time at={latest.at}/></small>}
 </td>
}

export function FeatureContext({feature:f,state,href,point}){
 if(point==='08')return <>
  <Neighbours items={f.needs} label="Depends on" feature={f} {...{state,point}}/>
  <Neighbours items={f.consumers} label="Used by" feature={f} {...{state,point}}/>
 </>
 return <>
  <Activity feature={f} href={href}/>
  <td role="cell" data-label="Review & readiness">
   {statusLabel(f.reviewStatus)||'No review recorded'}
   <small>Readiness · {readinessLabel(f.readiness)}</small>
  </td>
 </>
}

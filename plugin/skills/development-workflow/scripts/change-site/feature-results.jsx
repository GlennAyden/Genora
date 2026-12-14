import {runLink} from './feature-action.mjs'
import {testLink,scopedLink} from './record-links.mjs'
import React from 'react'
import {distinct} from './feature-model.mjs'

const names={passed:'Passed',failed:'Failed',blocked:'Blocked',unverified:'Unverified',untested:'Not run',skipped:'Skipped'}
function results(f,platform){
 const groups=new Map(f.platforms.map(p=>[p.id,{id:p.id,name:p.name,runs:[]}]))
 for(const r of f.runs){
  if(!groups.has(r.platformId))groups.set(r.platformId,{id:r.platformId,name:r.platformId||'Unspecified target',runs:[]})
  groups.get(r.platformId).runs.push(r)
 }
 return [...groups.values()].filter(g=>!platform||g.id===platform)
}
export function outcome(runs){
 const keys=distinct(runs.map(r=>r.result))
 if(!keys.length)return 'No results'
 return keys.map(key=>(names[key]||key)+(runs.length>1?' × '+runs.filter(r=>r.result===key).length:'')).join(' · ')
}
export function TestSummary({feature:f,href,platform}){
 if(!f.runs.length&&!f.showTargets)return 'No results'
 return <a className="ft-results" href={href}>{results(f,platform).map(({name,runs},i)=>
  <span key={i} className={runs.some(r=>['failed','blocked'].includes(r.result))?'ft-risk':runs.length&&runs.every(r=>r.result==='passed')?'ft-good':''}>
   {f.platforms.length>0&&name?name+' · ':''}{outcome(runs)}
  </span>)}</a>
}
export function Attention({f}){
 if(!f.flags.attention)return null
 return <div className="ft-alert">
  <strong>Needs attention</strong>
  {f.failed.map((r,i)=><a key={i} href={runLink(r)}>
   {[f.platforms.find(p=>p.id===r.platformId)?.name,r.device,r.environment,r.caseId,names[r.result],r.runId].filter(Boolean).join(' · ')} →</a>)}
  {f.open.map(x=><a key={x.id} href={testLink('finding',x.id)}>{[x.id,x.name,x.state].filter(Boolean).join(' · ')} →</a>)}
  {f.issues.includes('Blocked tasks')&&<a href={scopedLink("Tasks",f.id)}>Review blocked tasks →</a>}
 </div>
}
export function Comparison({f,implementations,refLink}){
 return results(f).map(({id,name,runs},i)=>{
  const builds=implementations.filter(x=>x.platformId===id&&id)
  const findings=f.findings.filter(x=>id&&x.platformId===id)
  return <div key={i} className="pa-row">
   <strong>{name} · {outcome(runs)}</strong>
   {id&&<p>Implementation · {builds.length?builds.map(x=>refLink(x.id)):'Not mapped'}</p>}
   {runs.map((r,n)=><div key={n} className="ft-run">{refLink(r.caseId)} {r.runId&&refLink(r.runId)}
    <span>{[r.device,r.environment,r.required===false?'Optional':'',names[r.result]||r.result].filter(Boolean).join(' · ')}</span></div>)}
   {findings.map(x=><p key={x.id}>{refLink(x.id)} · {[x.state,x.regressionCaseId].filter(Boolean).join(' · ')}</p>)}
  </div>
 })
}

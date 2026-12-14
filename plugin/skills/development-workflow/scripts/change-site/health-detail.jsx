import React from 'react'
import {Run,Evidence,targetLabel} from './project-panels.jsx'
import {testLink,relationship,recordURL} from './record-links.mjs'
import {selectedTool} from './directory.mjs'
import {levels} from './health-model.mjs'

const hint={
 Integrity:'Check the index and affected references.',
 Testing:'Inspect the required tests and their latest evidence.',
 Documentation:'Review the source and its references in Documents.',
 Architecture:'Review the inspection scope and dependencies.',
 Consistency:'Compare the declaration with the mapped implementation.',
 'Decisions and operations':'Review the linked records before deciding what to change.'
}
export function Status({level}){
 return <span className="hc-badge" data-level={level}>{level==='issue'?'Issue':levels[level]||level}</span>
}
function actions(row,index){
 const {id,source,point,area,run,finding,entry,caseIds}=row
 const links=new Map()
 if(finding)links.set(testLink('finding',id),'Open finding')
 if(run)links.set(testLink('run',id),'Open test run')
 for(const k of caseIds)if(index.cases.has(k))links.set(testLink('case',k),'View tests · '+k)
 if(area==='Testing'&&!links.size)links.set('?view=Testing#'+(index.evidence.has(id)?'evidence':'coverage'),'Tests and evidence')
 if(index.features.has(id))links.set(recordURL('features',id),'Feature Passport')
 if(entry?.type==='screens')links.set(recordURL('screens',id),'View design')
 if(point){
  const group=selectedTool('Teknis',new URLSearchParams({point}))
  links.set(group?.href||'?view=Technical&point='+encodeURIComponent(point),'All checks · '+(group?.name||'Technical'))
 }
 else if(area==='Decisions and operations')links.set('?view=Memory&point=24','Review decisions')
 if(area==='Architecture')links.set('?view=Technical&point=31','Language checks')
 if(area==='Integrity')links.set('?view=Relationships&point=04','Inspect index')
 if(source?.url)links.set(source.url,'Open '+source.path)
 if(entry)links.set(relationship(id),'View relationships')
 return [...links]
}
function Related({row,index}){
 const links=new Map()
 for(const id of row.refs){
  const entry=index.entries.get(id)
  if(!entry||row.caseIds.includes(id)||row.outcomes.some(r=>r.runId===id))continue
  const type=index.features.has(id)?'features':index.findings.has(id)?'findings':entry.type
  const href=index.docs.get(id)?.url||recordURL(type,id)
  const label=[...new Set([index.name(id),id])].join(' · ')
  links.set(href,href===relationship(id)?label+' · View relationships':label)
 }
 for(const g of row.changeList)links.set(recordURL('changes',g.id),[g.title,g.id].filter(Boolean).join(' · '))
 if(!links.size)return null
 return <details open={links.size<=4}><summary>Related records · {links.size}</summary>
  <div className="hc-related">{[...links].map(([href,name])=><a key={href} href={href}>{name} ↗</a>)}</div>
 </details>
}
export function HealthDetail({row,index,m}){
 const {area,title,id,message,finding:f,level,caseIds,outcomes}=row
 const links=actions(row,index)
 const proof=index.evidence.get(id)
 return <section className="hc-detail" id="health-detail" aria-labelledby="health-selected" tabIndex={-1}>
  {row.code==='empty'&&<p><b>Document content · Incomplete</b> · The check status indicates review priority.</p>}
  {row.run&&message&&<details><summary>Technical check details</summary><p>{message}</p></details>}
  {!row.run&&message!==title&&message!==row.description&&!['baseline','empty'].includes(row.code)&&<p>{message}</p>}
  {row.code==='baseline'&&<p>Review this revision and save the first index to enable comparison.</p>}
  {f&&<>
   <p>{[targetLabel(m,f),f.targetId&&index.name(f.targetId),f.targetId,f.owner].filter(Boolean).join(' · ')}</p>
   {f.reason&&<p><b>Reason</b> · {f.reason}</p>}
   {f.fix&&<p><b>Recorded fix</b> · {f.fix}</p>}
  </>}
  {level!=='verified'&&row.code!=='baseline'&&<p className="hc-next">{row.point?'Review the technical check and supporting evidence.':hint[area]}</p>}
  {links.length>0&&<div className="hc-links">{links.map(([href,text],i)=><a key={href} className={!i?'hc-main':''} href={href}>{text} ↗</a>)}</div>}
  {proof&&<Evidence m={m} item={proof}/>}
  {row.evidenceIds?.filter(k=>k!==id&&!row.run).map(k=>index.evidence.has(k)?<Evidence key={k} m={m} item={index.evidence.get(k)}/>:<p key={k}>{k} · Evidence not found</p>)}
  {caseIds.map(k=><div className="hc-case" key={k}>
   <strong>{m.content.testing?.caseInfo?.[k]?.regression?'Regression':'Test case'} · {k}</strong>
   <div>{index.cases.get(k)?.name}</div>
   {outcomes.filter(x=>x.caseId===k).map((x,i)=>{
    const run=index.runs.get(x.runId)
    return <div key={i} className="hc-proof">
     {run?<><Run summaryShown={run===row.run} m={m} run={run} result={x.result} evidence={index.evidence}/>
      {run.platformId&&<small>{[run.runtime||'Runtime not recorded',run.runtimeName].filter(Boolean).join(' · ')}</small>}
     </>:<p>{targetLabel(m,x)} · {x.runId?'Run unavailable':'Not tested'}</p>}
    </div>
   })}
  </div>)}
  <Related row={row} index={index}/>
 </section>
}

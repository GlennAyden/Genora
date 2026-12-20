import {releaseRows,releaseWork} from './delivery-model.mjs'
import {recordURL,runtimeLink} from './record-links.mjs'
import {availability,groupIds,ids,list,page,pending,pick,rows,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'
export {releaseChecks} from './workspace-data-releases-proof.mjs'

function work(r,context){
 const {done,total,unknown,cancelled,unmapped,blocked}=releaseWork(r,context)
 const percent=total&&!unknown&&!unmapped?Math.round(done*100/total):null
 return {done,total,unknown,cancelled,unmapped,blockedIds:blocked.map(x=>x.id),percent}
}

// History is newest first. Never break a tie by version text or array order.
function latest(history){
 const winners=new Map(),ties=new Set()
 for(const r of history){
  if(!r.at||!r.verified)continue
  const key=JSON.stringify([r.platformId,r.environment])
  const first=winners.get(key)
  if(!first)winners.set(key,r)
  else if(Date.parse(first.at)===Date.parse(r.at)){
   ties.add(first.id)
   ties.add(r.id)
  }
 }
 return {latestVerified:[...winners.values()].filter(x=>!ties.has(x.id)),ties}
}

function decisionsFor(product,known){
 return product.decisions.flatMap(d=>{
  const affectedIds=ids(d.affectedIds)
  const releaseIds=affectedIds.filter(id=>known.has(id))
  return releaseIds.length?[{id:d.id,name:safeText(d.name),status:safeText(d.status),at:validDate(d.at),
   affectedIds,releaseIds,rationale:safeText(d.rationale)||safeText(d.reason)}]:[]
 })
}

function releaseAttention(overview,items,ties){
 const queue=new Map(overview.attention.filter(row=>row.domain==='Delivery').map(row=>[row.id,{...row,detail:row.action}]))
 // Current project blockers remain visible alongside historical deliveries.
 // They do not invalidate the evidence attached to a previously shipped build.
 const blocked=overview.release.gates.filter(g=>g.status==='Blocked')
 for(const gate of blocked){
  if(gate.label==='Implementation'&&overview.tasks.some(t=>t.status==='Blocked'&&queue.has(t.id)))continue
  const id=gate.href||gate.label
  queue.set(id,{id,title:gate.label,priority:'High',detail:gate.reason||gate.status,href:gate.href})
 }
 // A separate blocked gate must not hide runtime issues on other targets.
 for(const platform of overview.release.platforms){
  if(platform.state!=='Blocked')continue
  queue.set(platform.id,{id:platform.id,title:platform.name,priority:'High',
   detail:platform.state,href:runtimeLink(platform.id)})
 }
 for(const r of items){
  const problems=[]
  if(!r.verified)problems.push(r.reason)
  if(r.progress.unmapped)problems.push(r.progress.unmapped+' unmapped tasks')
  if(r.progress.blockedIds.length)problems.push('Blocked · '+r.progress.blockedIds.join(', '))
  if(r.verified&&!r.at)problems.push('Release date unavailable')
  if(ties.has(r.id))problems.push('Latest release date is ambiguous')
  if(!problems.length)continue
  queue.set(r.id,{id:r.id,title:r.name||r.id,detail:problems.join(' · '),
   priority:r.level==='issue'||r.progress.blockedIds.length?'High':'Review',href:recordURL('releases',r.id)})
 }
 return [...queue.values()]
}

export function releasesData(m,context,overview,product,project){
 const checks=context.releaseChecks
 const known=uniqueIndex(checks)
 const changes=groupIds(rows(m.content.changePages?.items),x=>ids(x.scope?.releases))
 const events=groupIds(rows(m.events),x=>ids(x.affectedIds))
 const items=checks.map(({matchingEvidence,rejected,...r})=>({
  ...r,progress:work(r,context),changeIds:known.has(r.id)?ids(changes.get(r.id)):[],
  eventIds:known.has(r.id)?ids(events.get(r.id)):[]
 }))
 const distribution=checks.map(r=>({releaseId:r.id,...pick(r,['platformId','environment','environmentId',
  'revision','build','artifact','status','level','reason','verified','evidenceIds','matchingEvidence','rejected'])}))
 const history=releaseRows(items,{sort:'newest'},project.targets)
 const {latestVerified,ties}=latest(history)
 const decisions=decisionsFor(product,known)
 const notes=list(m.history).map(safeText).filter(Boolean)
 const readiness=overview.release
 const source=Array.isArray(context.input.releases)?items:null
 const incomplete=items.some(r=>!r.id||!r.status||r.progress.unmapped||r.progress.unknown)||
  known.size!==items.length||items.length!==list(context.input.releases).length
 const gaps=checks.some(r=>r.identityIssue||r.rejected.length||r.level==='unknown'||
  r.status==='Deployed'&&!r.matchingEvidence.length)
 const loading=!source&&pending(m,'releases')
 const technical=pending(context.input,'technical')
 const waiting=loading||technical&&items.some(r=>r.status==='Deployed')
 const records=loading?'pending':availability(source,incomplete)
 return page({
  items:records,history:notes.length&&!items.length?'ready':records,
  distribution:waiting?'pending':availability(source,gaps),
  readiness:technical||pending(m,'environmentResults')||pending(m,'testing')?'pending':availability(
   readiness.gates.some(g=>g.status!=='Not assessed')||readiness.platforms.length?readiness:source),
  decisions:Array.isArray(m.decisions)?availability(decisions):product.availability.decisions,
  targets:availability(m.targets,project.targets.length!==list(context.input.targets).length),
  latestVerified:waiting?'pending':availability(source&&latestVerified,ties.size>0||items.some(r=>r.verified&&!r.at))
 },{items,readiness,distribution,history,notes,decisions,attention:releaseAttention(overview,items,ties),
  latestVerified,targets:project.targets})
}

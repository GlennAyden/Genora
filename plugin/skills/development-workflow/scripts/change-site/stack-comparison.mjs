import {statusLabel} from './ui-status.mjs'

const list=x=>Array.isArray(x)?x:[]
const index=xs=>new Map(list(xs).map(x=>[x.id,x]))
const targetKeys=['platformId','device','environment']
const sameScope=(a,b)=>targetKeys.every(k=>a[k]===b[k])
const valid=(c,e)=>!!(e?.ref&&c.evidenceState?.[e.id]==='Valid'&&!list(c.staleEvidence).includes(e.id))

// A plan must name the record itself. A shared service or task on a neighbouring
// feature is not sufficient. Never promote a draft from the mere presence of IDs.
function plansFor(m,id){
 const groups=list(m.content?.changePages?.items).filter(g=>list(g.directIds).includes(id)&&
  /^(agreed|planned|in development|in progress|blocked|completed|done|verified|released)$/i.test(statusLabel(g.status)))
 if(!groups.length)return []
 const tasks=index(m.tasks),requirements=index(m.requirements),criteria=index(m.criteria)
 return groups.flatMap(g=>{
  const ids=new Set(g.directIds),reqs=new Map()
  for(const key of ids){
   const req=requirements.get(key)||requirements.get(criteria.get(key)?.requirementId)
   if(req?.featureId)reqs.set(req.featureId,req.id)
  }
  return [...ids].flatMap(key=>{
   const task=tasks.get(key)
   if(!task||task.status==='Cancelled'||list(task.relatedIds).length&&!task.relatedIds.includes(id))return []
   const feature=list(task.featureIds).find(f=>reqs.has(f))
   return feature?[{changeId:g.id,requirementId:reqs.get(feature),taskId:key,blocked:task.status==='Blocked'}]:[]
  })
 })
}

// Reuse the latest evaluated rows. Require matching business record, revision,
// platform, device and environment even if another row of this case passed.
function resultsFor(m,id,proof){
 const c=m.content||{},revision=m.testing?.revision
 const cases=index(list(m.cases).filter(test=>test.targetId===id))
 if(!cases.size)return []
 const runs=index(m.runs)
 return list(c.environmentResults).filter(r=>cases.has(r.caseId)).map(row=>{
  const run=runs.get(row.runId),ids=list(run?.evidenceIds)
  const matched=run?.caseId===row.caseId&&sameScope(row,run)&&!!row.environment
  const scoped=matched&&revision&&run.revision===revision&&(!list(m.targets).length||
   row.platformId&&row.device&&m.targets.some(t=>t.id===row.platformId))
  const verified=scoped&&row.result==='passed'&&run.result==='passed'&&!c.testing?.runIssues?.[run.id]?.length&&
   ids.length>0&&ids.every(key=>{
    const e=proof.get(key)
    return valid(c,e)&&e.targetId===id&&e.revision===revision&&sameScope(e,row)&&
     (!cases.get(row.caseId).kind||e.kind===cases.get(row.caseId).kind)&&
     ['unit','api','integration','database','visual','e2e','manual','production'].includes(e.kind)
   })
  const state=verified?'Verified':!run?'Untested':!scoped?'Review scope':row.result==='blocked'?'Blocked':
   row.result==='failed'?'Failed':'Review proof'
  return {...row,revision:run?.revision,evidenceIds:ids,state}
 })
}

export function stackComparison(m,node){
 const c=m.content||{},reg=c.registry||{},delta=reg.delta||{}
 const id=node.record?.type&&node.recordId
 const baseline=[],actual=[],changes=[],blockers=[]
 const result={baseline,actual,changes,blockers,plans:[],results:[],revision:m.testing?.revision}
 // A scanner candidate, including one whose label resembles an official ID,
 // cannot borrow project proofs or become an implementation automatically.
 if(node.confidence==='observed'&&node.source)actual.push(node.source)
 if(!id||!['recorded','observed'].includes(node.confidence))return result
 const previous=reg.previous||delta.previous
 if(previous&&!delta.newProject&&Array.isArray(delta.changed)&&!list(delta.added).includes(id)&&list(reg.entries).some(r=>r.id===id)&&
   (!list(delta.changed).includes(id)||Array.isArray(delta.added)&&!delta.added.includes(id))){
  baseline.push(previous)
  for(const row of list(delta.semantic))if(row.id===id)changes.push(row.field+' · '+row.before+' → '+row.after)
  if(!changes.length&&list(delta.changed).includes(id))changes.push('Record or mapped source differs from the previous index.')
 }
 for(const row of list(c.contracts?.findings))if(row.level==='conflict'&&list(row.ids).includes(id))
  changes.push([row.field,row.path,row.message].filter(Boolean).join(' · '))
 result.plans=plansFor(m,id)
 for(const p of result.plans)if(p.blocked)blockers.push(p.taskId+' · resolve the linked task dependency before continuing.')
 const proof=index(m.evidence)
 for(const e of proof.values())if(e.targetId===id&&e.kind==='source'&&valid(c,e)&&
   e.revision&&(!result.revision||e.revision===result.revision))actual.push([e.id,e.platformId,e.device,e.revision,e.ref].filter(Boolean).join(' · '))
 for(const link of list(node.outgoing))if(link.confidence==='observed'&&link.to?.confidence==='observed'&&
   ['screen','api'].includes(node.kind)&&['component','handler'].includes(link.to.kind)&&link.to.source)
  actual.push(link.to.source)
 for(const f of list(c.findings||m.findings))if(f.targetId===id&&f.blocking&&(!f.state||f.state==='Open'))
  blockers.push([f.id,f.platformId,f.device,f.reason||f.name,f.fix||'Resolve this finding before sign-off.'].filter(Boolean).join(' · '))
 result.results=resultsFor(m,id,proof)
 return result
}

import {scopedOutcome} from './outcome-review.mjs'
const rows=value=>Array.isArray(value)?value:[]
const index=(list,field)=>new Set(list.flatMap(item=>rows(item[field])))

// The declared outcome is a claim, not a whitelist. Explicit task links
// take precedence over criteria shared with another phase.
export function caseScope(m,{taskIds,changeId,featureIds,aliases=[],milestone,featureId}){
 const requested=new Set(taskIds),tasks=rows(m.tasks)
 const active=tasks.filter(t=>requested.has(t.id)&&t.status!=='Cancelled')
 const selected=new Set(active.map(t=>t.id))
 const taskKeys=new Set(tasks.map(t=>t.id))
 const criteria=index(active,'criterionIds'),records=index(active,'relatedIds')
 const mapped=index(tasks.filter(t=>t.status!=='Cancelled'),'relatedIds')
 const featureSet=new Set(featureIds)
 const changes=new Set([changeId,...aliases].filter(Boolean))
 const matches=r=>changeId?changes.has(r.changeId):!r.changeId&&
  (featureId?r.featureId===featureId:featureSet.has(r.featureId))
 const reviews=rows(m.testing?.outcomes).filter(r=>scopedOutcome(r)&&r.revision===m.testing?.revision&&matches(r))
 const latest=(stage,name)=>reviews.filter(r=>r.stage===stage&&r.milestone===name)
  .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0]
 const goalCases=new Set(rows(latest('goal')?.caseIds))
 const phaseCases=milestone?new Set(rows(latest('phase',milestone)?.caseIds)):
  index(reviews.filter(r=>r.stage==='phase'),'caseIds')
 const revision=m.testing?.revision
 const runs=new Map(rows(m.runs).filter(r=>!revision||r.revision===revision).map(r=>[r.id,r.caseId]))
 const executed=new Set(runs.values()),tested=new Set(),elsewhere=new Set()
 // An earlier batch is not an owner of a later failure on the same target.
 const currentProblems=new Set(rows(m.content?.environmentResults)
  .filter(r=>r.required&&['failed','blocked'].includes(r.result)).map(r=>r.caseId))
 for(const b of rows(m.testing?.batches)){
  if(!b?.taskIds?.length||revision&&b.revision!==revision)continue
  const owner=rows(b.taskIds).some(id=>selected.has(id))?tested:elsewhere
  for(const id of rows(b.runIds))if(runs.has(id))owner.add(runs.get(id))
 }
 const required=new Set(),separate=new Set()
 for(const c of rows(m.cases)){
  const refs=[c.targetId,...rows(c.relatedIds)]
  const owners=refs.filter(id=>taskKeys.has(id))
  if(owners.length){
   if(owners.some(id=>selected.has(id)))required.add(c.id)
   continue
  }
  const linked=rows(c.criterionIds).some(id=>criteria.has(id))
  const sameRecord=refs.some(id=>records.has(id)||featureSet.has(id))
  const plannedElsewhere=!sameRecord&&refs.some(id=>mapped.has(id))
  if(!tested.has(c.id)&&!phaseCases.has(c.id)){
   if(goalCases.has(c.id)){separate.add(c.id);continue}
   if(plannedElsewhere||elsewhere.has(c.id)&&!(sameRecord&&currentProblems.has(c.id)))continue
   // A planned end-to-end/manual goal may not have run at task time.
   // Once evidence exists it must be assessed even if the author omitted it.
   if(milestone&&!executed.has(c.id)&&['e2e','manual'].includes(c.kind))continue
  }
  if(linked||tested.has(c.id)&&sameRecord)required.add(c.id)
 }
 return {required,separate,tested}
}

export function applyTestNeeds(m,{testing,selected,tasks,cases,features,phase,required,separate,mark}){
 const matrix=rows(testing.matrix),needed=rows(m.testing?.needs)
 // Missing cases cannot be discovered by walking the case inventory alone.
 const criteria=new Set([...selected].flatMap(id=>rows(tasks.get(id)?.criterionIds)))
 for(const rule of needed)if(features.has(rule.featureId)&&rule.state!=='not-applicable'){
  const declaredCriteria=rows(rule.criterionIds)
  const relevant=phase?declaredCriteria.filter(id=>criteria.has(id)):declaredCriteria
  if(phase&&declaredCriteria.length&&!relevant.length)continue
  const entry=matrix.find(r=>r.featureId===rule.featureId&&r.kind===rule.kind)
  const eligible=rows(entry?.caseIds).filter(id=>cases.has(id))
  const missing=relevant.filter(ac=>!eligible.some(id=>rows(cases.get(id)?.criterionIds).includes(ac)&&
   (!phase||required.has(id)||separate.has(id))))
  if(rule.state!=='required'||!entry?.required||!eligible.length||missing.length){
   const message='Required '+rule.kind+' test mapping incomplete'
   mark(message,rule.featureId)
   for(const id of missing.length?missing:relevant)mark(message,id)
  }
 }
 for(const row of matrix)if(!phase&&row.required&&features.has(row.featureId)){
  if(!row.caseIds?.length)mark('Required test mapping incomplete',row.featureId)
  for(const id of rows(row.caseIds))if(!separate.has(id))required.add(id)
 }
}

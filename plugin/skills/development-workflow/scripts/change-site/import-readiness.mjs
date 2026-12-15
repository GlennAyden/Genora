import {importAssessment} from './import-status.mjs'

// The import gate concerns traceability of the recorded scope only.
// No relationship, file count or import status proves a passing test.
export function importChecks(m,inv,scan){
 const gaps=[],notes=[],features=m.features||[],docs=new Set((inv.docs||[]).map(x=>x.id))
 const check=(label,rows)=>{if(rows.length)gaps.push({label,ids:rows.map(x=>x.id??x)})}
 if(!m.schemaVersion)check('Legacy structure',['No structured import'])
 if(inv.integrity?.state!=='Healthy'||inv.delta?.previous!==inv.revision)check('Index',[inv.integrity?.state||'Unchecked'])
 if(!features.length)check('Feature inventory',['No recorded features'])
 check('Review feature candidates',features.filter(f=>['Pending','Changes Requested'].includes(f.reviewStatus)))
 const missing=features.filter(f=>!docs.has(f.docId))
 check('Missing feature document',missing)
 if(missing.length){
  const owners=new Set((inv.links||[]).filter(l=>l.field==='document'&&docs.has(l.to)).map(l=>l.from))
  const unlinked=missing.filter(f=>!f.docId&&owners.has(f.id))
  if(unlinked.length)notes.push('Source document found. Confirm the feature docId for '+unlinked.map(f=>f.id).join(', ')+'.')
 }
 const mapped=new Set()
 for(const type of ['screens','endpoints','requirements','implementations','services','entities']){
  const rows=m[type]||[]
  const missing=[]
  for(const r of rows){
   const ids=r.featureIds||[r.featureId].filter(Boolean)
   if(!ids.length)missing.push(r)
   for(const id of ids)mapped.add(id)
  }
  if(['screens','endpoints','requirements'].includes(type))check('Unmapped '+type,missing)
 }
 for(const link of inv.links||[])if(link.field==='targetId'||link.field==='relatedIds')mapped.add(link.to)
 check('No mapped behavior',features.filter(f=>!mapped.has(f.id)))
 check('Stale evidence',m.content.staleEvidence||[])
 const files=inv.sources?.files||[]
 check('Missing test files',files.filter(t=>t.caseIds.length&&!t.found).map(t=>t.path))
 const support=new Set(scan?.testSupport?.map(t=>t.path))
 const unassigned=files.filter(t=>t.found&&!t.caseIds.length&&!support.has(t.path)).length
 if(unassigned)notes.push(unassigned+(unassigned===1?' test file candidate has':' test file candidates have')+' no recorded case. Confirm whether each file defines tests.')
 if(!m.cases?.length)notes.push('No test cases recorded. Execution and coverage unknown.')
 if(!m.architectureVersion)notes.push('Architecture profile not confirmed.')
 const warnings=(inv.warnings||[]).filter(x=>!x.includes(' · awalan yang disarankan '))
 if(warnings.length)check('Source warnings',warnings)
 const architecture=m.content.architecture
 const inspected=architecture?.importsChecked
 const rows=m.content.environmentResults||[]
 const runs=m.runs?.length||0
 const levels={
  recorded:{status:gaps.length?'blocked':'accepted'},
  discovery:{status:'not scanned'},
  relationships:{status:gaps.some(g=>/^(Unmapped|No mapped|Missing feature|Feature inventory)/.test(g.label))?'incomplete':'recorded'},
  declarations:{status:'not scanned',expected:(m.cases||[]).filter(c=>c.testFile).length},
  evidence:{status:m.content.staleEvidence?.length?'stale':'not compared'},
  architecture:{status:!m.architectureVersion?'unconfirmed':architecture?.issues?.length?'issues':
    Number.isSafeInteger(inspected)&&inspected>0?'inspected':'not inspected',
   ...(Number.isSafeInteger(inspected)&&inspected>=0?{filesChecked:inspected}:{})},
  execution:{status:!runs?'not run':rows.some(r=>r.result==='failed')?'failed':
   rows.length&&rows.every(r=>r.result==='passed')?'passed':'partial',runs,cases:m.cases?.length||0,targets:rows.length,
   targetUnit:'case-environment',platforms:new Set(rows.map(r=>r.platformId).filter(Boolean)).size}
 }
 return {gaps,notes,levels}
}
const totals=rows=>{
 const counts={}
 for(const r of rows)counts[r.status]=(counts[r.status]||0)+1
 return counts
}
// Preserve the recorded revision and local index, even for a separate
// checkout. A selected file can resolve only its own location warning.
export function importWarnings(inv,scan){
 const found=new Set(scan?.discoveryScope?.checkoutReferences||[])
 if(!found.size)return inv.warnings
 return inv.warnings.filter(w=>!found.has(inv.missingCode?.get(w)?.id))
}
// Filename-only discovery may include helpers. Only exclude helpers proven
// by the current scan, never discard unmatched cases or hide missing files.
export function recordedImportGate(model,inv,referenceWarnings,scan,release,completion){
 const warnings=importWarnings(inv,scan)
 const checks=scan?.testSupport?.length||warnings!==inv.warnings?importChecks(model,{...inv,warnings},scan):model.content.importChecks
 const result=importGate(checks,referenceWarnings,scan)
 result.assessment=importAssessment(model,inv,result,scan,release,completion)
 return result
}

// Supplying a checkout requests additional static checks. No matching
// relationship, file or test declaration constitutes execution evidence.
export function importGate(checks,referenceWarnings=[],scan){
 const gaps=[...checks.gaps],notes=[...checks.notes],levels=structuredClone(checks.levels)
 const reported=new Set(gaps.filter(g=>g.label==='Source warnings').flatMap(g=>g.ids))
 const references=[...new Set(referenceWarnings)].filter(w=>!reported.has(w))
 if(references.length)gaps.push({label:'Document references',ids:references})
 levels.recorded.status=gaps.length?'blocked':'accepted'
 const review=[]
 if(scan){
  const {products,sourceParity,routeBudget:b,testBudget:t}=scan
  const cases=scan.cases||[],ops=scan.declarations||[]
  const unmatched=cases.filter(c=>c.status!=='matched'||!c.featureIds.length)
  const indirect=ops.filter(d=>d.status!=='matched')
  const suggestions=scan.relationships.filter(r=>r.kind==='endpoint'&&r.candidateIds?.length)
  const issue=(label,ids)=>{if(ids.length)review.push({label,ids})}
  const conflicts=scan.operationConflicts.map(x=>x.actionId||x.screenId)
  if(conflicts.length)gaps.push({label:'Conflicting API action',ids:conflicts})
  const changed=sourceParity.items.filter(e=>['changed','conflict'].includes(e.status)).map(e=>e.id)
  if(changed.length)gaps.push({label:'Source evidence mismatch',ids:changed})
  issue('Unconfirmed evidence',sourceParity.items.filter(e=>['unknown','unreadable','missing'].includes(e.status)).map(e=>e.id))
  issue('Reconcile recorded tests',unmatched.map(c=>c.id))
  issue('Review indirect or unresolved HTTP declarations',indirect.map(o=>o.id))
  issue('Review inferred operations',suggestions.map(r=>r.id))
  if(!products.selected)issue('No source files selected',['scope'])
  const ledger=scan.relationshipReview
  if(ledger){
   levels.relationships.decisions=ledger.counts
   issue('Recheck stale relationship decisions',ledger.items.filter(i=>i.status==='stale').map(i=>i.key))
   if(ledger.unmatched.length)notes.push(ledger.unmatched.length+' decision(s) outside the current proposals.')
  }
  if(scan.comparison){
   const {status,counts,reasons,truncated}=scan.comparison
   levels.relationships.comparison={status,counts,reasons,truncated,
     ...(scan.comparison.compareOperation?{compareOperation:scan.comparison.compareOperation}:{})}
    if(counts.addedAssertionLinks||counts.addedAssertions)notes.push(counts.addedAssertionLinks+' additional assertion links and '+counts.addedAssertions+' additional assertion signals. Static observations only.')
    if(counts.assertionChanges)notes.push(counts.assertionChanges+' changes in assertion attribution. See comparison.assertionChanges by file.')
    if(counts.droppedSuggestions)notes.push(counts.droppedSuggestions+' unconfirmed test suggestions no longer proposed.')
    if(scan.comparison.compareOperation)notes.push('Comparison limited to one operation. Test changes excluded.')
   if(counts.removedEdges||counts.lostTestEvidence)issue('Review potential scan regressions',['See comparison'])
   if(counts.uncertain||['incomplete','incompatible','unavailable'].includes(status))issue('Check comparison limits',[status])
  }
  const graph=scan.callGraph,dependencies=scan.dependencies
  if(graph)notes.push(...graph.limits)
  const paths=graph?.diagnostics
  if(paths){
   const ids=new Set(paths.incomplete)
   levels.relationships.paths={...paths,incomplete:graph.entries.filter(e=>ids.has(e.id)).map(({id,limits})=>({id,limits}))}
   const declared=new Set(ops.map(o=>o.id))
   const handlers=graph.entries.filter(e=>e.handlers?.length).map(({id,handlers})=>({id,handlers}))
   if(handlers.length)levels.relationships.paths.handlers=handlers
   levels.relationships.paths.frontierCount=graph.frontier?.length||0
   issue('Check incomplete operation paths',[...paths.incomplete,...paths.missing.map(x=>x.id)].filter(id=>declared.has(id)))
  }
  if(dependencies){
   levels.relationships.dependencies={...dependencies.counts,crossProduct:dependencies.crossProduct,truncated:dependencies.truncated}
   levels.relationships.tracedOperations=graph?.entries.length||0
  }
  const partial=!!(b.partial||t.filesSkipped||t.unresolvedImports||graph?.limits.length||dependencies?.truncated||
    dependencies?.classification?.unexamined||dependencies?.counts.excluded||dependencies?.counts.missing||dependencies?.counts.ambiguous||dependencies?.limits.length)
  if(partial)issue('Partial source discovery',['See limits'])
  levels.discovery={status:!products.selected?'empty':partial?'partial':'scanned',mode:products.mode,
   selected:products.selected,excluded:products.excluded,routeBudget:b,testBudget:t,...(scan.discoveryScope?{scope:scan.discoveryScope}:{})}
  levels.relationships={...levels.relationships,operations:totals(ops),suggestions:suggestions.length}
  if(conflicts.length)levels.relationships.status='conflict'
  else if((indirect.length||suggestions.length||ledger?.counts.stale)&&levels.relationships.status==='recorded')levels.relationships.status='review'
  levels.declarations={...levels.declarations,status:!cases.length?'none recorded':unmatched.length?'review':'matched',counts:totals(cases)}
  levels.evidence={status:changed.length?'conflict':levels.evidence.status==='stale'?'stale':!sourceParity.items.length?'none recorded':
   sourceParity.items.every(e=>['exact','equivalent'].includes(e.status))?'consistent':'review',counts:sourceParity.counts}
  levels.architecture.boundaries=products.boundaries.filter(b=>b.included).map(b=>b.root)
  levels.architecture.detected=scan.architecture.status
  notes.push(...scan.limits)
 }
 return {gaps,notes,levels,review,status:gaps.length?'blocked':review.length?'review':'accepted',
  scope:(scan?'Recorded import and static source checks.':'Recorded import only.')+' No runtime, coverage or release approval.'}
}

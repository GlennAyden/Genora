import {historicalScreenSources,screenEvidence} from './design-review.mjs'

// The structure gate stays independent from the health of a running system.
// Reuse evaluated runtime/distribution rows and the existing release summary.
const problems={
 'Legacy structure':['documents','Legacy documents are readable but do not declare a structured model.','Review the migration preview in a separate copy. Keep the original active.'],
 Index:['index','An absent, changed or damaged index cannot attest to the current revision.','Inspect index integrity before updating an authorized copy. Recover damaged indexes first.'],
 'Feature inventory':['features','No recorded feature inventory is available for traceability.','Review feature suggestions and preserve existing business IDs.'],
 'Review feature candidates':['features','Suggested features still need a decision.','Resolve each pending review against product requirements.'],
 'Missing feature document':['features','The feature has no authoritative document.','Confirm its owning document ID or supply a matching document.'],
 'Unmapped screens':['screens','The source may be known while the owning feature is not.','Connect the relevant screen IDs to confirmed features.'],
 'Unmapped endpoints':['api','A contract lacks a feature link.','Confirm the responsible feature and method before linking the operation.'],
 'Unmapped requirements':['features','A requirement has no recorded owner.','Connect the requirement to its feature ID.'],
 'No mapped behavior':['features','A feature has no recorded behavior.','Connect a requirement, screen or implementation that demonstrates this feature.'],
 'Stale evidence':['sources','The proof no longer matches its recorded target.','Capture evidence for the current revision or retain it as history.'],
 'Missing test files':['tests','A recorded file could not be confirmed.','Check the checkout, exclusions and recorded path before correcting the case.'],
 'Source warnings':['documents','Expected inputs or document roles could not be confirmed.','Check the package scope, owner and alternative names before adding any file.'],
 'Document references':['documents','At least one local reference is unresolved.','Check the link target in the original project and the selected copy.'],
 'Conflicting API action':['api','A recorded action contradicts its operation.','Compare the action ID, method and route to the actual handler.'],
 'Source evidence mismatch':['sources','A source reference conflicts with the checked revision.','Review the referenced file and revision before replacing evidence.'],
 'Unconfirmed evidence':['sources','Some source evidence could not be compared.','Supply a readable, revision-bound reference in the selected checkout.'],
 'Reconcile recorded tests':['tests','Some declarations or owners do not match.','Check the test file, exact declaration and associated feature.'],
 'Review indirect or unresolved HTTP declarations':['api','The scanner cannot confirm some method and path pairs.','Inspect the dispatcher and match the method, path and handler.'],
 'Review inferred operations':['api','A suggested link still needs a decision.','Review the linked evidence before accepting or rejecting the suggestion.'],
 'Check incomplete operation paths':['api','Static analysis stopped before resolving every local call.','Inspect the recorded frontier and use a focused trace if a budget was reached.'],
 'Recheck stale relationship decisions':['features','Source changes invalidated an earlier decision.','Compare both revisions and review the relationship again.'],
 'No source files selected':['sources','The selected scope contains no readable source.','Check the repository root, product selection and discovery exclusions.'],
 'Review potential scan regressions':['sources','Earlier source relationships or test evidence disappeared.','Compare the two revisions using the same product selection.'],
 'Check comparison limits':['sources','The reports are not fully comparable.','Use the same scan scope and compatible report formats.']
}
const dependencyIssues={
 missing:['Source not found','The import is absent from the selected inventory.','Confirm the path in the original checkout before treating it as deleted.'],
 omitted:['Omitted from snapshot','The supplied scope explicitly excludes this input.','Review the original if this source is needed. Do not infer a broken file.'],
 outsideProduct:['Outside selected products','A referenced module belongs to another product.','Review the dependency and include its product when authorized.'],
 protected:['Filtered reference','Discovery rules exclude this target.','Verify the dependency without copying protected material.'],
 ambiguous:['Ambiguous module','Multiple local targets match the same reference.','Confirm the alias or module resolution rule.'],
 unexamined:['Unexamined dependency','The scan has insufficient source information.','Check the source selection, alias or snapshot manifest.'],
 runtimeBuild:['Runtime depends on build output','Runtime source points to an uninspected build output.','Confirm the producer and the contract used by the application.'],
 generated:['Generated dependency','A generated input is outside normal code discovery.','Verify its generator, expected output and matching revision.']
}
const noun=(n,one,many=one+'s')=>n+' '+(n===1?one:many)
const ratio=(n,total)=>n+' of '+total
const checked=(n,total)=>!total?'not recorded':n===total?'complete':n?'partial':'unmapped'
const tone=status=>['complete','consistent','healthy','verified','matched','structured','scanned'].includes(status)?'positive':
 ['blocked','failed','conflict','damaged'].includes(status)?'critical':
 ['not verified','partial','unmapped','needs review','unconfirmed','incomplete','not ready','issues'].includes(status)?'warning':'neutral'
const already=(list,label)=>list.some(item=>item.label===label)

export function importAssessment(m,inv,report,scan,release,completion){
 const {levels,gaps,review=[]}=report
 const aspects=[],diagnostics=[],counts={critical:0,warning:0,info:0,notApplicable:0}
 const row=(key,label,status,detail)=>aspects.push({key,label,status,tone:tone(status.toLowerCase()),detail})
 function add(severity,area,issue,locations,impact,action){
  const code=issue.replace(/[^a-zA-Z0-9]+/g,'-').toLowerCase()
  const ids=[...new Set(locations.filter(v=>typeof v==='string'&&v).map(v=>v.slice(0,320)))]
  diagnostics.push({severity,area,code,issue,locations:ids.slice(0,40),total:ids.length,impact,action})
  counts[severity==='not applicable'?'notApplicable':severity]++
 }
 const scope=scan?.discoveryScope,modules=scope?.sources.modules
 const indexState=inv.integrity?.state||'Unchecked'
 const screens=m.content?.screenEvidence||screenEvidence({...m,content:m.content||{}})
 const historicalIds=historicalScreenSources(m),historical=historicalIds.size
 const features=m.features||[],candidate=scan?.features?.filter(f=>f.signal==='candidate').length??m.content?.featureCandidates?.length??0
 const unlinked=new Set(gaps.find(g=>g.label==='No mapped behavior')?.ids||[])
 const mapped=features.filter(f=>!unlinked.has(f.id)).length
 const ops=scan?.declarations||[],matches=ops.filter(o=>o.status==='matched').length
 const declared=new Set(ops.map(o=>o.id))
 const proposed=scan?.operations?.length||0
 const hasAPI=(m.endpoints||[]).length||proposed||declared.size||m.capabilities?.includes('api')||m.content?.capabilities?.includes?.('api')
 const declaredScope=Array.isArray(m.capabilities)&&m.capabilities.length>0
 const records=levels.declarations,tests=scan?.tests||[]
 const technical=n=>m.content?.technical?.find(g=>g.point===n)?.items||[]
 const builds=technical(33),runtime=technical(32)
 const verified=items=>items.filter(x=>x.level==='verified').length
 const buildRefs=scope?.artifacts?.references||0
 const buildStatus=buildRefs?'not verified':!builds.length?'not assessed':verified(builds)===builds.length?'recorded':'needs review'
 const executions=levels.execution||{}
 const actualRuns=(m.runs||[]).filter(r=>r.runtime&&r.runtime!=='contract')
 const current=new Set((m.content?.environmentResults||[]).map(r=>r.runId).filter(Boolean))
 const currentRuntime=runtime.filter(r=>current.has(r.id))
 const runtimeStatus=executions.status==='failed'||currentRuntime.some(r=>r.level==='issue')?'needs review':!actualRuns.length?'not tested':
  currentRuntime.length&&verified(currentRuntime)===currentRuntime.length&&executions.status==='passed'?'verified':'not verified'
 const pending=already(gaps,'Review feature candidates')
 row('documents','Documentation',!m.schemaVersion?'legacy':gaps.some(g=>['Source warnings','Document references','Missing feature document'].includes(g.label))?'needs review':'structured',
  noun(inv.docs?.length||0,'document')+(m.schemaVersion?' · Schema '+m.schemaVersion:' · Original format preserved'))
 row('index','Data integrity',indexState==='Healthy'&&already(gaps,'Index')?'outdated':indexState,
  already(gaps,'Index')?'The index cannot confirm this revision.':'Index matches the recorded revision.')
 row('features','Feature mapping',!features.length&&candidate?'proposed':pending?'needs review':checked(mapped,features.length),
  ratio(mapped,features.length)+' recorded features linked · '+candidate+' proposed')
 const applicable=screens.screens||m.content?.hasUI||scan?.screens?.length
 row('screens','Screen mapping',applicable?checked(screens.sourceMapped,screens.screens):declaredScope?'not applicable':'not established',
  ratio(screens.sourceMapped,screens.screens)+' mapped to source'+(historical?' ('+historical+' historical)':'')+' · '+(m.screens||[]).filter(s=>s.featureIds?.length).length+' linked to features')
 row('sources','Source discovery',levels.discovery.status,scope?
  noun(scope.selected,'selected file')+' · '+scope.excluded+' outside scope · '+scope.dependencies.missing+' missing · '+scope.dependencies.omitted+' omitted'+
   (modules?.selected?' · '+ratio(modules.inspected,modules.selected)+' JS/TS modules inspected for dependencies':''):
  'Use a scoped checkout to compare source and recorded data.')
 row('api','API mapping',!hasAPI?(declaredScope?'not applicable':'not established'):already(gaps,'Conflicting API action')?'conflict':!scan?'not scanned':
  !ops.length?(proposed?'proposed':'not recorded'):levels.relationships.paths?.incomplete?.some(e=>declared.has(e.id))?'partial':checked(matches,ops.length),
  scan?ratio(matches,ops.length)+' HTTP declarations matched · '+proposed+' inferred':noun(m.endpoints?.length||0,'recorded operation'))
 row('tests','Test mapping',records.status,scan?ratio(records.counts?.matched||0,records.expected||0)+' declarations matched · '+noun(tests.length,'test file')+' · '+noun(scan.testSupport?.length||0,'helper'):noun(records.expected||0,'recorded file reference'))
 row('architecture','Architecture',levels.architecture.status,levels.architecture.filesChecked!==undefined?noun(levels.architecture.filesChecked,'file')+' inspected.':'Confirm the project layout before assessing boundaries.')
 row('build','Build verification',buildStatus,buildRefs?noun(buildRefs,'artifact reference')+' not inspected.':noun(verified(builds),'verified distribution record')+'. No build was executed by this scan.')
 row('runtime','Runtime testing',runtimeStatus,noun(verified(currentRuntime),'verified run')+' · '+noun(executions.runs||0,'recorded run')+' · '+noun(executions.cases||0,'case'))
 row('release','Release readiness',release?.state||'Not assessed',release?.gates?.length?ratio(release.gates.filter(g=>g.status==='Met').length,release.gates.length)+' release gates met.':'No verified release decision in this report.')
 for(const [rows,severity]of [[gaps,'critical'],[review,'warning']])for(const {label,ids} of rows){
  if(label==='Partial source discovery')continue
  const [area,impact,action]=problems[label]||['sources','A required check is unresolved.','Review the affected IDs against the current sources.']
  add(severity,area,label,ids,impact,action)
 }
 const issues=scan?.dependencies?.diagnostics||[]
 if(scope){
  for(const [kind,[label,impact,action]]of Object.entries(dependencyIssues)){
   const n=scope.dependencies[kind]
   if(!n)continue
   const locations=issues.filter(d=>d.classification===kind).map(d=>d.from+(d.line?' L'+d.line:''))
   add(kind==='omitted'?'info':'warning','sources',label,locations,noun(n,'reference')+'. '+impact,action)
  }
  if(scope.checkoutReferences?.length)add('info','sources','References located in selected checkout',scope.checkoutReferences,
   'Referenced paths exist in the selected checkout outside this document folder. Their contents were not certified.','Keep this code root selected when reviewing the staged documents.')
  if(modules?.selected>modules?.inspected)add('info','sources','Targeted dependency tracing',[],
   'Modules outside the traced paths may have other dependencies.','Confirm additional entry points when the requested scope extends beyond these paths.')
  if(scope.sources.unexamined||scope.tests.unexamined||scope.truncated)add('warning','sources','Incomplete inspection',[],
   'Some files could not be examined within the scan limits.','Select a narrower product or prioritize recorded sources.')
 }
 if(already(review,'Partial source discovery')&&!diagnostics.some(d=>d.area==='sources'&&d.severity==='warning'))
  add('warning','sources','Partial source discovery',[], 'Some inputs were excluded or static analysis stopped early.','Inspect the scan limits and verify dependencies in the original checkout.')
 if(buildRefs)add('warning','build','Artifact verification required',issues.filter(d=>d.classification==='build'||d.classification==='runtimeBuild').map(d=>d.from),
  'A build product was referenced. This does not prove the artifact exists or works.','Verify the build and its consumer on the same revision in an authorized environment.')
 if(scan?.entityInventory?.limits?.length)add('warning','features','Entity discovery limits',scan.entityInventory.limits,
  'Some component or model links remain uncertain.','Inspect the recorded IDs and their owning modules before accepting a link.')
 if(completion?.conflicts?.length)add('warning','features','Conflicting metadata',completion.conflicts.map(c=>c.id),
  'Existing assignments have been preserved.','Compare the competing references in the completion preview.')
 if(!m.architectureVersion)add('info','architecture','Architecture profile not confirmed',scan?.products?.boundaries?.filter(b=>b.included).map(b=>b.root)||[],
  'Observed roots are suggestions.','Confirm module boundaries and migration ownership in the project when applicable.')
 if(historical)add('info','screens','Historical source mapping',[...historicalIds],
  'Imported screen notes preserve earlier source links. They do not verify the current implementation.','Confirm the source against the matching revision before recording structured proof.')
 if(!actualRuns.length)add('info','runtime','No runtime proof',[],'Source coverage does not demonstrate execution.','Record runtime results and matching evidence for the required environments.')
 if(runtimeStatus==='needs review'||executions.status==='failed')add('critical','runtime','Execution requires investigation',runtime.filter(x=>x.level==='issue').map(x=>x.id),
  'A failure or inconsistent runtime record affects delivery.','Inspect the run, resolve the issue, and rerun the affected test batch.')
 for(const aspect of aspects.filter(a=>a.status==='not applicable'))add('not applicable',aspect.key,aspect.label+' not in scope',[],
  'No applicable target is recorded in this scope.','Check project capabilities if a target is expected.')
 return {purpose:'Import acceptance checks traceability. Build, runtime and release evidence are assessed separately.',aspects,diagnostics,counts}
}

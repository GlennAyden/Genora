// Recorded scenarios belong only to the display fixture. Reuse the twelve
// request profiles rather than maintaining a second list of development paths.
const profiles={
 'CHG-001':['new','Implementation'],
 'CHG-002':['sample-05','Decision'],
 'CHG-003':['new','Planning'],
 'CHG-004':['sample-04','Verification'],
 'CHG-005':['audit','Findings'],
 'CHG-006':['sample-02','Goal'],
 'CHG-007':['sample-05','Alternatives'],
 'CHG-008':['sample-06','Direct revision'],
 'CHG-009':['sample-08','Impact'],
 'CHG-010':['sample-11','Source documents'],
 'CHG-011':['sample-09','Contract']
}
const omitted={
 'sample-02':['Impact','This standalone example has no existing system dependencies.'],
 'sample-06':['Alternatives','A small adjustment uses the existing visual reference.'],
 'sample-09':['Design','This endpoint has no screen changes.'],
 'sample-10':['Design','The data migration has no interface changes.'],
 'sample-11':['Deployment','The deliverable is a reviewed guide.'],
 audit:['Implementation','Only read-only inspection and reporting were requested.']
}
const baseLabels={Impact:'Impact analysis',Validation:'Final validation',Handoff:'Completion & handoff'}
const titleFor=(profile,label)=>profile==='new'?baseLabels[label]??label:label
const stageReason={
 'CHG-001':'All eight stages apply. The player, progress service and learner data change together.',
 'CHG-002':'The choice of course filters is pending. Review the alternatives before continuing.',
 'CHG-003':'Offline access needs a plan for availability, storage and recovery.',
 'CHG-004':'Reproduce the playback problem and verify recovery after the fix. Completed tasks still need review.',
 'CHG-005':'Inspect access evidence and report findings without changing permissions.',
 'CHG-006':'Confirm the audience before mapping the onboarding experience.',
 'CHG-007':'Compare catalog layouts before choosing the interaction pattern.',
 'CHG-008':'Revise the existing controls directly and check behavior.',
 'CHG-009':'Trace consumers before moving shared player code.',
 'CHG-010':'Review the source material before updating the guide.',
 'CHG-011':'Define the event contract and check its consumer. There is no UI change.'
}

export function demoPath(request,work){
 if(!request.demo)return null
 const profile=work?profiles[work.id]?.[0]:request.request?.id
 const current=work?profiles[work.id]?.[1]:null
 const draft=work?request.entries.find(e=>e.request.id===profile)?.draft:request.draft
 if(!draft)return null
 const primary=work?.id==='CHG-001'
 const skipped=omitted[profile]
 const stages=draft.proposedStages.map(label=>{
  const name=titleFor(profile,label)
  const applies=label!==skipped?.[0]
  const state=!applies?'skipped':!work?'proposed':label===current?'current':
   draft.proposedStages.indexOf(label)<draft.proposedStages.indexOf(current)?'done':'upcoming'
  const row={label:name,state,applies,reason:applies?null:skipped[1]}
  if(primary&&label==='Implementation')Object.assign(row,{goal:'Synchronize the saved lesson position across devices.',
   inputs:[{kind:'endpoint',id:'API-PROG'}],outputs:[{kind:'task',id:'T07'}],
   blockers:[{code:'capture',reason:'Mobile evidence for AC-2 is missing.',refs:[{kind:'criterion',id:'AC-2'}]}]})
  if(primary&&label==='Discovery')Object.assign(row,{goal:'Confirm when a learner should resume playback.',
   inputs:[{kind:'event',id:'EV-01'}],outputs:[{kind:'criterion',id:'AC-2'}]})
  if(primary&&label==='Validation')row.prerequisites=['Review the device capture for AC-2.']
  if(work?.id==='CHG-002'&&label==='Decision')row.blockers=[{code:'decision',reason:'Choose the first set of filters.'}]
  return row
 })
 return {stages,currentStage:titleFor(profile,current),kind:primary?'New Feature':work?.kind??draft.kind,
  requestExcerpt:primary?'Resume on my phone at the exact second I left my laptop.':null,
  reason:work?stageReason[work.id]:profile==='new'?
   'Cross-device resume adds a new capability. Its path covers the player, progress service and learner data.':draft.reasons[0],
  included:primary?draft.scope:[],excluded:primary?draft.excluded:[],
  skipped:skipped&&!stages.some(s=>s.label===skipped[0])?[{label:skipped[0],reason:skipped[1]}]:[],
  review:primary?{taskId:'T07',priorStage:'Final validation',proofIds:['WEB-PROOF'],
   summary:'Web retest passed · Mobile pending',reason:'Attempt 1 failed. Web passed on retry. A Mobile capture for AC-2 is still missing.'}:null}
}

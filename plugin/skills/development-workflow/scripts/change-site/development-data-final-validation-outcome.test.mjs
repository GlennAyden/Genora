import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData} from './development-data.mjs'

const page=(m,opts={})=>developmentData(m,{page:'final-validation',change:'change',mode:'static',...opts}).finalValidation
function example(){
 const scope={environment:'ci',revision:'a',device:'Server',platformId:'service'}
 const at='2026-12-20T11:00:00Z',targetId='operation',kind='api'
 return {id:'backend',targets:[{id:'service',name:'Service'}],features:[{id:'f',name:'Orders'}],
  tasks:[{id:'t',name:'Save the order',status:'Done',criterionIds:['c']}],
  requirements:[{id:'r',name:'Save',featureId:'f',text:'Save the order.'}],
  criteria:[{id:'c',text:'The order persists.',requirementId:'r',targetIds:['service']}],
  cases:[{id:'case',targetId,kind,criterionIds:['c']}],
  runs:[{...scope,id:'run',caseId:'case',at,build:'12',result:'passed',evidenceIds:['capture']}],
  evidence:[{...scope,id:'capture',targetId,kind,build:'12',at}],
  testing:{revision:'a',outcomes:[{stage:'goal',changeId:'change',revision:'a',verdict:'met',
   caseIds:['case'],summary:'The persisted order was retrieved.',at:'2026-12-20T11:05:00Z'}]},
  content:{revision:'a',evidenceState:{capture:'Valid'},
   environmentResults:[{...scope,runId:'run',caseId:'case',required:true,result:'passed'}],
   changePages:{items:[{id:'change',title:'Storage',taskIds:['t'],requirementIds:['r'],
    finalValidation:{checks:[{kind:'ui',applies:false,reason:'API only.'}]}}]}}}
}

test('D10-T10 current API integration can support a recorded goal without a UI or automatic handoff approval',()=>{
 const m=example(),before=structuredClone(m)
 const p=page(m)
 assert.equal(p.summary.passed,1)
 assert.equal(p.goalOutcome.recordedVerdict,'met')
 assert.equal(p.goalOutcome.status,'ready',JSON.stringify(p.goalOutcome.checks))
 assert.equal(p.checks.find(c=>c.kind==='ui').applies,false)
 assert.equal(p.checks.find(c=>c.kind==='integration').state,'Passed')
 assert.equal(p.actions.handoff.params.change,'change')
 assert.equal(p.canSimulate,false)
 assert.deepEqual(m,before)
 delete m.testing.outcomes
 assert.equal(page(m).goalOutcome.status,'unknown')
})

test('D10-T11 stale, missing, conflicting and wrong-environment evidence cannot be certified',()=>{
 for(const edit of [
  m=>{m.evidence[0].environment='elsewhere'},
  m=>{m.evidence[0].kind='manual'},
  m=>{m.evidence[0].targetId='other'},
  m=>{m.evidence[0].revision='older'},
  m=>{m.evidence[0].private=true},
  m=>{m.evidence=[]},
  m=>{m.runs=[]},
  m=>{m.runs[0].changeId='another'},
  m=>{m.runs[0].build='other'},
  m=>{m.content.environmentResults[0].build='another'},
  m=>{m.content.environmentResults[0].environment='staging'},
  m=>{m.content.evidenceState.capture='Stale'},
  m=>{m.content.environmentResults[0].conflictIds=['run','conflicting']}
 ]){
  const m=example()
  edit(m)
  const p=page(m)
  assert.notEqual(p.selected.state,'Passed',String(edit))
  assert.notEqual(p.goalOutcome.status,'ready',String(edit))
 }
})

test('D10-T12 a newer failure overrides prior passing evidence and cannot disappear behind the authored outcome',()=>{
 const m=example()
 m.runs.push({...m.runs[0],id:'later',result:'failed',at:'2026-12-20T11:07:00Z',evidenceIds:[]})
 Object.assign(m.content.environmentResults[0],{runId:'later',result:'failed'})
 const p=page(m)
 assert.equal(p.selected.state,'Failed')
 assert.equal(p.summary.open,1)
 assert.equal(p.assessments[0].prior[0].runId,'run')
 assert.equal(p.goalOutcome.status,'blocked')
})

test('D10-T13 review chronology and revision prevent a verdict from superseding later evidence',()=>{
 for(const edit of [
  m=>{m.testing.outcomes[0].at='2026-12-20T10:00:00Z'},
  m=>{m.testing.outcomes[0].revision='old'},
  m=>{m.testing.outcomes.push({...m.testing.outcomes[0]})},
  m=>{m.testing.outcomes[0].summary='pending'},
  m=>{m.content.phaseReviews=[{milestone:'One',changeId:'change',status:'ready',
   checks:[{code:'phase-integration',status:'ready',at:'2026-12-20T11:02:00Z'}]}]}
 ]){
  const m=example()
  edit(m)
  assert.equal(page(m).goalOutcome.status,'review',String(edit))
 }
})

test('D10-T14 undeclared coverage, deferred inputs and metadata-only cases preserve unknowns',()=>{
 const m=example()
 m.cases[0].targets=[{targetId:'service',device:'Server',environment:'ci'},{targetId:'service',device:'Server',environment:'staging'}]
 let p=page(m)
 assert.deepEqual(p.selected.assessments.map(a=>a.state),['Passed','Not run'])
 assert.equal(p.summary.open,1)
 delete m.runs
 delete m.content.environmentResults
 delete m.evidence
 p=page(m)
 assert.notEqual(p.selected.state,'Passed')
 assert.notEqual(p.goalOutcome.status,'ready')
 m.criteria.push({...m.criteria[0]})
 p=page(m)
 assert.equal(p.summary.partial,true)
 assert.equal(p.summary.passed,null)
 assert.equal(p.selected,null)
})

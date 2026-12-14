import test from 'node:test'
import assert from 'node:assert/strict'
import {validate} from './validate.mjs'
import {changeScope} from './change-scope.mjs'

const when={at:'2026-12-13T11:00:00Z',revision:'r1',environment:'local'}
const doc={id:'DOC-P',path:'changes/CHG-A/01-proposal.md'}
function fixture(){
 const m={
  schemaVersion:1,standardsVersion:1,architectureVersion:1,id:'PRJ-1',capabilities:['web','api','database'],
  features:[{id:'FEAT-A',name:'Borrow'},{id:'FEAT-B',name:'Return'}],
  screens:[{id:'SCR-A',name:'Form',featureIds:['FEAT-A'],actions:[{id:'ACT-A',label:'Go',to:'SCR-B'}]},
   {id:'SCR-B',name:'Receipt',featureIds:['FEAT-B']}],
  services:[{id:'SVC-1',name:'Shared service',source:'server/shared.ts#checkout'}],
  entities:[{id:'DB-1',name:'Records'}],
  endpoints:['A','B'].map(k=>({id:'API-'+k,name:k,featureIds:['FEAT-'+k],serviceId:'SVC-1',entityIds:['DB-1'],
   kind:'api',method:'POST',path:'/'+k,actionIds:k==='A'?['ACT-A']:[]})),
  bindings:[{id:'BIND-A',screenId:'SCR-A',actionId:'ACT-A',source:'src/form.ts#onClick'}],
  tasks:[{id:'TASK-A',name:'Build',status:'Planned',featureIds:['FEAT-A'],depends:['TASK-B'],docId:doc.id},
   {id:'TASK-A2',name:'Later',status:'Planned',featureIds:['FEAT-A']},
   {id:'TASK-B',name:'Other',status:'Planned',featureIds:['FEAT-B']}],
  releases:[{id:'REL-1',name:'Release',taskIds:['TASK-A','TASK-B'],environment:'local',status:'Pending'}],
  cases:['A','B'].map(k=>({id:'TC-'+k,name:k,criterionIds:[],targetId:'API-'+k,expected:'OK'})),
  runs:['A','B'].map(k=>({...when,id:'RUN-'+k,caseId:'TC-'+k,evidenceIds:['EVD-'+k],result:'passed'})),
  evidence:['A','B'].map(k=>({...when,id:'EVD-'+k,targetId:'API-'+k,ref:k+'.log',kind:'unit'})),
  findings:[{id:'FND-A',name:'Repeated request',targetId:'API-A',regressionCaseId:'TC-A',severity:'High',priority:'P1'}],
  events:[{id:'CHG-A',name:'Checkout',at:when.at,affectedIds:['FEAT-A']}]
 }
 return m
}
function inspect(m,ids){
 const inv=validate(m,[doc])
 inv.entries=[{id:'FEAT-A',codeFiles:['src/form.ts','server/shared.ts','domain/loan.ts']},{id:'FEAT-B',codeFiles:['other.ts']}]
 return changeScope(m,inv,ids)
}
test('one feature follows its own implementation and results without crossing shared services, tables, navigation or release',()=>{
 const m=fixture(),original=structuredClone(m)
 const scope=inspect(m,['CHG-A','FEAT-A','FEAT-A'])
 assert.deepEqual(scope.features,['FEAT-A'])
 assert.deepEqual(scope.screens,['SCR-A'])
 assert.deepEqual(scope.bindings,['BIND-A'])
 assert.deepEqual(scope.endpoints,['API-A'])
 assert.deepEqual(scope.entities,['DB-1'])
 assert.deepEqual(scope.services,['SVC-1'])
 assert.deepEqual(scope.tasks,['TASK-A','TASK-A2'])
 assert.deepEqual(scope.releases,['REL-1'])
 assert.deepEqual(scope.cases,['TC-A'])
 assert.deepEqual(scope.runs,['RUN-A'])
 assert.deepEqual(scope.findings,['FND-A'])
 assert.deepEqual(scope.evidence,['EVD-A'])
 assert.deepEqual(scope.domains,['Product','Experience','Engineering','Delivery','Validation'])
 assert.deepEqual(scope.code.sort(),['domain/loan.ts','server/shared.ts','src/form.ts'])
 assert.deepEqual(m,original)
})
test('explicit tasks and document backlinks constrain scope even when their feature has other tasks',()=>{
 const m=fixture()
 assert.deepEqual(inspect(m,['FEAT-A','TASK-A']).tasks,['TASK-A'])
 assert.deepEqual(inspect(m,['FEAT-A',doc.id]).tasks,['TASK-A'])
 const task=inspect(m,['TASK-A'])
 assert.deepEqual(task.features,['FEAT-A'])
 assert.deepEqual(task.tasks,['TASK-A'])
 assert.deepEqual(task.cases,[])
 assert.deepEqual(task.releases,['REL-1'])
})
test('individual API, finding, case and run stay scoped even when another case uses the same target',()=>{
 const m=fixture()
 m.cases.push({id:'TC-C',name:'Other case',criterionIds:[],targetId:'API-A',expected:'OK'})
 m.runs.push({...when,id:'RUN-C',caseId:'TC-C',evidenceIds:[],result:'failed'})
 const api=inspect(m,['API-A'])
 assert.deepEqual(api.cases,['TC-A','TC-C'])
 assert.deepEqual(api.bindings,['BIND-A'])
 for(const id of ['FND-A','TC-A','RUN-A']){
  const scope=inspect(m,[id])
  assert.deepEqual(scope.cases,['TC-A'])
  assert.deepEqual(scope.runs,['RUN-A'])
  assert.deepEqual(scope.evidence,['EVD-A'])
  assert.deepEqual(scope.endpoints,['API-A'])
  assert.deepEqual(scope.tasks,[])
 }
})
test('legacy screens keep direct mappings without fabricated evidence or navigation targets',()=>{
 const m={screens:[{id:'home',name:'Home',source:'ui\\home.js#render',actions:[{label:'Next',to:'next'}]},{id:'next',name:'Next'}]}
 const inv=validate(m)
 const scope=changeScope(m,inv,['home','unknown'])
 assert.deepEqual(scope.screens,['home'])
 assert.deepEqual(scope.domains,['Experience'])
 assert.deepEqual(scope.code,['ui/home.js'])
 assert.deepEqual(scope.evidence,[])
 assert.ok(Object.values(changeScope(m,inv,[])).every(items=>items.length===0))
})

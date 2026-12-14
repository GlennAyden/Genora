import test from 'node:test'
import assert from 'node:assert/strict'
import {operationsModel,recordHref,matches,instructions} from './operations-model.mjs'
import {technical} from './technical.mjs'

const base={serviceId:'S',environmentId:'qa'}
const monitor={...base,id:'M',health:'Degraded',runbook:'Check worker'}
const incident={...base,id:'I',state:'Open',monitorId:'M'}
test('Operations keeps missing inventories unknown and legacy sources untouched',()=>{
 const m={operations:'existing',recovery:{alerts:'alert'}}
 assert.deepEqual(operationsModel(m).metrics.map(x=>x.count),[null,null,null,null])
 assert.deepEqual(operationsModel({...m,monitors:[monitor]}).metrics.map(x=>x.count),[1,1,null,null])
 assert.equal(m.recovery.alerts,'alert')
})
test('Operations prioritizes active unassigned incidents and scopes runbooks by monitor, service and environment',()=>{
 const model=operationsModel({monitors:[monitor],incidents:[{...incident,id:'A',owner:'Alice',environmentId:'prod'},incident,{...incident,serviceId:'other',id:'B',state:'Investigating'}]})
 assert.deepEqual(model.metrics.map(x=>x.count),[1,1,3,0])
 assert.equal(model.attention[0].id,'I')
 assert.equal(model.attention[0].runbook,monitor.runbook)
 assert.ok(model.rows.filter(x=>['A','B'].includes(x.id)).every(x=>!x.runbook))
 assert.deepEqual(model.rows.filter(x=>matches(x,{service:'S',env:'qa',status:'Open',group:'open'})).map(x=>x.id),['I'])
})
test('Operations uses Technical 35 evidence results and separates recovery from verification',()=>{
 const at='2024-06-01T00:00:00Z'
 const m={incidents:[{...incident,at,state:'Recovered',recovery:'Restart',evidenceIds:['E']}],environments:[{id:'qa',name:'QA'}],content:{evidenceState:{E:'Valid'}},evidence:[{id:'E',at,targetId:'I',ref:'report',kind:'manual',environment:'QA'}]}
 for(const env of ['QA','prod']){
  m.evidence[0].environment=env
  m.content.technical=technical(m)
  const model=operationsModel(m)
  assert.deepEqual(model.rows[0].check.matchingEvidence,env==='QA'?['E']:[])
  assert.equal(model.metrics[3].count,env==='QA'?0:1)
 }
})
test('Direct links encode opaque IDs and instructions omit private values and notes',()=>{
 assert.equal(recordHref('a+b &c'),'?view=Operations&op_record=a%2Bb%20%26c')
 const {rows}=operationsModel({incidents:[{...incident,recovery:'private note'}]})
 const prompt=instructions('Plan',rows,rows[0],[])
 assert.match(prompt,/I \/ S \/ qa/)
 assert.doesNotMatch(prompt,/private note/)
})

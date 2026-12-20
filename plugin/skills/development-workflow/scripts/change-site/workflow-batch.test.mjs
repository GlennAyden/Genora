import test from 'node:test'
import assert from 'node:assert/strict'
import {batchEvidence} from './workflow-batch.mjs'
import {evaluate} from './evaluation.mjs'

const time=minute=>'2025-01-01T00:'+String(minute).padStart(2,'0')+':00Z'
function fixture(){
 const m={schemaVersion:1,tasks:[{id:'T',status:'Done',featureIds:['F']}],targets:[
  {id:'WEB',platform:'web'},{id:'APP',platform:'android'}
 ],cases:[
  {id:'API',kind:'api',targetId:'T',criterionIds:[],targets:[
   {targetId:'WEB',device:'mobile',environment:'qa'},
   {targetId:'APP',device:'mobile',environment:'qa'}
  ]},
  {id:'UNIT',kind:'unit',targetId:'F',criterionIds:[],environments:['local']}
 ],testing:{revision:'r2',batches:[]},evidence:[],runs:[]}
 const inv={owned:new Map(),nodes:new Map(m.cases.map(item=>[item.id,{item}])),fingerprints:{T:'t',F:'f'}}
 function add(id,start,which=['WEB','APP','UNIT']){
  const batch={id,completedAt:time(start),taskIds:['T'],runIds:[],revision:'r2'}
  for(const [i,platform] of which.entries()){
   const test=m.cases[platform==='UNIT'?1:0]
   const scope=platform==='UNIT'?{environment:'local'}:{platformId:platform,device:'mobile',environment:'qa'}
   const meta={...scope,at:time(start+i+1),revision:'r2'}
   const proof={...meta,id:'E-'+id+platform,kind:test.kind,targetId:test.targetId,fingerprint:inv.fingerprints[test.targetId]}
   m.evidence.push(proof)
   inv.nodes.set(proof.id,{item:proof})
   const run={...meta,id:'R-'+id+platform,caseId:test.id,result:'passed',evidenceIds:[proof.id]}
   m.runs.push(run)
   batch.runIds.push(run.id)
  }
  m.testing.batches.push(batch)
  return batch
 }
 const first=add('B1',1)
 function report(scope={}){
  const {runIssues,...data}=evaluate(m,inv)
  m.content={...data,testing:{runIssues,caseInfo:{UNIT:{featureIds:['F']}},matrix:[
   {featureId:'F',kind:'api',required:true,caseIds:['API']}
  ]}}
  return batchEvidence(m,inv,{taskIds:['T'],caseIds:['UNIT'],featureIds:['F'],...scope})
 }
 return {m,inv,first,report,add}
}

test('batch review covers explicit task runs and every required environment after the cutoff',()=>{
 const {m,first,report}=fixture()
 assert.equal(report().status,'ready')
 assert.deepEqual(report().batchIds,['B1'])
 const id=first.runIds.splice(1,1)[0]
 assert.match(report().message,/omits a required target/)
 first.runIds.push(id)
 m.runs[1].at=first.completedAt
 assert.equal(report().status,'blocked')
 m.runs[1].at=time(10)
 m.runs[1].revision='r1'
 assert.equal(report().status,'blocked')
 m.runs[1].revision='r2'
 m.testing.revision='r3'
 assert.equal(report().status,'review')
})

test('a repair needs the complete batch including prior passes, independent of storage order',()=>{
 const {m,add,report}=fixture()
 m.runs[1].result='failed'
 assert.equal(report().status,'blocked')
 add('B2',10,['APP'])
 assert.equal(report().status,'review')
 add('B3',20)
 m.testing.batches.reverse()
 const final=report()
 assert.equal(final.status,'ready')
 assert.deepEqual(final.batchIds,['B3'])
 assert.equal(m.runs[1].result,'failed')
 assert.equal(m.testing.batches.length,3)
})

test('untracked later results, absent files and evidence on an old revision cannot prove a batch',()=>{
 const {m,inv,report,add}=fixture()
 inv.owned.set(m.evidence[0].id,[['ref',null]])
 assert.equal(report().status,'review')
 inv.owned.clear()
 m.evidence[1].fingerprint='outdated'
 assert.equal(report().status,'review')
 m.evidence[1].fingerprint='t'
 add('B2',10)
 m.testing.batches.pop()
 assert.equal(report().status,'review')
 m.runs.at(-1).result='blocked'
 assert.equal(report().status,'blocked')
})

test('a batch from another change cannot cover a task by name, even with matching evidence',()=>{
 const {m,report,first}=fixture()
 assert.equal(report({changeId:'C'}).status,'ready')
 first.changeId='OLD'
 assert.equal(report({changeId:'C'}).status,'review')
 first.changeId='C'
 assert.equal(report({changeId:'C'}).status,'ready')
 m.tasks.push({id:'T2',status:'Done',featureIds:['F']})
 assert.equal(report({taskIds:['T','T2']}).status,'review')
 m.tasks[1].status='Cancelled'
 assert.equal(report({taskIds:['T2']}).status,'not applicable')
 first.runIds.push('MISSING')
 assert.equal(report().status,'review')
})

test('preserve and classify unavailable, undeclared and custom historical batches without execution',()=>{
 const {m,report}=fixture()
 delete m.testing.batches
 assert.equal(report().status,'unknown')
 for(const old of [{custom:true},['legacy'],[null],[{taskIds:['T'],completedAt:'yesterday'}]]){
  const copy=structuredClone(old)
  m.testing.batches=old
  assert.equal(report().status,'review')
  assert.deepEqual(old,copy)
 }
 assert.equal(batchEvidence({},{}).status,'not applicable')
})

test('reviewed aliases resolve to one package and cannot lend evidence to another change',()=>{
 const {first,report}=fixture()
 const changeId='CHG-001-login'
 const scope={changeId,aliases:['CHG-001','EVT-001']}
 for(const name of [changeId,'CHG-001','EVT-001','chg-001-login']){
  first.changeId=name
  assert.equal(report(scope).status,'ready',name)
 }
 first.changeId='CHG-0012-login'
 assert.equal(report(scope).status,'review')
})

test('35-09 old unit proof cannot certify a later repair',()=>{
 const {m,add,report}=fixture()
 m.runs[2].result='failed'
 const repair=add('B2',10)
 const latest=m.evidence.at(-1),at=latest.at
 for(const previous of [time(1),repair.completedAt]){
  latest.at=previous
  assert.match(report().message,/fresh batch evidence/)
 }
 latest.at=at
 assert.equal(report().status,'ready')
})

test('35-14 scoped evidence must match target, environment, revision and device',()=>{
 const {m,report}=fixture()
 const artifact=m.evidence[0]
 for(const field of ['environment','targetId','revision','device','platformId']){
  const valid=artifact[field]
  delete artifact[field]
  assert.notEqual(report().status,'ready','missing '+field)
  artifact[field]='other'
  assert.notEqual(report().status,'ready',field)
  artifact[field]=valid
 }
 artifact.platformId=m.evidence[1].platformId
 assert.notEqual(report().status,'ready','evidence belongs to another registered platform')
 artifact.platformId='WEB'
 assert.equal(report().status,'ready')
})

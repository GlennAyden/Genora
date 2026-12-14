import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluate} from './evaluation.mjs'
import {validateTargetEvidence,missingTargetTests} from './target-evidence.mjs'

const feature={id:'FEAT-001',name:'Reservation'}
const web={targetId:'TGT-W',device:'Mobile',environment:'staging'}
const android={...web,targetId:'TGT-A'}
const tablet={...android,device:'Tablet'}
const local={...android,environment:'local'}
function model(){
 return {
  standardsVersion:1,architectureVersion:1,features:[feature],
  targets:[{id:'TGT-W',name:'Website',platform:'web'},{id:'TGT-A',name:'Android',platform:'android'}],
  implementations:[{id:'IMPL-W',featureId:feature.id,platformId:'TGT-W'},{id:'IMPL-A',featureId:feature.id,platformId:'TGT-A'}],
  requirements:[{id:'REQ-1',featureId:feature.id}],criteria:[{id:'AC-1',requirementId:'REQ-1'}],
  cases:[{id:'TC-1',criterionIds:['AC-1'],targetId:feature.id,targets:[web,android],kind:'unit',
   reproduction:'Double submission',testCommand:'node --test',testFile:'tests/reservation.test.js'}],
  runs:[],evidence:[],findings:[]
 }
}
function run(m,t,result='passed',caseId='TC-1'){
 const n=m.runs.length
 const common={platformId:t.targetId,device:t.device,environment:t.environment,revision:'r1',at:'2026-12-13T10:0'+n+':00Z'}
 const e={...common,id:'EVD-'+n,targetId:feature.id,kind:'unit',captureKind:'runner',fingerprint:'v1'}
 m.evidence.push(e)
 m.runs.push({...common,id:'RUN-'+n,caseId,result,evidenceIds:[e.id]})
}
function check(m){
 const nodes=new Map()
 for(const [type,rows] of Object.entries(m))if(Array.isArray(rows))for(const item of rows)nodes.set(item.id,{type,item})
 validateTargetEvidence(m,nodes)
 const inv={nodes,owned:new Map([['TC-1',[['testFile','hash']]]]),warnings:[],fingerprints:{[feature.id]:'v1'}}
 const report=evaluate(m,inv)
 return {...report,gaps:missingTargetTests(m,inv,feature)}
}
test('one feature requires every declared device and environment on both web and native',()=>{
 const m=model()
 m.cases[0].targets.push(tablet,local)
 run(m,web);run(m,android,'failed');run(m,tablet);run(m,local)
 const x=check(m)
 assert.deepEqual(x.environmentResults.map(s=>s.result),['passed','failed','passed','passed'])
 assert.deepEqual(x.verifiedCriteria,[])
 assert.deepEqual(x.gaps,['Pengujian target Android · TGT-A'])
 run(m,android)
 assert.deepEqual(check(m).verifiedCriteria,['AC-1'])
 assert.deepEqual(check(m).gaps,[])
})
test('separate cases cover different implementations without making web proof native',()=>{
 const m=model()
 m.cases[0].targets=[web]
 run(m,web)
 assert.deepEqual(check(m).gaps,['Pengujian target Android · TGT-A'])
 m.cases.push({...m.cases[0],id:'TC-2',targets:[android]})
 assert.equal(check(m).environmentResults.at(-1).result,'untested')
 run(m,android,'passed','TC-2')
 assert.deepEqual(check(m).gaps,[])
})
test('no mixing environments, duplicated target triples, undeclared runs or borrowed evidence',()=>{
 const m=model()
 m.cases[0].environments=['staging']
 assert.throws(()=>check(m),/environments/)
 delete m.cases[0].environments
 m.cases[0].targets.push({...android})
 assert.throws(()=>check(m),/ganda/)
 m.cases[0].targets.pop()
 run(m,tablet)
 assert.throws(()=>check(m),/tidak terdaftar/)
 m.runs[0].device='Mobile'
 assert.throws(()=>check(m),/cakupan bukti/)
 m.evidence[0].device='Mobile'
 m.evidence[0].platformId='TGT-W'
 assert.throws(()=>check(m),/cakupan bukti/)
})
test('platform-bound cases cannot bypass scope or claim a browser capture on native',()=>{
 const m=model()
 m.cases[0].targetId='IMPL-A'
 assert.throws(()=>check(m),/berbeda dari sasaran/)
 delete m.cases[0].targets
 assert.throws(()=>check(m),/tentukan targets/)
 m.cases[0].targets=[android]
 run(m,android)
 Object.assign(m.evidence[0],{targetId:'IMPL-A',captureKind:'browser'})
 assert.throws(()=>check(m),/asal tangkapan/)
 delete m.evidence[0].captureKind
 m.evidence[0].kind='visual'
 assert.throws(()=>check(m),/captureKind/)
})
test('a regression with changed native proof stays open despite a newer web pass',()=>{
 const m=model()
 m.findings.push({id:'FND-1',targetId:feature.id,platformId:'TGT-A',device:'Mobile',state:'Resolved',regressionCaseId:'TC-1'})
 run(m,android);run(m,web)
 assert.equal(check(m).findings[0].state,'Resolved')
 m.evidence[0].fingerprint='old'
 const failed=check(m).findings[0]
 assert.equal(failed.state,'Open')
 assert.ok(failed.regression.missing.some(x=>x.includes('TGT-A · Mobile · staging')))
 m.findings[0].device='Tablet'
 assert.throws(()=>check(m),/kasus regresi/)
})
test('an Android finding cannot attach a web test as standalone evidence',()=>{
 const m=model()
 run(m,web)
 m.findings.push({id:'FND-1',targetId:feature.id,platformId:'TGT-A',evidenceIds:['EVD-0']})
 assert.throws(()=>check(m),/lampiran bukti/)
})
test('legacy tests keep their old environment-only result shape and optional rows',()=>{
 const m=model()
 delete m.targets
 delete m.implementations
 delete m.cases[0].targets
 m.cases[0].environments=['staging']
 run(m,web);run(m,local,'failed')
 const x=check(m)
 assert.deepEqual(x.gaps,[])
 assert.deepEqual(x.environmentResults[0],{caseId:'TC-1',environment:'staging',runId:'RUN-0',result:'passed',required:true})
 assert.equal(x.environmentResults[1].required,false)
 assert.deepEqual(x.verifiedCriteria,['AC-1'])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {validate,schema} from './validate.mjs'
import {policy} from './standard-process.mjs'
import {derive} from './derive.mjs'
import {standards} from './standard-library.mjs'
const record={id:'FEAT-001',name:'Read',users:'Student',problem:'Missing note',outcome:'Visible',scope:'One',decision:'Approved',contract:'Read',dependencies:'None',documentation:'Product',residualRisk:'None'}
const criterion={id:'AC-001',requirementId:'REQ-001',text:'Visible'}
const tc={id:'TC-001',name:'Read',targetId:record.id,criterionIds:[criterion.id],kind:'integration',expected:'Visible',environments:['local','staging']}
const base={schemaVersion:1,standardsVersion:1,id:'PRJ-1',capabilities:['api'],screens:[],features:[record],requirements:[{id:'REQ-001',featureId:record.id,text:'Read'}],criteria:[criterion],cases:[tc]}
function example(){
 const m=structuredClone(base)
 m.evidence=[];m.runs=[]
 for(const [i,environment] of tc.environments.entries()){
  const common={revision:'rev',environment,at:'2026-12-13T10:00:00Z'}
  const id='EVD-'+i
  m.evidence.push({...common,id,targetId:record.id,ref:'test.log',kind:'integration',fingerprint:'known'})
  m.runs.push({...common,id:'RUN-'+i,caseId:tc.id,result:'passed',evidenceIds:[id]})
 }
 m.features[0].evidenceIds=['EVD-0']
 return m
}
function compile(m){
 const inv={...validate(m),fingerprints:{[record.id]:'known'},owned:new Map()}
 return derive(m,inv).content
}
test('single rules catalog and owner per code table',()=>{
 const all=standards()
 assert.equal(all.length,12)
 assert.equal(new Set(all.map(t=>t.title)).size,12)
 const fields=all.flatMap(s=>Object.keys(s.values))
 assert.equal(new Set(fields).size,fields.length)
 const rules=policy(schema)
 for(const section in rules.sections)assert.ok(fields.includes(section)&&rules[section])
 for(const d of ['$defs'])for(const field of [schema[d].findings.properties.severity,schema[d].findings.properties.priority,schema[d].evidenceKind])
  assert.equal(field.enum.length,field['x-labels'].length)
})
test('complete and draft readiness',()=>{
 assert.equal(compile(example()).features[0].readiness.done,true)
 const m=example()
 delete m.features[0].problem
 assert.ok(compile(m).features[0].readiness.before.includes('Masalah'))
})
test('newer local result cannot hide failed staging',()=>{
 const m=example()
 m.runs[1].result='failed';m.runs[0].at='2026-12-14T10:00:00Z'
 const c=compile(m)
 assert.deepEqual(c.verifiedCriteria,[])
 assert.equal(c.environmentResults.length,2)
 assert.equal(c.features[0].readiness.done,false)
})
test('untested required environment stays distinct from optional',()=>{
 const m=example()
 m.runs.pop()
 assert.equal(compile(m).environmentResults.at(-1).result,'untested')
 m.cases[0].environments=['local']
 assert.deepEqual(compile(m).verifiedCriteria,['AC-001'])
})
test('incorrect proof kind, missing reviewer and expiry',()=>{
 const m=example()
 m.evidence[0].kind='visual'
 assert.equal(compile(m).environmentResults[0].result,'unverified')
 m.evidence[0].kind='manual'
 assert.equal(compile(m).evidenceState['EVD-0'],'Missing')
 Object.assign(m.evidence[0],{kind:'integration',at:'2001-01-01T00:00:00Z',expiresAt:'2002-01-01T00:00:00Z'})
 assert.equal(compile(m).evidenceState['EVD-0'],'Outdated')
})
test('severity and priority independent, gate blocks on explicit open finding',()=>{
 const m=example()
 m.findings=[{id:'FND-001',targetId:'AC-001',name:'Regression',severity:'Low',priority:'P0',blocking:true}]
 assert.equal(compile(m).features[0].readiness.done,false)
 m.findings[0].state='Resolved'
 assert.throws(()=>compile(m),/alasan/)
 m.findings[0].reason='Tested'
 assert.equal(compile(m).features[0].readiness.done,true)
 m.findings[0].priority='Low'
 assert.throws(()=>compile(m),/priority/)
})
test('API and non-HTTP job, filters by service type',()=>{
 const m=example()
 m.endpoints=[{id:'JOB-001',name:'Nightly',kind:'job',trigger:'nightly'},{id:'API-001',name:'Graph',kind:'graphql',operation:'query catalog'}]
 assert.deepEqual(compile(m).warnings,[])
 m.endpoints[1].kind='api'
 assert.ok(compile(m).warnings.some(w=>w.includes('method')))
})
test('SQL model references real entities and columns',()=>{
 const m=example()
 m.entities=[{id:'DB-001',name:'Table',columns:[{name:'id',type:'integer'}],primaryKey:['id']},{id:'DB-002',name:'Rows',columns:[{name:'key',type:'integer',references:'DB-001.id'}]}]
 assert.ok(validate(m).links.some(l=>l.field==='foreignKey'))
 m.entities[1].columns[0].references='DB-001.absent'
 assert.throws(()=>compile(m),/foreign key/)
})
test('typed tokens, missing expected state and component token references',()=>{
 const m=example()
 m.screens=[{id:'SCR-001',name:'Read',expectedStates:['Offline'],views:[{id:'VIEW-001',device:'Mobile',state:'Default',width:390,height:844}]}]
 m.tokens={base:{type:'spacing',value:8,unit:'px'}}
 m.components=[{id:'CMP-001',name:'Nav',tokenNames:['base']}]
 assert.ok(compile(m).warnings.some(x=>x.includes('Offline')))
 m.components[0].tokenNames=['absent']
 assert.throws(()=>compile(m),/token/)
})
test('old alias retained at input, invalid deployment code fails only in opt-in mode',()=>{
 const m=example()
 m.tasks=[{id:'TASK-001',name:'Build',status:'To do'}]
 compile(m)
 assert.equal(m.tasks[0].status,'Planned')
 m.releases=[{id:'REL-001',environment:'local',status:'Unknown',name:'dev'}]
 assert.throws(()=>compile(m),/deployment/)
 delete m.standardsVersion
 assert.doesNotThrow(()=>compile(m))
})

test('35-12 lifecycle checks do not allow jumping from proposed to released',()=>{
 const m=example()
 m.features[0].lifecycle='Proposed'
 m.events=[{id:'CHG-001',name:'Stage',at:'2026-01-01T00:00:00Z',affectedIds:[record.id],
  fromStage:'Proposed',toStage:'Released',reason:'Review'}]
 assert.throws(()=>validate(m),/transisi/)
 m.events[0].toStage='Defined'
 assert.equal(validate(m).stages.get(record.id),'Defined')
 assert.equal(m.features[0].lifecycle,'Proposed')
})

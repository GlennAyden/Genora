import test from 'node:test'
import assert from 'node:assert/strict'
import {designCompliance} from './workflow-design.mjs'

const hash='e'.repeat(64),when='2026-01-02T12:00:00Z'
const screen=()=>({
 id:'SCR-1',featureIds:['F'],explorationId:'EXP',designStatus:'Approved',layers:['Form'],
 approval:{workflow:'hybrid',explorationId:'EXP',at:when,optionId:'A',reason:'Clear form'},
 expectedStates:['Default'],views:[{id:'V',device:'Mobile',state:'Default',design:'design.png',designRevision:hash}],
 codePrototype:{revision:'r1',visualAt:when,approval:{at:'2026-01-03T12:00:00Z'}}
})
const other={id:'SCR-2',featureIds:['F'],explorationId:'EXP',options:[{id:'A'},{id:'B'},{id:'C'}]}
const project=(...screens)=>({schemaVersion:1,capabilities:['web'],screens})
const inventory=(state='approved',design=hash)=>({
 rules:{status:{design:['Draft','In Review','Approved','Rejected']},statusAliases:{design:{Accepted:'Approved'}}},
 prototypes:new Map([['SCR-1',{prototypeState:state}]]),
 owned:new Map([['V',[['design',design]]]])
})
const statuses=(...args)=>designCompliance(...args).map(row=>row.status)
const none=['not applicable','not applicable']

test('non-visual work and ordinary revisions do not create an exploration requirement',()=>{
 assert.deepEqual(statuses({schemaVersion:1,capabilities:['api','database']},{}),none)
 const plain={id:'SCR-1',featureIds:['F'],layers:['Title'],views:[{state:'Default',actual:'capture.png'}]}
 assert.deepEqual(statuses(project(plain),{},{scale:'substantial'}),none)
 assert.deepEqual(statuses(project({...plain,views:[{design:'old.png'}]}),{},{scale:'small'}),none)
 assert.deepEqual(statuses(project(other),{},{changeId:'BACKEND',featureIds:['F'],screenIds:[]}),none)
 assert.deepEqual(statuses(project(other),{},{featureIds:['OTHER']}),none)
 assert.deepEqual(statuses(project(other),{},{featureIds:['F'],scale:'small'}),['blocked','not applicable'])
})

test('screen selection is scoped separately from feature, implementation, event and group',()=>{
 const m=project({...screen(),designStatus:'Accepted'},other)
 m.implementations=[{featureId:'NATIVE',screenIds:['SCR-1']}]
 m.content={changePages:{items:[{id:'C',scope:{screens:['SCR-1']}}]}}
 const inv=inventory()
 assert.deepEqual(statuses(m,inv,{screenIds:['SCR-1'],featureIds:['F']}),['ready','ready'])
 assert.deepEqual(statuses(m,inv,{featureIds:['NATIVE']}),['ready','ready'])
 assert.deepEqual(statuses(m,inv,{changeId:'C'}),['ready','ready'])
 assert.deepEqual(designCompliance(m,inv,{featureIds:['F']})[0].ids,['SCR-2'])
 m.events=[{id:'E',affectedIds:['V']}]
 inv.nodes=new Map([['V',{type:'views',parent:'SCR-1'}]])
 assert.deepEqual(statuses(m,inv,{changeId:'E'}),['ready','ready'])
 assert.deepEqual(statuses(m,inv,{screenIds:['missing']}),['unknown','not applicable'])
})

test('an approved direction alone cannot approve a prototype, implementation or stale revision',()=>{
 const s=screen(),m=project(s)
 s.prototypeState='approved'
 for(const state of ['review','missing','stale'])assert.deepEqual(statuses(m,inventory(state)),['ready','blocked'])
 const checks=designCompliance(m,inventory())
 assert.deepEqual(checks.map(r=>r.code),['visual-approval','prototype-approval'])
 assert.deepEqual(checks.map(r=>r.status),['ready','ready'])
 assert.ok(checks.every(r=>r.message&&r.action))
 delete s.codePrototype
 assert.deepEqual(statuses(m,inventory()),['ready','blocked'])
 delete s.approval.workflow
 assert.deepEqual(statuses(m,inventory()),['ready','not applicable'])
})

test('asset drift, incomplete state or layer coverage, and legacy evidence stay distinct',()=>{
 const s=screen(),m=project(s)
 assert.deepEqual(statuses(m,inventory('approved',null)),['blocked','blocked'])
 assert.deepEqual(statuses(m,inventory('approved','a'.repeat(64))),['blocked','blocked'])
 s.expectedStates.push('Empty')
 assert.equal(statuses(m,inventory())[0],'review')
 s.expectedStates.pop()
 delete s.layers
 assert.equal(statuses(m,inventory())[0],'review')
 s.approval.explorationId='OTHER'
 assert.equal(statuses(m,inventory())[0],'blocked')
 const legacy={screens:[{id:'OLD',designStatus:'Approved',views:[{design:'legacy.png'}]}]}
 assert.deepEqual(statuses(legacy,{}),['unknown','not applicable'])
})

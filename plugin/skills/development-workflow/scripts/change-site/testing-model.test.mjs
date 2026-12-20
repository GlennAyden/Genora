import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {init,project} from './project.mjs'
import {inventory} from './inventory.mjs'
import {derive} from './derive.mjs'
import {changePages} from './change-pages.mjs'

function setup(t){
 const base=mkdtempSync(join(tmpdir(),'genora-testing-'))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 const root=join(base,'.room')
 init(root,'Library',['api'])
 mkdirSync(join(base,'tests'))
 writeFileSync(join(base,'tests/pay.test.ts'),'// fixture')
 writeFileSync(join(base,'tests/orphan.test.ts'),'// unlinked test')
 const input=project(root)
 const data={
  features:[{id:'FEAT-1',name:'Pay'},{id:'FEAT-2',name:'Cart'}],
  requirements:[{id:'REQ-1',featureId:'FEAT-1',text:'Once'}],
  criteria:[{id:'AC-1',requirementId:'REQ-1',text:'Exactly once'}],
  services:[{id:'SVC-1',name:'Order',source:'src/modules/order.ts#submit'}],
  endpoints:[{id:'API-1',name:'Pay',kind:'api',method:'POST',path:'/pay',featureIds:['FEAT-1'],serviceId:'SVC-1'}],
  cases:[{id:'TC-1',kind:'unit',name:'Retry',criterionIds:['AC-1'],relatedIds:['SVC-1'],targetId:'API-1',expected:'One order',testFile:'tests/pay.test.ts',testCommand:'npm test',reproduction:'Double click'},
   {id:'TC-2',kind:'unit',name:'Cart',targetId:'FEAT-2',criterionIds:[],expected:'Empty cart'}],
  findings:[{id:'BUG-1',targetId:'API-1',name:'Duplicate',severity:'High',priority:'P1',regressionCaseId:'TC-1',fix:'Use request ID'}],
  testing:{revision:'r1',needs:[
   {featureId:'FEAT-1',kind:'unit',state:'required',criterionIds:['AC-1']},
   {featureId:'FEAT-1',kind:'api',state:'not-created',reason:'Confirmed'},
   {featureId:'FEAT-1',kind:'e2e',state:'not-applicable',reason:'No client'},
   {featureId:'FEAT-1',kind:'integration',state:'required'}
  ]}
 }
 function load(fields={}){
  const m=structuredClone({...input.render(),...data,...fields})
  const inv=inventory(input,m)
  derive(m,inv)
  return {m,inv,root,...m.content}
 }
 return {base,root,load,data}
}
test('feature kinds count one regression once and separate unknown, not built, not mapped, unrun and NA',t=>{
 const {load}=setup(t)
 const {testing,features}=load()
 const rows=testing.matrix.filter(x=>x.featureId==='FEAT-1')
 const state=kind=>rows.find(x=>x.kind===kind).status
 assert.equal(state('unit'),'Belum dijalankan')
 assert.equal(state('integration'),'Pemetaan belum lengkap')
 assert.equal(state('database'),'Belum diketahui')
 assert.equal(state('api'),'Belum dibuat')
 assert.equal(state('e2e'),'Tidak berlaku')
 assert.deepEqual(rows.flatMap(x=>x.caseIds),['TC-1'])
 assert.equal(testing.caseInfo['TC-1'].regression,true)
 assert.deepEqual(testing.caseInfo['TC-1'].sources,['src/modules/order.ts#submit'])
 assert.ok(testing.files.some(x=>x.found&&!x.caseIds.length))
 const blocks=features[0].readiness.after.filter(x=>x.startsWith('Pengujian wajib'))
 assert.equal(blocks.length,3)
 assert.ok(!features[1].readiness.after.some(x=>x.startsWith('Pengujian wajib')))
})
test('evidence issues do not erase history and a new revision requires rerun',t=>{
 const {root,load,data}=setup(t)
 const targetId='API-1'
 writeFileSync(join(root,'runner.log'),'OK')
 const fingerprint=load().fingerprints[targetId]
 const common={environment:'local',at:'2026-12-13T10:00:00Z',revision:'r1'}
 const evidence=[{id:'EVD-1',kind:'unit',ref:'runner.log',targetId,fingerprint,...common}]
 const runs=[{id:'RUN-1',caseId:'TC-1',result:'failed',evidenceIds:[],...common,at:'2026-12-12T10:00:00Z'},
  {id:'RUN-2',caseId:'TC-1',result:'passed',evidenceIds:['EVD-1'],...common}]
 const before=load({runs,evidence})
 assert.equal(before.testing.caseInfo['TC-1'].status,'Lulus')
 const after=load({runs,evidence,testing:{...data.testing,revision:'r2'}})
 assert.equal(after.testing.caseInfo['TC-1'].status,'Perlu diuji ulang')
 assert.equal(after.m.runs.length,2)
 assert.ok(after.testing.runIssues['RUN-2'][0].includes('r2'))
 assert.equal(load({runs,evidence:[{...evidence[0],kind:'api'}]}).environmentResults[0].result,'unverified')
 assert.equal(load({runs,evidence:[{...evidence[0],ref:'absent.log'}]}).evidenceState['EVD-1'],'Missing')
})
test('a change can be scoped by relative path alone without including unrelated cases',t=>{
 const {load}=setup(t)
 const {m,inv,root}=load({events:[{id:'CHG-1',name:'Order',at:'2026-12-13T01:00:00Z',affectedIds:[],changedFiles:['src/modules/order.ts']}]})
 m.docs=[]
 const [g]=changePages(m,[],root,{inv,sections:()=>[]}).items
 assert.deepEqual(g.scope.cases,['TC-1'])
 assert.deepEqual(g.testImpact.findingIds,['BUG-1'])
 assert.match(g.testImpact.items[0].reason,/order\.ts/)
 assert.ok(g.scope.code.includes('src/modules/order.ts'))
})
test('invalid policies and broken references are rejected instead of manufacturing a gap',t=>{
 const {data,load}=setup(t)
 assert.throws(()=>load({testing:{needs:[...data.testing.needs,data.testing.needs[0]]}}),/ganda/)
 assert.throws(()=>load({cases:[{...data.cases[0],relatedIds:['MISSING']}]}),/relatedIds/)
 assert.throws(()=>load({testing:{needs:[{...data.testing.needs[0],featureId:'FEAT-2'}]}}),/luar fitur/)
})
test('legacy input remains unscanned, unmigrated and free of inferred test results',t=>{
 const {base}=setup(t)
 const root=join(base,'legacy')
 mkdirSync(root)
 writeFileSync(join(root,'studio.json'),JSON.stringify({title:'old',screens:[{id:'login',name:'Login',tests:['Manual check']}]}))
 const p=project(root),m=p.render()
 const {testing}=derive(m,inventory(p,m)).content
 assert.deepEqual(testing.files,[])
 assert.deepEqual(testing.matrix,[])
 assert.ok(testing.limits.some(x=>x.includes('belum diketahui')))
 assert.equal(m.schemaVersion,undefined)
})

test('35-14 reasons are mandatory for exemptions and not-created policies',t=>{
 const {load,data}=setup(t)
 for(const state of ['required','not-created','not-applicable']){
  const rule={...data.testing.needs[0],state}
  const inspect=changes=>load({testing:{needs:[{...rule,...changes}]}})
  if(state==='required')assert.doesNotThrow(()=>inspect({}))
  else assert.throws(()=>inspect({}),/alasan/)
  for(const reason of ['','   '])assert.throws(()=>inspect({reason}),/kosong/)
  assert.doesNotThrow(()=>inspect({reason:'Reviewed with owner'}))
 }
})

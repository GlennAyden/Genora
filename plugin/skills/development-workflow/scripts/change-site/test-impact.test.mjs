import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {validate} from './validate.mjs'
import {init,project} from './project.mjs'
import {inventory} from './inventory.mjs'
import {evaluate} from './evaluation.mjs'
import {testImpact,dependencyFiles} from './test-impact.mjs'

const cases=x=>x.items.map(y=>y.caseId).sort()
const tc=(id,targetId)=>({id,name:id,kind:'unit',targetId,expected:'OK',criterionIds:[]})
function pair(){
 const features=['A','B'].map(k=>({id:'FEAT-'+k,name:k}))
 return {
  schemaVersion:1,standardsVersion:1,architectureVersion:1,id:'PRJ-1',capabilities:['api','web'],
  features,screens:[],services:[{id:'SVC-1',name:'Shared',source:'src/modules/shared.ts#apply'}],
  endpoints:['A','B'].map(k=>({id:'API-'+k,name:k,kind:'api',method:'POST',path:'/'+k,featureIds:['FEAT-'+k],serviceId:'SVC-1'})),
  cases:[tc('TC-A','API-A'),tc('TC-B','API-B'),tc('TC-Z','FEAT-A')],
  findings:[{id:'FND-1',name:'Duplicate',severity:'High',priority:'P1',targetId:'API-A',regressionCaseId:'TC-A'}],
  events:[{id:'CHG-1',name:'Shared',at:'2026-12-13T10:00:00Z',affectedIds:['SVC-1']}]
 }
}

test('event and shared contract fan out to consumers, one endpoint does not implicate its sibling',()=>{
 const m=pair(),original=structuredClone(m)
 const inv=validate(m)
 for(const result of [testImpact(m,inv,['CHG-1']),testImpact(m,inv,[],['src\\modules\\shared.ts'])]){
  assert.deepEqual(cases(result),['TC-A','TC-B','TC-Z'])
  assert.deepEqual(result.featureIds.sort(),['FEAT-A','FEAT-B'])
  assert.deepEqual(result.findingIds,['FND-1'])
  assert.match(result.items[0].reason,/FND-1.*SVC-1.*API-A.*TC-A/)
 }
 assert.deepEqual(cases(testImpact(m,inv,['API-A'])),['TC-A','TC-Z'])
 assert.deepEqual(cases(testImpact(m,inv,['FND-1'])),['TC-A'])
 assert.deepEqual(cases(testImpact(m,inv,['TC-B'])),['TC-B'])
 assert.deepEqual(m,original)
})
test('explicit related targets and criteria reach tests without following shared release or navigation',()=>{
 const m=pair()
 m.requirements=[{id:'REQ-1',featureId:'FEAT-A',text:'Request'}]
 m.criteria=[{id:'AC-1',requirementId:'REQ-1',text:'Only one'}]
 m.cases[2].criterionIds=['AC-1']
 m.cases[2].relatedIds=['API-B']
 const inv=validate(m)
 assert.deepEqual(cases(testImpact(m,inv,['AC-1'])),['TC-Z'])
 assert.deepEqual(cases(testImpact(m,inv,['API-B'])),['TC-B','TC-Z'])
})
test('legacy and unknown roots report mapping limits without inventing case counts',()=>{
 const m={screens:[{id:'home',name:'Home',source:'src/home.js'}]}
 const result=testImpact(m,validate(m),['unmapped'],['src/home.js','src/other.ts'])
 assert.deepEqual(result.items,[])
 assert.deepEqual(result.ids,['home'])
 assert.ok(result.limits.some(x=>x.includes('src/other.ts')))
 assert.ok(result.limits.some(x=>x.includes('unmapped')))
 assert.ok(result.limits.some(x=>x.includes('manual')))
})

test('relative imports and test imports change fingerprints transitively and reopen a prior regression',t=>{
 const dir=mkdtempSync(join(tmpdir(),'genora-import-impact-')),root=join(dir,'.room')
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 init(root,'Demo',['web'])
 const put=(name,body)=>{
  const f=join(dir,name)
  mkdirSync(dirname(f),{recursive:true})
  writeFileSync(f,body)
 }
 const leaf='src/shared/util.ts',barrel='src/shared/index.ts',owner='src/features/form.ts',testFile='tests/form.test.ts'
 put(leaf,'export const n=1')
 put(barrel,"import './util.js'")
 put(owner,"import '../shared'")
 put(testFile,"import '../src/features/form'")
 put('.room/result.log','passed')
 const input=project(root)
 const m={...input.render(),features:[{id:'FEAT-1',name:'Form'}],screens:[{id:'SCR-1',name:'Form',source:owner,featureIds:['FEAT-1']}],
  services:[{id:'SVC-1',name:'Utils',source:leaf},{id:'SVC-2',name:'Shared',source:barrel}],
  cases:[{...tc('TC-1','SCR-1'),testFile,testCommand:'node --test',reproduction:'Click twice'}],
  findings:[{id:'FND-1',name:'Double',targetId:'SCR-1',severity:'High',priority:'P1',state:'Resolved',reason:'Guard',regressionCaseId:'TC-1'}]}
 const inv=inventory(input,m)
 assert.deepEqual(dependencyFiles(inv.architecture,owner),[barrel,leaf])
 assert.deepEqual(dependencyFiles(inv.architecture,testFile),[owner,barrel,leaf])
 const result=testImpact(m,inv,[],[leaf])
 assert.deepEqual(cases(result),['TC-1'])
 assert.ok(result.paths.includes(owner)&&result.paths.includes(testFile))
 assert.match(result.items[0].reason,/util\.ts.*form\.ts/)
 const scope={at:'2026-12-13T10:00:00Z',environment:'local',revision:'rev1'}
 m.evidence=[{...scope,id:'EVD-1',targetId:'SCR-1',kind:'unit',ref:'result.log',fingerprint:inv.fingerprints['SCR-1']}]
 m.runs=[{...scope,id:'RUN-1',caseId:'TC-1',result:'passed',evidenceIds:['EVD-1']}]
 assert.equal(evaluate(m,inventory(input,m)).findings[0].state,'Resolved')
 put(leaf,'export const n=2')
 const changed=inventory(input,m)
 assert.notEqual(changed.fingerprints['SCR-1'],inv.fingerprints['SCR-1'])
 assert.equal(evaluate(m,changed).findings[0].state,'Open')
})
test('cycles terminate, distinct imports yield one dependency per path and no self-hash',()=>{
 const architecture={dependencies:[{from:'a.ts',to:'b.ts'},{from:'b.ts',to:'a.ts'},{from:'a.ts',to:'b.ts'}]}
 assert.deepEqual(dependencyFiles(architecture,'a.ts'),['b.ts'])
})

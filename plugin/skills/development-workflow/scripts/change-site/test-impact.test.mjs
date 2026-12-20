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
function journeys(){
 const action=(id,to)=>({id,label:id,to})
 const base=pair()
 return {...base,
  requirements:[{id:'REQ-B',featureId:'FEAT-B',text:'Resume'}],
  criteria:[{id:'AC-B',requirementId:'REQ-B',text:'Keep the current session'}],
  screens:[
   {id:'SCR-HOME',name:'Home',featureIds:['FEAT-A'],actions:[
    action('ACT-SHORT','SCR-DETAIL'),action('ACT-OPEN','SCR-LIST'),action('ACT-OTHER','SCR-DETAIL')]},
   {id:'SCR-LIST',name:'Sessions',featureIds:['FEAT-B'],actions:[action('ACT-RESUME','SCR-DETAIL')]},
   {id:'SCR-DETAIL',name:'Session',actions:[action('ACT-DIALOG','SCR-DETAIL'),action('ACT-END','SCR-END')]},
   {id:'SCR-END',name:'Close'}
  ],
  flows:[{id:'FLOW-A',name:'Resume',startId:'SCR-HOME',actionIds:['ACT-OPEN','ACT-RESUME','ACT-DIALOG','ACT-END']}],
  cases:[
   {...tc('TC-RESUME','SCR-LIST'),criterionIds:['AC-B'],relatedIds:['SCR-DETAIL','SCR-HOME']},
   tc('TC-HOME','SCR-HOME'),tc('TC-LIST','SCR-LIST'),tc('TC-DETAIL','SCR-DETAIL'),tc('TC-END','SCR-END'),
   {...tc('TC-OTHER','SCR-HOME'),relatedIds:['SCR-DETAIL','ACT-OTHER']},
   {...tc('TC-DISTANT','SCR-HOME'),relatedIds:['SCR-END']}
  ],
  findings:[],events:[{...base.events[0],affectedIds:['ACT-SHORT']}]
 }
}
test('action and flow retests require both screens of a step, even when both are secondary case references',()=>{
 const m=journeys(),original=structuredClone(m),inv=validate(m)
 for(const id of ['ACT-SHORT','ACT-RESUME','FLOW-A','CHG-1']){
  const result=testImpact(m,inv,[id])
  assert.deepEqual(cases(result),['TC-RESUME'])
  assert.equal(result.items[0].indirect,true)
  assert.ok(result.items[0].reason.includes(id))
  assert.match(result.items[0].reason,/Kandidat tidak langsung.*ACT-(SHORT|RESUME).*SCR-(HOME|LIST) → SCR-DETAIL.*AC-B.*TC-RESUME/)
  assert.ok(result.featureIds.includes('FEAT-B'))
  assert.ok(result.limits.some(x=>/pasangan layar/i.test(x)))
  assert.ok(!result.ids.includes('ACT-OTHER')&&!result.ids.includes('SCR-DETAIL'))
 }
 for(const id of ['ACT-DIALOG','ACT-END'])assert.deepEqual(cases(testImpact(m,inv,[id])),[])
 assert.deepEqual(cases(testImpact(m,inv,['SCR-LIST'])),['TC-LIST','TC-RESUME'])
 assert.deepEqual(m,original)
})
test('an indirect candidate retains its regression link without adding other cases on the bug target',()=>{
 const m=journeys()
 m.findings=[{id:'FND-B',name:'Expired session',severity:'High',priority:'P1',targetId:'SCR-LIST',regressionCaseId:'TC-RESUME'}]
 const result=testImpact(m,validate(m),['ACT-SHORT'])
 assert.deepEqual(cases(result),['TC-RESUME'])
 assert.deepEqual(result.findingIds,['FND-B'])
 assert.match(result.items[0].reason,/Regresi FND-B.*Kandidat tidak langsung/)
})
test('a selected flow follows explicit step mappings without crossing over to another flow sharing a step',()=>{
 const m=journeys()
 m.flows.push({id:'FLOW-B',name:'Another flow',startId:'SCR-LIST',actionIds:['ACT-RESUME']})
 m.cases.push(tc('TC-FLOW','FLOW-B'))
 m.cases[0].relatedIds.push('ACT-RESUME')
 const inv=validate(m)
 const selected=testImpact(m,inv,['FLOW-A'])
 assert.deepEqual(selected.items,[{caseId:'TC-RESUME',reason:'FLOW-A → ACT-RESUME → TC-RESUME'}])
 assert.deepEqual(cases(testImpact(m,inv,['ACT-RESUME'])),['TC-FLOW','TC-RESUME'])
 assert.deepEqual(cases(testImpact(m,inv,['ACT-SHORT'])),[])
})
test('a screen pair on another device or platform does not imply action coverage',()=>{
 const m=journeys()
 m.targets=[{id:'TGT-A',name:'Phone',platform:'android',technology:'Kotlin'},
  {id:'TGT-B',name:'Tablet',platform:'ios',technology:'Swift'}]
 for(const s of m.screens)Object.assign(s,{platformId:'TGT-A',navigationKind:'screen'})
 m.screens[0].views=[{id:'VIEW-M',device:'Mobile',state:'Default'}]
 m.screens[0].actions[0].device='Mobile'
 const target=(targetId,device)=>({targetId,device,environment:'local'})
 m.cases=[target('TGT-A','Mobile'),target('TGT-A','Tablet'),target('TGT-B','Mobile')].map((row,i)=>({
  ...tc('TC-'+i,'AC-B'),relatedIds:['SCR-HOME','SCR-DETAIL'],targets:[row]}))
 assert.deepEqual(cases(testImpact(m,validate(m),['ACT-SHORT'])),['TC-0'])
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

test('document paths reuse the registry ID, including a legacy source and a room-relative anchor',()=>{
 const m=pair()
 m.features[0].docId='DOC-A'
 const inv=validate(m,[{id:'DOC-A',path:'product.md'}])
 const expected=testImpact(m,inv,['DOC-A'])
 assert.ok(expected.items.length)
 for(const path of ['product.md','.room/product.md','./.room\\product.md#section','PRODUCT.md']){
  const result=testImpact(m,inv,[],[path])
  assert.deepEqual({...result,paths:[]},expected)
  assert.equal(result.paths.length,1)
 }
 const legacy={screens:[]}
 const old=validate(legacy,[{id:'DOC-B',path:'system/01-brief.md'}])
 assert.deepEqual(testImpact(legacy,old,[],['system\\01-brief.md']).ids,['DOC-B'])
})
test('document paths neither escape their root nor silently pick a case-folded collision',()=>{
 const m=pair(),inv=validate(m,[{id:'DOC-A',path:'product.md'},{id:'DOC-B',path:'Product.md'}])
 const ambiguous=testImpact(m,inv,[],['PRODUCT.md'])
 assert.equal(ambiguous.ids.length,0)
 assert.ok(ambiguous.limits.some(x=>/ambigu.*DOC-A.*DOC-B/.test(x)))
 const unsafe=testImpact(m,inv,[],['../product.md','.room/../product.md','/product.md','D:\\product.md'])
 assert.deepEqual(unsafe.ids,[])
 assert.ok(unsafe.limits.length)
 assert.deepEqual(testImpact(m,inv,[],['.room/Product.md']).ids,['DOC-B'])
})

test('Markdown impact follows owned definitions, never a sibling file or a neighboring screen by ID',()=>{
 const m=pair()
 m.screens=['A','B','C'].map(k=>({id:'SCR-'+k,name:k,featureIds:['FEAT-A']}))
 m.cases=[tc('TC-1','SCR-A'),tc('TC-2','SCR-B'),tc('TC-3','SCR-C'),{...tc('TC-4','SCR-C'),relatedIds:['SCR-A']}]
 m.findings=[]
 const inv=validate(m,[{id:'DOC-X',path:'experience.md'},{id:'DOC-Y',path:'old/experience.md'}])
 inv.entries=m.screens.map(({id})=>({id,source:id==='SCR-C'?'old/experience.md':'experience.md'}))
 const byId=testImpact(m,inv,['DOC-X'])
 assert.deepEqual(cases(byId),['TC-1','TC-2','TC-4'])
 assert.deepEqual(cases(testImpact(m,inv,[],['.room/experience.md'])),cases(byId))
 assert.deepEqual(cases(testImpact(m,inv,[],['old/experience.md'])),['TC-3','TC-4'])
 assert.deepEqual(cases(testImpact(m,inv,['SCR-A'])),['TC-1','TC-4'])
 assert.deepEqual(cases(testImpact(m,inv,['SCR-B'])),['TC-2'])
 assert.deepEqual(cases(testImpact(m,inv,[],['../experience.md'])),[])
})
test('a shared task does not turn its other owner into a feature dependency',()=>{
 const m=pair()
 m.tasks=[{id:'TASK-1',name:'Review',status:'Planned',featureIds:['FEAT-A','FEAT-B']}]
 const inv=validate(m)
 const single=testImpact(m,inv,['FEAT-A'])
 assert.deepEqual(single.featureIds,['FEAT-A'])
 assert.deepEqual(single.contextFeatureIds,['FEAT-B'])
 assert.deepEqual(cases(single),['TC-A','TC-Z'])
 assert.deepEqual(testImpact(m,inv,['TASK-1']).featureIds.sort(),['FEAT-A','FEAT-B'])
 m.features[1].dependsOn=['FEAT-A']
 const consumer=testImpact(m,validate(m),['FEAT-A'])
 assert.deepEqual(consumer.featureIds.sort(),['FEAT-A','FEAT-B'])
 assert.deepEqual(cases(consumer),['TC-A','TC-B','TC-Z'])
 assert.equal(consumer.contextFeatureIds,undefined)
})
test('the platform definition in INDEX reaches its own case environments only',()=>{
 const m=pair()
 m.targets=[{id:'TGT-A',name:'Phone',platform:'android',technology:'Kotlin'},
  {id:'TGT-B',name:'Tablet',platform:'ios',technology:'Swift'}]
 m.cases=m.cases.slice(0,2)
 for(const [i,c] of m.cases.entries())c.targets=[{targetId:m.targets[i].id,device:'Mobile',environment:'local'}]
 const inv=validate(m,[{id:'DOC-INDEX',path:'INDEX.md'},{id:'DOC-OTHER',path:'other.md'}])
 inv.entries=[{id:'TGT-A',source:'INDEX.md'},{id:'TGT-B',source:'other.md'}]
 const selected=testImpact(m,inv,[],['.room/INDEX.md'])
 assert.deepEqual(cases(selected),['TC-A'])
 assert.deepEqual(cases(selected),cases(testImpact(m,inv,['TGT-A'])))
 assert.deepEqual(cases(testImpact(m,inv,['DOC-OTHER'])),['TC-B'])
})

import {queryImpact} from './code-impact.mjs'
import {codeIndex} from './code-index.mjs'
test('service symbol reaches both contract consumers and the previous defect via the recorded binding',()=>{
 const m=pair(),inv=validate(m)
 const scan={syntax:{symbols:[{id:'SYM-1',name:'apply',path:'src/modules/shared.ts',kind:'function'}]}}
 const index=codeIndex(scan,undefined,m)
 const impact=queryImpact(index,scan,index.nodes[0],{m,inv})
 assert.deepEqual(impact.plan.cases.map(c=>c.caseId).sort(),['TC-A','TC-B','TC-Z'])
 assert.deepEqual(impact.plan.risks.map(r=>r.findingId),['FND-1'])
 assert.ok(impact.plan.cases.every(c=>c.reason))
})

test('a selected caller suite recommends its case and prior bug without sibling expansion',()=>{
 const m=pair()
 m.cases[0].testFile='tests/a.test.ts'
 m.cases[1].testFile='tests/b.test.ts'
 const inv=validate(m)
 const scan={tests:[{path:'tests/a.test.ts'},{path:'tests/b.test.ts'}],syntax:{
  symbols:[['x','common.ts'],['y','common.ts'],['u','tests/a.test.ts'],['v','tests/b.test.ts']].map(([id,path])=>({id,path,name:id,kind:'function'})),
  calls:[{from:'u',to:'x'},{from:'v',to:'y'}]}}
 const index=codeIndex(scan)
 const impact=queryImpact(index,scan,index.nodes[0],{m,inv})
 assert.ok(impact.plan.cases.some(c=>c.caseId==='TC-A'))
 assert.ok(!impact.plan.cases.some(c=>c.caseId==='TC-B'))
 assert.ok(impact.plan.risks.some(r=>r.findingId==='FND-1'))
})

test('a feature suggestion remains a candidate and cannot promote a sibling operation',()=>{
 const m=pair(),inv=validate(m)
 const scan={features:[{id:'FEAT-A',name:'A',endpointIds:['API-A']}],tests:[{path:'spec.ts',featureIds:['FEAT-A'],basis:'candidate'}],
  flow:{nodes:[{id:'API-A',kind:'api',label:'A'}],edges:[]}}
 const index=codeIndex(scan)
 const result=queryImpact(index,scan,index.nodes[0],{m,inv})
 assert.equal(result.suites[0].reason,'Unconfirmed feature')
 assert.ok(!result.plan.cases.some(r=>r.caseId==='TC-B'))
})

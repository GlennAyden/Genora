import test from 'node:test'
import assert from 'node:assert/strict'
import {featureRouteScope,runtimeScope,scopedRows} from './route-scope.mjs'

const params=id=>new URLSearchParams({feature:id})
const features=['F1','F2'].map((id,i)=>({id,name:id,taskIds:['T'+i],endpointIds:['A'+i],screens:['S'+i],criteria:[]}))
function model(){
 return {tasks:[{id:'T0'},{id:'T1'}],content:{
  features,passports:{F1:{scope:{cases:['C1'],evidence:['E1'],screens:['S0','S3'],endpoints:['A0'],services:['B1']}}},
  testing:{matrix:[{featureId:'F1',caseIds:['C1','C3']},{featureId:'F2',caseIds:['C2']}],
   impact:{items:[{caseId:'C3'},{caseId:'C2'}]}},
  findings:[{id:'N1',regressionCaseId:'C3'},{id:'N2',regressionCaseId:'C2'}]
 }}
}
test('the feature URL scopes tests, findings, tasks and integrations to passport and matrix IDs',()=>{
 const m=model(),before=structuredClone(m)
 const filter=featureRouteScope(m,params('F1'))
 assert.deepEqual(filter.scope.cases,['C1','C3'])
 assert.deepEqual(filter.scope.findings,['N1'])
 assert.deepEqual(filter.scope.evidence,['E1'])
 assert.deepEqual(filter.testImpact.items,[{caseId:'C3'}])
 assert.deepEqual(filter.scope.screens,['S0','S3'])
 assert.deepEqual(filter.scope.endpoints,['A0'])
 assert.deepEqual(filter.scope.services,['B1'])
 assert.deepEqual(scopedRows(m.tasks,filter,'tasks'),[{id:'T0'}])
 assert.deepEqual(m,before)
})
test('legacy routes show all data unless scoped and unknown features do not widen the scope',()=>{
 const m=model()
 delete m.content.passports
 const unfiltered=featureRouteScope(m,new URLSearchParams())
 assert.equal(unfiltered,null)
 assert.equal(scopedRows(m.tasks,unfiltered,'tasks'),m.tasks)
 const filter=featureRouteScope(m,params('F2'))
 assert.deepEqual(filter.scope.cases,['C2'])
 assert.deepEqual(filter.scope.screens,['S1'])
 const missing=featureRouteScope(m,params('missing'))
 assert.equal(missing.missing,true)
 assert.deepEqual(scopedRows(m.tasks,missing,'tasks'),[])
})
test('technical point 32 scopes runtime results by exact platform ID, including history',()=>{
 const m={targets:[{id:'W',name:'Web'},{id:'A',name:'Android'},{id:'X'}],
  runs:[{id:'R1',platformId:'W'},{id:'R2',platformId:'W'},{id:'R3',platformId:'A'}]}
 const group={point:32,items:m.runs.map(r=>({id:r.id,message:'Android and Web'}))}
 assert.deepEqual(runtimeScope(m,group,'W').items,group.items.slice(0,2))
 assert.deepEqual(runtimeScope(m,group,'A').items,group.items.slice(2))
 assert.deepEqual(runtimeScope(m,group,'X').items,[])
 assert.equal(runtimeScope(m,group,'missing').missing,true)
 assert.equal(runtimeScope(m,group,null),null)
 assert.equal(runtimeScope(m,{...group,point:31},'W'),null)
})

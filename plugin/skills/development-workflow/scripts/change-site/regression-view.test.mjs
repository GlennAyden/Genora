import test from 'node:test'
import assert from 'node:assert/strict'
import {scopedRetests,retestQueue,directedPaths,scopedDiff} from './regression-view.mjs'

const chain=(from,to)=>({id:to,rootId:from,steps:[{from,to,field:'targetId'}]})

test('a feature selection cannot inherit project risks, chains, documents or readiness',()=>{
 const impact={items:[{caseId:'LOCAL'},{caseId:'OTHER'}],chains:[chain('F','LOCAL'),chain('X','OTHER'),chain('X','LOCAL')],
  limits:['X outside the feature'],regression:{status:'ready',risks:[{findingId:'OLD'}]}}
 const m={schemaVersion:1,cases:[{id:'LOCAL',targetId:'F',environments:['qa']}],
  content:{testing:{impact,caseInfo:{LOCAL:{featureIds:['F']}}},documents:[{id:'DX',path:'outside.md'}],
   registry:{entries:[{id:'X',source:'outside.md'}]}}}
 const filter={id:'F',scope:{cases:['LOCAL']},testImpact:impact}
 const scoped=scopedRetests(m,filter)
 assert.deepEqual(scoped.chains,[chain('F','LOCAL')])
 assert.deepEqual(scoped.items,[{caseId:'LOCAL'}])
 assert.equal(scoped.regression.status,'review')
 assert.deepEqual(scoped.regression.documents,[])
 assert.deepEqual(scoped.regression.risks,[])
 assert.ok(!JSON.stringify(scoped).includes('outside'))
 assert.equal(scopedRetests(m,{...filter,kind:'screen'}).regression,undefined)
 assert.equal(scopedRetests(m,{...filter,testImpact:null}),null)
})

test('merge plan order into the existing queue and keep legacy cases available once',()=>{
 const old={items:[{caseId:'B'},{caseId:'A',indirect:true},{caseId:'C'},{caseId:'C'}]}
 assert.deepEqual(retestQueue(old,new Map()).map(x=>x.caseId),['B','A','C'])
 const items=retestQueue({...old,regression:{cases:[{caseId:'A',priority:1},{caseId:'B',priority:2}]}},new Map())
 assert.deepEqual(items.map(x=>x.caseId),['A','B','C'])
 assert.equal(items[0].indirect,true)
 assert.equal(items[0].priority,1)
})

test('filter only recorded directed paths and compare only affected IDs against an actual baseline',()=>{
 const impact={ids:['OP'],chains:[chain('OP','A'),chain('B','C'),{id:'OP',rootId:'OP',steps:[]}]}
 assert.deepEqual(directedPaths(impact,'op'),[chain('OP','A')])
 assert.deepEqual(directedPaths(impact,'C'),[chain('B','C')])
 assert.deepEqual(directedPaths(impact,'missing'),[])
 const m={content:{registry:{delta:{semantic:[{id:'OP',field:'path'},{id:'X'}]}}}}
 assert.deepEqual(scopedDiff(m,impact),[])
 m.content.registry.previous='earlier'
 assert.deepEqual(scopedDiff(m,impact),[{id:'OP',field:'path'}])
})

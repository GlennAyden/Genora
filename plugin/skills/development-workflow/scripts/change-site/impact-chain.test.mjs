import test from 'node:test'
import assert from 'node:assert/strict'
import {validate} from './validate.mjs'
import {testImpact} from './test-impact.mjs'

const check=(id,targetId)=>({id,name:id,kind:'unit',expected:'OK',targetId,criterionIds:[]})
const chain=(impact,id)=>impact.chains.find(x=>x.id===id)
const route=(impact,id)=>chain(impact,id)?.steps.map(s=>s.to)
function fixture(){
 const m={schemaVersion:1,standardsVersion:1,architectureVersion:1,id:'P',capabilities:['api','web','database'],
  features:[{id:'F',name:'Form',docId:'DOC-F'},{id:'OTHER',name:'Other'}],
  entities:[{id:'DB',name:'people',source:'db/model.sql'}],
  services:[{id:'SVC',name:'Read service'}],
  endpoints:[
   {id:'READ',name:'Read',kind:'api',method:'GET',path:'/read',executionPath:[
    {kind:'query',label:'Load',entityId:'DB',action:'read'},
    {kind:'service',label:'Resolve',serviceId:'SVC'}]},
   {id:'HTTP',name:'Display',kind:'api',method:'GET',path:'/show',source:'api/show.ts',executionPath:[
    {kind:'service',label:'Read',operationId:'READ'}]},
   {id:'OTHER-API',name:'Other action',kind:'api',method:'GET',path:'/other',
    entityIds:['DB'],actionIds:['OTHER-ACTION'],featureIds:['OTHER']}
  ],
  screens:[{id:'UI',name:'Form',featureIds:['F'],actions:[
   {id:'DISPLAY',label:'Display',to:'UI',endpointId:'HTTP'},
   {id:'OTHER-ACTION',label:'Other',to:'UI'}]}],
  bindings:[{id:'BIND',source:'ui/button.ts',screenId:'UI',actionId:'DISPLAY'}],
  tasks:[{id:'TASK',name:'Check form',featureIds:['F'],status:'Planned'}],
  cases:[check('TC-UI','UI'),check('TC-F','F'),check('TC-REG','BIND'),check('TC-SIBLING','OTHER-ACTION'),check('TC-OTHER','OTHER-API')],
  findings:[{id:'BUG',name:'Duplicate',severity:'High',priority:'P1',targetId:'BIND',regressionCaseId:'TC-REG'}]}
 const inv=validate(m,[{id:'DOC-F',path:'product.md'},{id:'DOC-E',path:'engineering.md'}])
 inv.entries=[{id:'HTTP',source:'engineering.md',code:'api/show.ts'}]
 return {m,inv}
}

test('a column-specific operation filter preserves callers, parent UI, business and regression evidence without sibling expansion',()=>{
 const {m,inv}=fixture(),before=structuredClone(m)
 const result=testImpact(m,inv,['DB'],[],{selectedOperations:['READ']})
 assert.deepEqual(result.items.map(x=>x.caseId),['TC-REG','TC-F','TC-UI'])
 assert.deepEqual(result.findingIds,['BUG'])
 assert.deepEqual(result.featureIds,['F'])
 assert.deepEqual(route(result,'TC-REG'),['READ','HTTP','DISPLAY','BIND','TC-REG'])
 assert.deepEqual(route(result,'TASK'),['READ','HTTP','DISPLAY','UI','F','TASK'])
 assert.deepEqual(route(result,'DOC-F'),['READ','HTTP','DISPLAY','UI','F','DOC-F'])
 assert.deepEqual(route(result,'DOC-E'),['READ','HTTP','DOC-E'])
 assert.deepEqual(route(result,'api/show.ts'),['READ','HTTP','api/show.ts'])
 assert.deepEqual(chain(result,'UI').steps.map(x=>x.field),['executionPath.entityId','executionPath.operationId','endpointId','actions'])
 assert.equal(chain(result,'TC-REG').rootId,'DB')
 assert.equal(chain(result,'OTHER-API'),undefined)
 assert.equal(chain(result,'OTHER-ACTION'),undefined)
 assert.deepEqual(m,before)
 assert.ok(testImpact(m,inv,['DB']).items.some(x=>x.caseId==='TC-OTHER'))
 assert.deepEqual(testImpact(m,inv,['DB'],[],{selectedOperations:[]}).items,[])
})
test('an execution step service and a binding endpoint reach the screen and implementation without forwarding to another endpoint',()=>{
 const {m}=fixture()
 delete m.screens[0].actions[0].endpointId
 m.bindings[0].endpointId='HTTP'
 const inv=validate(m,[{id:'DOC-F',path:'product.md'}])
 inv.nodes.set('IMPL',{type:'implementations',item:{id:'IMPL',featureId:'F',screenIds:['UI']}})
 inv.links.push({from:'IMPL',to:'UI',field:'screenIds'})
 const impact=testImpact(m,inv,['SVC'])
 assert.deepEqual(route(impact,'IMPL'),['READ','HTTP','BIND','UI','IMPL'])
 assert.equal(chain(impact,'READ').steps[0].field,'executionPath.serviceId')
 assert.ok(!impact.ids.includes('OTHER-API'))
 assert.ok(!impact.ids.includes('OTHER-ACTION'))
})
test('source paths and transitive imports retain one ordered witness through cycles',()=>{
 const {m,inv}=fixture()
 inv.architecture={dependencies:[{from:'api/show.ts',to:'shared.ts'},{from:'shared.ts',to:'api/show.ts'}]}
 const impact=testImpact(m,inv,[],['shared.ts'])
 assert.equal(chain(impact,'DISPLAY').rootId,'shared.ts')
 assert.deepEqual(route(impact,'DISPLAY'),['api/show.ts','HTTP','DISPLAY'])
 assert.equal(chain(impact,'DISPLAY').steps[0].field,'imports')
 assert.equal(impact.chains.length,new Set(impact.chains.map(x=>x.id)).size)
})
test('bounded chains never fabricate a root when a cycle crosses the depth budget',()=>{
 const nodes=new Map(),links=[]
 for(let i=0;i<70;i++){
  const id='A'+i
  nodes.set(id,{type:'endpoints',item:{id}})
  links.push({from:id,to:'A'+((i+69)%70),field:'executionPath.operationId'})
 }
 const impact=testImpact({},{nodes,links},['A0'])
 assert.equal(impact.ids.length,70)
 assert.equal(chain(impact,'A63').rootId,'A0')
 assert.equal(chain(impact,'A65'),undefined)
 assert.ok(impact.limits.some(x=>x.includes('64 steps')))
})

test('an observed query adds an undocumented consumer without rewriting recorded relationships',()=>{
 const m={screens:[],cases:[check('TC','OP')],endpoints:[{id:'OP'}],entities:[{id:'TABLE'}]}
 const nodes=new Map([['OP',{type:'endpoints',item:m.endpoints[0]}],['TABLE',{type:'entities',item:m.entities[0]}],['TC',{type:'cases',item:m.cases[0]}]])
 const links=[{from:'TC',to:'OP',field:'targetId'}]
 const impact=testImpact(m,{nodes,links},['TABLE'],[],{queries:[{operationId:'OP',entityId:'TABLE',confidence:'observed'}]})
 assert.equal(chain(impact,'OP').steps[0].field,'observedQuery')
 assert.equal(impact.items[0].caseId,'TC')
 assert.equal(links.length,1)
})

test('a changed service reaches both platform consumers through their actions, never a name-only match',()=>{
 const {m}=fixture()
 m.screens.push({id:'PHONE',name:'Form',featureIds:['F'],actions:[{id:'TAP',label:'Tap',to:'PHONE',endpointId:'HTTP'}]},
  {id:'THIRD',name:'Form',featureIds:['OTHER']})
 for(const id of ['PHONE','THIRD'])m.cases.push(check('TC-'+id,id))
 m.capabilities.push('mobile')
 m.targets=[]
 m.implementations=[]
 for(const [platform,screen,technology] of [['web','UI','React'],['android','PHONE','Kotlin'],['ios','THIRD','SwiftUI']]){
  const platformId='T-'+platform
  m.targets.push({id:platformId,platform,name:platform,technology,root:'apps/'+platform,reason:'Separate client'})
  Object.assign(m.screens.find(x=>x.id===screen),{platformId,navigationKind:platform==='web'?'route':'screen'})
  for(const c of m.cases.filter(c=>c.targetId===screen||screen==='UI'&&c.targetId==='OTHER-ACTION'))
   c.targets=[{targetId:platformId,device:platform==='web'?'Desktop':'Mobile',environment:'test'}]
  m.implementations.push({id:'I-'+platform,name:platform,platformId,featureId:screen==='THIRD'?'OTHER':'F',screenIds:[screen]})
 }
 const inv=validate(m,[{id:'DOC-F',path:'product.md'}])
 const result=testImpact(m,inv,['SVC'])
 for(const id of ['I-web','I-android'])assert.ok(result.ids.includes(id),id)
 for(const id of ['TC-UI','TC-PHONE'])assert.ok(result.items.some(t=>t.caseId===id),id)
 assert.ok(!result.ids.includes('I-ios')&&!result.items.some(t=>t.caseId==='TC-THIRD'))
 assert.ok(!result.featureIds.includes('OTHER'))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {simulate} from './simulation.mjs'
test('read-only simulation stops cycles, finds consuming targets, regression and failing gate',()=>{
 const m={endpoints:[{id:'API',path:'/loans'}],content:{
 registry:{entries:['API','X','Y','F','T'].map((id,i)=>({id,type:['endpoints','implementations','services','features','targets'][i]})),
 links:[['X','API','endpointIds'],['X','T','platformId'],['Y','X','serviceId'],['API','Y','serviceId']].map(([from,to,field])=>({from,to,field}))},
 testing:{caseInfo:{TC:{featureIds:['F'],regression:true,status:'Gagal'}},matrix:[]},
 features:[{id:'F',criteria:[],screens:[],endpointIds:['API'],taskIds:[]}],findings:[{targetId:'API',id:'BUG',regressionCaseId:'TC'}]}}
 const before=JSON.stringify(m)
 const general=simulate(m,{id:'API',action:'change',field:'',value:''})
 assert.match(general.assumption,/No attribute specified/)
 assert.doesNotMatch(general.assumption,/from ""/)
 assert.ok(general.limits.some(x=>x.includes('unknown')))
 assert.equal(general.limits.some(x=>x.includes('matches the current')),false)
 for(const action of ['add','remove','change']){
  const result=simulate(m,{id:'API',action,field:'path',value:'/v2'})
  assert.equal(result.chain.length,3)
  assert.ok(result.chain.some(x=>x.depth===2&&x.id==='T'))
  assert.equal(result.breaking.length,action==='add'?0:1)
  assert.equal(result.tests[0].id,'TC')
  assert.ok(result.risks[0].includes('BUG'))
  assert.equal(result.gates[0].ready,false)
 }
 assert.equal(JSON.stringify(m),before)
})

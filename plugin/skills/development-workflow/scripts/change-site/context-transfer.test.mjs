import test from 'node:test'
import assert from 'node:assert/strict'
import {featureHandoff} from './project-handoff.mjs'
import {tokens} from './context-lib.mjs'
function setup(){
 const entries=[
  ['F','features',{name:'Loan'}],
  ['DEC','decisions',{name:'Quantity',status:'Accepted',rationale:'Only one loan per book',alternatives:[{name:'Retry',reason:'Duplicate records'}],affectedIds:['F']}],
  ['TASK','tasks',{name:'Finish',status:'To do'}],
  ['BUG','findings',{name:'Duplicate',regressionCaseId:'TC',reason:'Previous missing constraint'}],
  ['TC','cases',{name:'Regression',testFile:'tests/loan.mjs',testCommand:'node --test tests/loan.mjs',expected:'No duplicate'}],
  ['NOTE','lessons',{name:'Unique',findingId:'BUG',lesson:'Avoid duplicate writes'}],
  ['PRIVATE','services',{name:'Authorization: do-not-export',source:'.env'}],
  ['L','features',{name:'Unrelated material'}]
 ].map(([id,type,record])=>({id,type,item:{...record,id}}))
 const nodes=new Map(entries.map(x=>[x.id,x]))
 const scope={features:['F'],tasks:['TASK'],findings:['BUG'],services:['PRIVATE']}
 const m={decisions:[nodes.get('DEC').item],lessons:[nodes.get('NOTE').item],tasks:[nodes.get('TASK').item],content:{passports:{F:{scope}}}}
 const inv={entries:entries.map(x=>({...x,name:x.item.name})),nodes,links:[],revision:'v1'}
 return {m,inv}
}
test('feature handoff includes regression, rejected alternative and remaining work, suppresses private fields',()=>{
 const {m,inv}=setup()
 const packet=featureHandoff(m,inv,{id:'F',goal:'fix',since:'v0'})
 const body=JSON.stringify(packet)
 assert.ok(packet.stale)
 assert.equal(packet.openTasks,1)
 assert.equal(packet.usedTokens,tokens(body))
 assert.match(body,/Duplicate records/)
 assert.match(body,/Avoid duplicate writes/)
 assert.match(body,/tests\/loan.mjs/)
 assert.doesNotMatch(body,/do-not-export|\.env|Unrelated material/)
 assert.equal(featureHandoff(m,inv,{id:'F',since:'v1'}).stale,false)
 assert.throws(()=>featureHandoff(m,inv,{id:'F',budget:16}),/budget/)
})
test('bounded handoff preserves the selected owner and reports dropped records',()=>{
 const {m,inv}=setup()
 const ids=m.content.passports.F.scope.tasks
 for(let i=0;i<120;i++){
  const id='MORE-'+i,row={id,type:'tasks',name:id,item:{id,name:id}}
  ids.push(id);inv.entries.push(row);inv.nodes.set(id,row)
 }
 const result=featureHandoff(m,inv,{id:'F',budget:384})
 assert.equal(result.records[0].id,'F')
 assert.ok(result.omitted>0)
 assert.ok(tokens(JSON.stringify(result))<=384)
})

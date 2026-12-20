import assert from 'node:assert/strict'
import test from 'node:test'
import {index,monitorIncidents,recoveryScope,serviceGraph} from './workspace-operations-scope.mjs'

const monitor={id:'M',platformId:'web',environmentId:'lab',feedback:null,serviceId:'svc'}
const incident={...monitor,id:'I',monitorId:'M',releaseIds:['R']}
test('Operations monitor details keep incidents within service, monitor, target and environment',()=>{
 const rows=[incident,...[{platformId:'other'},{serviceId:'other'},{environmentId:'other'},{monitorId:'other'}].map(x=>({...incident,...x}))]
 assert.deepEqual(monitorIncidents(rows,monitor),[incident])
 assert.deepEqual(monitorIncidents(rows,{...monitor,environmentId:null}),[])
})
test('Operations recovery requires an explicit release association and a compatible scope',()=>{
 const environments=[{id:'lab',name:'Lab',platformId:'web'}]
 const r={id:'R',platformId:'web',environment:'Lab'}
 const scope=(items,state={},i=incident)=>recoveryScope({data:{releases:{items}},d:{environments},env:index(environments),state},i)
 assert.equal(scope([r]).selected,r)
 for(const variant of [{id:'other'},{platformId:'other'},{environment:'other'},{identityIssue:true}]){
  assert.equal(scope([{...r,...variant}]).selected,null)
 }
 assert.equal(scope([r,r]).selected,null)
 assert.equal(scope([r],{release:'other'}).selected,null)
 assert.equal(scope([r],{target:'other'}).selected,null)
 const manual=scope([r],{release:'R'},{...incident,releaseIds:[]})
 assert.equal(manual.selected,null)
 assert.deepEqual(manual.candidates,[r])
})
test('Service map requires an explicit service or endpoint link to the displayed table',()=>{
 const services=[{id:'svc'}],table={kind:'table',id:'db'}
 const graph={nodes:[table],edges:[],endpoints:[{serviceId:'svc',entityIds:['db']}]}
 assert.equal(serviceGraph(graph,services).table,table)
 assert.equal(serviceGraph({...graph,endpoints:[]},services).table,undefined)
})

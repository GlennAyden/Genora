import test from 'node:test'
import assert from 'node:assert/strict'
import {registryBatch,readRegistry,registryFocus,registryURL,simulationTarget,matchesMemory} from './registry-tools.mjs'

test('preserve registry scope, filter and initial row through related records without relaying unrelated inputs',()=>{
 const list=new URLSearchParams({view:'Relationships',point:'02',rg_limit:'120',rg_kind:'services',rg_q:'A & B+1',explore_q:'registry',private:'ignore'})
 const initial=new URLSearchParams(registryURL(list,'A & B+1','A & B+1'))
 const linked=new URLSearchParams(registryURL(initial,'test/id'))
 assert.equal(linked.get('id'),'test/id')
 assert.equal(linked.get('rg_point'),'02')
 assert.equal(linked.has('point'),false)
 const restored=new URLSearchParams(registryURL(linked))
 assert.equal(restored.get('rg_focus'),'A & B+1')
 assert.equal(restored.has('id'),false)
 assert.equal(restored.has('private'),false)
 for(const key of ['view','point','rg_limit','rg_kind','rg_q','explore_q'])assert.equal(restored.get(key),list.get(key))
})
test('an unknown simulation target never substitutes an unrelated operation',()=>{
 const index=new Map([['SCR-1',{}],['API-001',{}]])
 assert.equal(simulationTarget(index,'SCR-1'),'SCR-1')
 assert.equal(simulationTarget(index,'missing'),null)
 assert.equal(simulationTarget(index,null),'API-001')
 assert.equal(simulationTarget(new Map(),null),undefined)
})
test('memory matches nested text and IDs but excludes internal field names',()=>{
 const value={id:'DEC-2',rationale:'Use the ledger',alternatives:[{name:'Paper copy'}]}
 for(const text of ['paper copy','ledger','dec-2',''])assert.equal(matchesMemory(value,text),true)
 for(const text of ['rationale','alternatives','unknown'])assert.equal(matchesMemory(value,text),false)
})

test('a second registry visit restores the latest row before any stale return hint',()=>{
 const params=new URLSearchParams({rg_focus:'AST-first',point:'01'})
 assert.equal(registryFocus(params,null),'AST-first')
 assert.equal(registryFocus(params,{registryFocus:'SCR-next'}),'SCR-next')
 assert.equal(registryFocus(new URLSearchParams(),{}),null)
})

test('narrow registry pages keep prior explicit limits during inspector round trips',()=>{
 const batch=registryBatch(true)
 assert.equal(readRegistry(new URLSearchParams(),batch).limit,12)
 assert.equal(readRegistry(new URLSearchParams()).limit,60)
 for(const n of [12,24,60,120]){
  const p=new URLSearchParams({rg_limit:String(n)})
  assert.equal(readRegistry(new URLSearchParams(registryURL(p,'API-001')),batch).limit,n)
 }
})

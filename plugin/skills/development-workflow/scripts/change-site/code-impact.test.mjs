import test from 'node:test'
import assert from 'node:assert/strict'
import {queryImpact} from './code-impact.mjs'
const nodes=[...'abcde'].map(id=>({id,kind:id==='d'?'api':'function',label:id}))
function impact(start,links){
 const edges=links.map(([from,to])=>({from,to,kind:'call',directed:true,confidence:'observed',evidence:[{path:from+'.ts',line:2}]}))
 return queryImpact({nodes,edges,limits:[]},{},nodes.find(x=>x.id===start))
}
test('diamond records both shortest upstream witnesses, ignores cycles and counts each consumer once',()=>{
 const links=['ab','ac','bd','cd','da','ab']
 for(const order of [links,[...links].reverse()]){
  const result=impact('d',order)
  assert.equal(result.total,4)
  assert.equal(result.reached[0].direction,'origin')
  const consumer=result.reached.find(n=>n.id==='a')
  assert.equal(consumer.distance,2)
  assert.equal(consumer.direction,'upstream')
  assert.equal(consumer.site.line,2)
  assert.match(consumer.reason,/call/)
  assert.deepEqual([consumer.via,...consumer.alsoVia.map(a=>a.via)].sort(),['b','c'])
 }
 assert.deepEqual(impact('e',links).reached.map(n=>n.id),['e'])
})

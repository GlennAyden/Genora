import test from 'node:test'
import assert from 'node:assert/strict'
import {symbolGraph} from './symbol-graph.mjs'

const symbols=['a','b','c'].map((id,i)=>({id,name:id,path:id+'.ts',line:1,column:1,...i===2?{parentId:'a'}:{}}))
const base={from:'a',to:'b',kind:'call',path:'a.ts',line:3,column:2}
test('preserve parallel sites, confidence sources, kinds, conditions and directional cycles',()=>{
 const input={symbols:[...symbols],calls:[base,base,{...base,line:4},{...base,condition:'if'},
  {...base,condition:'else'},{...base,reason:'resolved by import',importLine:1},
  {...base,from:'b',to:'a',path:'b.ts'},{...base,directed:false}],
  imports:[{...base,line:1},{...base,from:'b',to:'a',path:'b.ts'}]}
 const g=symbolGraph(input)
 assert.equal(g.summary.relations,8)
 assert.equal(g.summary.sites,9)
 assert.equal(g.summary.byKind.import,2)
 const call=g.edges.find(x=>x.directed&&x.kind==='call'&&x.from==='a'&&!x.condition)
 assert.deepEqual(call.evidence.map(x=>x.line),[3,4])
 assert.equal(call.evidence[0].bases.length,2)
 assert.ok(![...g.outgoing.values()].flat().some(e=>!e.directed))
 assert.equal(g.incoming.get('b').length,4)
 for(const list of Object.values(input))list.reverse()
 assert.deepEqual(symbolGraph(input).edges,g.edges)
})
test('missing and ambiguous endpoints do not create directed witnesses',()=>{
 const g=symbolGraph({symbols:[...symbols,symbols[0]],calls:[base]})
 assert.equal(g.summary.relations,0)
 assert.equal(g.summary.limits.length,2)
})

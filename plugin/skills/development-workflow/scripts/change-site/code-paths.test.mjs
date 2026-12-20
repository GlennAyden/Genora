import test from 'node:test'
import assert from 'node:assert/strict'
import {codePaths} from './code-paths.mjs'
const index={nodes:[...'abcdz'].map(id=>({id,label:id})),edges:['ab','ac','bd','cd','ba'].map(([from,to])=>
 ({from,to,kind:'call',origin:'structure',confidence:from==='b'?'candidate':'observed'}))}
test('two shortest paths, cycles, reverse, type, depth and disconnected targets remain distinct',()=>{
 const paths=codePaths(index,'a','d').paths
 assert.equal(paths.length,2)
 assert.equal(paths[0].weakest,'candidate')
 assert.equal(paths[0].alternatives[0].to,'c')
 assert.equal(codePaths(index,'a','d',{depth:1}).status,'limit reached')
 assert.equal(codePaths(index,'d','a',{direction:'reverse'}).paths[0].steps[0].to,'d')
 assert.equal(codePaths(index,'a','z').status,'unreachable in scope')
 assert.equal(codePaths(index,'a','d',{kind:'import'}).paths.length,0)
 assert.equal(codePaths(index,'a','d',{mode:'execution'}).paths.length,0)
 assert.throws(()=>codePaths(index,'a','b',{depth:100}))
})

test('no self execution claim and a direct match survives the expansion budget',()=>{
 const query={nodes:[{id:'a',confidence:'candidate'}],edges:[]}
 assert.equal(codePaths(query,'a','a',{mode:'execution'}).status,'same endpoint')
 for(let i=0;i<=20000;i++){
  query.nodes.push({id:'n'+i})
  query.edges.push({from:'a',to:'n'+i,kind:'call'})
 }
 const result=codePaths(query,'a','n0')
 assert.equal(result.status,'found')
 assert.equal(result.paths[0].weakest,'candidate')
 assert.ok(result.truncated)
})

test('late targets, upstream limits and depth ceilings do not assert disconnection',()=>{
 const graph={nodes:[{id:'start'}],edges:[]}
 for(let i=0;i<=20000;i++){
  graph.nodes.push({id:'target'+i})
  graph.edges.push({from:'start',to:'target'+i,kind:'call'})
 }
 const late=codePaths(graph,'start','target20000')
 assert.equal(late.status,'limit reached')
 assert.deepEqual(late.reasons,['edge budget'])
 assert.match(late.scope,/undetermined/)
 assert.equal(codePaths(graph,'target20000','start',{direction:'reverse'}).status,'found')
 const gap=codePaths({...index,limits:['Node limit reached']},'a','z')
 assert.equal(gap.truncated,true)
 assert.equal(gap.status,'limit reached')
 assert.deepEqual(codePaths(index,'a','d',{depth:1}).reasons,['depth'])
 assert.equal(codePaths(index,'a','z').status,'unreachable in scope')
})

test('following a reverse route never swaps the declared caller and target',()=>{
 const forward=codePaths(index,'a','d'),reverse=codePaths(index,'d','a',{direction:'reverse'})
 assert.equal(reverse.paths.length,2)
 for(const path of forward.paths){
  const back=reverse.paths.find(p=>p.nodes[1].id===path.nodes[1].id)
  assert.deepEqual(back.walk.map(x=>x.at),['d',path.nodes[1].id])
  assert.ok(back.walk.every(step=>step.to===step.at&&step.from===step.next&&step.orientation==='incoming'))
  assert.deepEqual(back.steps,path.steps.slice().reverse())
  assert.equal(back.alternatives.find(e=>e.to==='d').target,back.nodes[1].id==='b'?'c':'b')
  assert.ok(path.walk.every(step=>step.at===step.from&&step.to===step.next&&step.orientation==='outgoing'))
 }
 assert.equal(codePaths(index,'z','a',{direction:'reverse'}).paths.length,0)
})

test('a single graph has distinct structural, execution and combined paths',()=>{
 const graph={nodes:index.nodes,edges:[
  {from:'a',to:'d',kind:'import',origin:'structure',flow:true},
  {from:'a',to:'b',kind:'call',origin:'structure',flow:true},
  {from:'b',to:'d',kind:'query',origin:'flow'},
  {from:'a',to:'z',kind:'nearby',origin:'flow'},
  {from:'c',to:'d',kind:'writes-column',origin:'schema'}]}
 const kinds=(mode,to='d',from='a')=>codePaths(graph,from,to,{mode}).paths.map(path=>path.steps.map(e=>e.kind))
 assert.deepEqual(kinds('structure'),[['import']])
 assert.deepEqual(kinds('execution'),[['call','query']])
 assert.deepEqual(kinds('related','z'),[['nearby']])
 assert.deepEqual(kinds('execution','z'),[])
 assert.deepEqual(kinds('structure','d','c'),[['writes-column']])
 assert.deepEqual(kinds('execution','d','c'),[])
})

test('pagination carries every shortest branch exactly once',()=>{
 const nodes=Array.from({length:19},(_,i)=>({id:String(i)}))
 const graph={nodes,edges:nodes.slice(1,-1).flatMap(({id})=>[{from:'0',to:id,kind:'call'},{from:id,to:'18',kind:'call'}])}
 const pages=[0,1,2].map(page=>codePaths(graph,'0','18',{page}))
 assert.deepEqual(pages.map(p=>p.paths.length),[8,8,1])
 assert.deepEqual(pages.flatMap(p=>p.paths.map(x=>x.nodes[1].id)),nodes.slice(1,-1).map(n=>n.id))
})

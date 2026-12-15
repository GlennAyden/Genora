import assert from 'node:assert/strict'
import test from 'node:test'
import {executionPaths} from './flow-paths.mjs'

function fixture(){
 const nodes=new Map(),edges=[],starts=new Set()
 function add(id,kind,start=false){
  nodes.set(id,{id,label:id,kind,confidence:'observed'})
  if(start)starts.add(id)
 }
 function link(from,to,kind='call',label){
  edges.push({from,to,kind,label,confidence:'observed'})
 }
 function run(){
  const limits=new Set()
  let calls=0
  const paths=executionPaths(nodes,edges,starts,limits,()=>{calls++;return 'observed'})
  return {paths,limits:[...limits],calls}
 }
 return {add,link,run}
}

test('a high fan-out operation shares the path budget with sibling dispatches and later starts',()=>{
 const {add,link,run}=fixture()
 add('publish','event',true)
 add('bulk','api',true)
 link('publish','bulk','dispatch')
 for(let i=0;i<1300;i++){
  add('result'+i,'branch')
  link('bulk','result'+i,'branch')
 }
 add('single','api',true)
 link('publish','single','dispatch','single item')
 add('save','query')
 link('single','save','query')
 add('items','table')
 link('save','items','storage','create')
 add('later','api',true)
 link('later','items','reference')
 add('respond','branch')
 link('later','respond','branch')
 const result=run(),{paths,limits}=result
 assert.deepEqual(run(),result)
 assert.equal(paths.length,1200)
 assert.ok(limits.some(x=>x.includes('budget reached')))
 assert.ok(paths.some(p=>p.nodes.includes('bulk')))
 const single=paths.filter(p=>p.nodes.includes('single'))
 assert.deepEqual(single.map(p=>p.nodes),[['publish','single','save','items']])
 assert.deepEqual(single[0].conditions,[{at:'publish',arm:'single item'}])
 assert.deepEqual(paths.filter(p=>p.from==='later').map(p=>p.nodes),[['later','respond']])
})

test('a cyclic start cannot exhaust all visits before another action reaches storage',()=>{
 const {add,link,run}=fixture()
 for(let i=0;i<10;i++){
  add('loop'+i,'service',!i)
  for(let j=0;j<10;j++)link('loop'+i,'loop'+j)
 }
 add('editor','component',true)
 add('submit','event',true)
 add('save','action',true)
 add('write','query')
 add('items','table')
 link('editor','submit','event')
 link('submit','save','dispatch')
 link('save','write','query')
 link('write','items','storage')
 const {paths,limits,calls}=run()
 assert.deepEqual(paths.map(p=>p.nodes),[['submit','save','write','items']])
 assert.ok(limits.some(x=>x.includes('Cyclic')))
 assert.ok(limits.some(x=>x.includes('budget reached')))
 assert.ok(calls<40000)
})

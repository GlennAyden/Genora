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
 function run(primary){
  const limits=new Set()
  let calls=0
  const paths=executionPaths(nodes,edges,starts,limits,()=>{calls++;return 'observed'},primary)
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

test('new background triggers keep the original path set under a shared cap',()=>{
 const nodes=new Map(),edges=[]
 for(const id of ['screen','timer'])nodes.set(id,{id,kind:'event',label:id})
 for(let i=0;i<1400;i++){
  const id=String(i)
  nodes.set(id,{id,kind:'service',label:id})
  edges.push({from:i<910?'screen':'timer',to:id,kind:'dispatch'})
 }
 const primary=new Set(['screen'])
 const paths=executionPaths(nodes,edges,new Set(['timer','screen']),new Set(),()=> 'candidate',primary)
 assert.equal(paths.filter(p=>p.from==='screen').length,910)
 assert.equal(paths.length,1200)
})

test('registering a second invocation cannot hide the first invocation terminal handler',()=>{
 const {add,link,run}=fixture()
 add('click','event',true);add('finish','handler');add('timer','event',true);add('later','service')
 link('click','finish','dispatch');link('finish','timer','event');link('timer','later','dispatch')
 assert.deepEqual(run(new Set(['click'])).paths.map(p=>p.nodes),[['click','finish'],['timer','later']])
})

test('omitted suggestions can still be queried on the underlying graph',async()=>{
 const {codePaths}=await import('./code-paths.mjs')
 const {add,link,run}=fixture()
 const graph={nodes:[{id:'entry'}],edges:[]}
 add('entry','api',true)
 for(let i=0;i<1300;i++){
  const id='end'+i
  add(id,'branch');link('entry',id)
  graph.nodes.push({id});graph.edges.push({from:'entry',to:id,kind:'call',origin:'flow'})
 }
 const {paths,limits}=run()
 assert.equal(paths.length,1200)
 assert.ok(limits.some(l=>l.includes('budget reached')))
 assert.ok(!paths.some(p=>p.to==='end1299'))
 assert.equal(codePaths(graph,'entry','end1299',{mode:'execution'}).status,'found')
})

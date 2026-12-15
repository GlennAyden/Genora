import test from 'node:test'
import assert from 'node:assert/strict'
import {flowIndex,flowSearch,flowTrace,flowFrame} from './flow-canvas.mjs'

const node=(id,kind='service',more={})=>({id,kind,label:id,confidence:'observed',...more})
const link=(from,to,kind='call',confidence='observed')=>({from,to,kind,confidence})
const sameFile='app/orders/page.tsx'
const graph={
 nodes:[
  node('page','screen',{recordId:'SCR-001'}),node('OrdersPage','component',{source:sameFile+':6'}),
  node('form','event',{source:sameFile+':12'}),node('addOrder','action',{source:sameFile+':9'}),
  node('loadOrders','service',{source:sameFile+':3'}),node('success','branch',{outcome:'success'}),
  node('failure','branch',{outcome:'error'}),node('write','query'),node('read','query'),
  node('Order','table',{columns:['id','total']}),node('unrelated','component')
 ],
 edges:[
  link('page','OrdersPage','render'),link('OrdersPage','form','contains'),link('form','addOrder','submit'),
  link('OrdersPage','loadOrders'),link('loadOrders','read'),link('read','Order','read'),
  link('addOrder','write'),link('write','Order','create'),link('addOrder','success','return'),
  link('addOrder','failure','throw'),link('unrelated','Order','read','candidate')
 ]
}
test('focus follows incoming and outgoing paths separately, without sibling bleed through a shared table',()=>{
 const before=structuredClone(graph)
 const index=flowIndex(graph)
 const trace=flowTrace(index,'addOrder')
 assert.deepEqual(trace.nodes,new Set(['page','OrdersPage','form','addOrder','success','failure','write','Order']))
 assert.deepEqual(flowTrace(index,'addOrder','upstream').nodes,new Set(['page','OrdersPage','form','addOrder']))
 assert.deepEqual(flowTrace(index,'addOrder','downstream').nodes,new Set(['addOrder','success','failure','write','Order']))
 const reverse=flowTrace(index,'Order','upstream')
 assert.ok(reverse.nodes.has('unrelated')&&reverse.nodes.has('loadOrders')&&reverse.nodes.has('form'))
 assert.equal(reverse.nodes.has('failure'),false)
 assert.equal(flowTrace(index,'missing').nodes.size,graph.nodes.length)
 assert.deepEqual(before,graph)
})

test('search covers record names, paths, IDs and fields and does not merge same-file responsibilities',()=>{
 const index=flowIndex(graph,{screens:[{id:'SCR-001',name:'Orders dashboard'}]})
 const result=q=>flowSearch(index,q).map(n=>n.id)
 assert.deepEqual(result('SCR-001 dashboard'),['page'])
 assert.deepEqual(result('page.tsx ADDORDER'),['addOrder'])
 assert.deepEqual(result('page.tsx'),['OrdersPage','form','addOrder','loadOrders'])
 assert.deepEqual(result('table total'),['Order'])
 assert.deepEqual(result('missing'),[])
})

function geometry(frame){
 for(const line of frame.links){
  assert.ok(line.path.startsWith('M'))
  for(const [i,p] of line.points.entries()){
   assert.ok(p.x+frame.dx>=0&&p.x+frame.dx<=frame.width)
   assert.ok(p.y+frame.dy>=0&&p.y+frame.dy<=frame.height)
   if(i)assert.ok(p.x===line.points[i-1].x||p.y===line.points[i-1].y)
  }
 }
 for(const [i,a] of frame.nodes.entries())for(const b of frame.nodes.slice(i+1)){
  assert.ok(Math.abs(a.position.x-b.position.x)>=a.width||Math.abs(a.position.y-b.position.y)>=a.height)
 }
}
test('mobile and desktop maps preserve branches, long links, cycles, self-loops and parallel observations',()=>{
 const edges=[...graph.edges,link('Order','Order'),link('page','Order'),link('write','addOrder'),link('write','Order','review','candidate')]
 const index=flowIndex({...graph,edges})
 const trace=flowTrace(index,'form')
 assert.ok(trace.nodes.has('Order'))
 assert.ok(!trace.nodes.has('unrelated'))
 const pair=index.byId.get('write').outgoing.find(e=>e.to==='Order')
 assert.equal(pair.relations.length,2)
 assert.equal(pair.confidence,'candidate')
 for(const vertical of [false,true]){
  const frame=flowFrame(index,trace,vertical)
  assert.equal(frame.links.length,edges.length-1)
  geometry(frame)
  assert.deepEqual(flowFrame(index,flowTrace(index,'Order'),vertical).nodes,frame.nodes)
 }
})

test('the visible layout stays bounded while every destination is searchable and addressable',()=>{
 const children=Array.from({length:95},(_,i)=>node('child-'+i))
 const model=flowIndex({nodes:[node('home','screen'),...children],edges:children.map(n=>link('home',n.id))})
 assert.equal(model.defaultId,'home')
 const trace=flowTrace(model,'home')
 const frame=flowFrame(model,trace)
 geometry(frame)
 assert.ok(frame.nodes.length<trace.nodes.size)
 assert.equal(model.byId.get('home').outgoing.length,children.length)
 const target=flowSearch(model,'child-94')[0].id
 assert.ok(flowFrame(model,flowTrace(model,target)).nodes.some(n=>n.node.id===target))
})

test('absent legacy metadata, ambiguous IDs and unsafe object keys leave the remaining map intact',()=>{
 assert.deepEqual(flowFrame(flowIndex()).nodes,[])
 const model=flowIndex({nodes:[node('a'),node('a'),node('__proto__'),node('constructor'),null],
  edges:[link('a','constructor'),link('__proto__','constructor'),link('constructor','missing')]})
 assert.equal(model.links.length,1)
 assert.equal(model.nodes.length,2)
 assert.ok(model.limits.length)
 geometry(flowFrame(model))
})

test('suggested paths are projected from scanner references and never inferred across siblings',()=>{
 const order={nodes:['form','addOrder','write','Order'],confidence:'candidate',conditions:[{at:'addOrder',arm:'true'}]}
 const invalid={nodes:['form','loadOrders','read','Order'],confidence:'observed'}
 const read={nodes:['OrdersPage','loadOrders','read','Order'],confidence:'observed'}
 const index=flowIndex({...graph,paths:[order,invalid,read]})
 assert.equal(index.suggestions.get('Order').length,2)
 assert.equal(index.suggestions.get('form').length,1)
 const [row]=index.suggestions.get('write')
 assert.equal(row.conditions.get('addOrder'),'true')
 assert.equal(row.confidence,'candidate')
 assert.deepEqual(row.steps.map(x=>x.id),order.nodes)
 assert.equal(index.suggestions.has('unrelated'),false)
 assert.ok(index.limits.some(l=>l.includes('incomplete path')))
})

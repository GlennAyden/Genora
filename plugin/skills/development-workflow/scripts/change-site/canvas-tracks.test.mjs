import assert from 'node:assert/strict'
import {test} from 'node:test'
import {canvasFrame,restorePositions,routeCanvas} from './canvas-routing.mjs'
import {neighbourhood} from './graph-focus.mjs'

const card=(id,x,y=0)=>({id,position:{x,y},measured:{width:228,height:120}})
const link=(source,target,path='main')=>({id:source+'-'+target,source,target,data:{path}})
test('skip links A to E and E to A stay above and below the complete A-B-C-D-E row',()=>{
 const nodes=[...'ABCDE'].map((id,i)=>card(id,342*i))
 const edges=nodes.slice(1).map(({id},i)=>link(nodes[i].id,id))
 edges.push(link('A','E','extra'),link('E','A','extra'))
 const paths=routeCanvas(nodes,edges)
 assert.equal(paths.size,6)
 for(const edge of edges.slice(0,4))assert.equal(paths.get(edge.id).points.length,2)
 assert.ok(paths.get('A-E').points.every(p=>p.y<0))
 assert.ok(paths.get('E-A').points.every(p=>p.y>120))
 assert.equal(neighbourhood(edges,'A').connections.length,3)
})
test('17 siblings share a trunk and one horizontal track per row, with individual arrowheads',()=>{
 const nodes=[card('root',0,408)]
 for(let i=0;i<17;i++)nodes.push(card(i,366+(i%4)*332,Math.floor(i/4)*204))
 const paths=routeCanvas(nodes,nodes.slice(1).map(n=>link('root',n.id)))
 assert.equal(paths.size,17)
 assert.equal(new Set([...paths.values()].map(p=>p.points[1].x)).size,1)
 assert.equal(new Set([...paths.values()].map(p=>p.points.at(-2).y)).size,5)
 for(const {id,position:{x,y}} of nodes.slice(1)){
  const route=paths.get('root-'+id)
  assert.equal(route.shared,true)
  assert.deepEqual(route.points.at(-1),{x:x+114,y:y-4})
 }
})
test('restore keeps manual pins, displaces automatic collisions, and leaves the default layout untouched',()=>{
 const layout=new Map([['a',{x:0,y:0}],['b',{x:342,y:0}],['c',{x:342,y:204}]])
 const restored=restorePositions(layout,{a:{x:342,y:0}},228,120,84)
 assert.deepEqual(restored.get('a'),{x:342,y:0})
 assert.deepEqual(restored.get('b'),{x:342,y:408})
 assert.deepEqual(restored.get('c'),layout.get('c'))
 assert.deepEqual(layout.get('b'),{x:342,y:0})
 const close=routeCanvas([card('a',0),card('b',248)],[link('a','b')])
 assert.equal(close.get('a-b').points.length,2)
})
test('fit reserves headroom and keeps a dense map clear of controls',()=>{
 const {x,y,zoom}=canvasFrame([card('a',0),card('b',1550,816)],1530,770)
 assert.ok(x>=50&&y-68*zoom>=0&&y+936*zoom<770-80)
})
test('navigation is not labelled as a parent link when both kinds of edge exist',()=>{
 const edges=[link('A','B'),link('A','E','extra')]
 edges[0].data.hierarchy=true
 edges[1].data.hierarchy=false
 assert.deepEqual(neighbourhood(edges,'A',true).connections.map(r=>r.direction),['Child','Outgoing'])
})
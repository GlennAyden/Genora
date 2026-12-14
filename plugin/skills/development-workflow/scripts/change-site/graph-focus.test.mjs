import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cameraContains,canvasMatches,neighbourhood,readCamera,sitemapMode,sitemapLayout} from './graph-focus.mjs'

test('Sitemap distinguishes explicit parent links from navigation in legacy or scoped maps',()=>{
 const ids=new Set(['a','b'])
 const first={id:'a',actions:[{to:'b'}]}
 assert.equal(sitemapMode([first,{id:'b'}],ids),'navigation')
 assert.equal(sitemapMode([first,{id:'b',parent:'outside'}],ids),'navigation')
 assert.equal(sitemapMode([first,{id:'b',parent:'a'}],ids),'hierarchy')
 const edges=[{id:'1',source:'a',target:'b'}]
 assert.equal(neighbourhood(edges,'a',true).connections[0].direction,'Child')
 assert.equal(neighbourhood(edges,'b',true).connections[0].direction,'Parent')
 assert.equal(neighbourhood(edges,'a').connections[0].direction,'Outgoing')
})

test('Sitemap groups platform lanes without synthetic nodes or changing legacy positions',()=>{
 const screens=[{id:'a',platformId:'web'},{id:'b',platformId:'android'},{id:'c',platformId:'web'},{id:'d'}]
 const layout=new Map([['a',{x:0,y:100}],['b',{x:0,y:200}],['c',{x:360,y:100}],['d',{x:0,y:0}]])
 const grouped=sitemapLayout(screens,layout,170)
 assert.equal(grouped.size,4)
 assert.equal(grouped.get('a').y,grouped.get('c').y)
 assert.equal(grouped.get('c').x,360)
 assert.ok(grouped.get('b').y>=grouped.get('a').y+170)
 assert.ok(grouped.get('d').y>=grouped.get('b').y+170)
 assert.equal(sitemapLayout(screens.map(({id})=>({id})),layout,170),layout)
 assert.equal(layout.get('a').y,100)
})

test('Canvas focus includes incoming, outgoing and loop edges once without unrelated branches',()=>{
 const edges=[['a','b'],['b','c'],['b','b'],['c','d']].map(([source,target])=>({source,target}))
 const {near,connections}=neighbourhood(edges,'b')
 assert.deepEqual([...near],['b','a','c'])
 assert.deepEqual(connections.map(c=>[c.peer,c.direction]),[['a','Incoming'],['c','Outgoing'],['b','Loop']])
 assert.equal(neighbourhood(edges,'missing').connections.length,0)
})
test('Canvas keyboard connections keep each action and its destination state on a bundled route',()=>{
 const actions=[{to:'b',label:'Read',targetState:'Preview'},{to:'b',label:'Save',targetState:'Done'}]
 const edges=[{id:'route',source:'a',target:'b',data:{actions}}]
 assert.deepEqual(neighbourhood(edges,'a').connections.map(x=>x.action),actions)
 assert.deepEqual(neighbourhood(edges,'b').connections.map(x=>x.action),[undefined,undefined])
})
test('Canvas search intersects feature and platform within supplied journey and preserves legacy screens',()=>{
 const screens=[{name:'Katalog',id:'1',route:'/books',featureIds:['book'],platformId:'portal'},
  {name:'Katalog',id:'2',featureIds:['book'],platformId:'native'},{name:'Legacy',id:'old'}]
 assert.deepEqual(canvasMatches(screens,{feature:'book',platform:'native',query:' KATAL '}),[screens[1]])
 assert.deepEqual(canvasMatches(screens,{query:'/book'}),[screens[0]])
 assert.deepEqual(canvasMatches(screens,{query:'old'}),[screens[2]])
 assert.equal(canvasMatches(screens.slice(0,1),{platform:'native'}).length,0)
 assert.deepEqual(canvasMatches(screens),screens)
})
test('Canvas camera restores only for the same active screen and valid stored coordinates',()=>{
 const valid={x:15,y:-22,zoom:0.44}
 const record=JSON.stringify({id:'a',...valid})
 assert.deepEqual(readCamera(record,'a'),valid)
 assert.equal(readCamera(record,'b'),undefined)
 for(const value of ['broken',null,JSON.stringify({id:'a',...valid,zoom:0}),JSON.stringify({id:'a',...valid,x:null})]){
  assert.equal(readCamera(value,'a'),undefined)
 }
})

test('bundled React Flow exports the viewport selector used by Canvas',async()=>{
 const library=await import('@xyflow/react')
 assert.equal(typeof library.useViewportStore,'function')
 assert.equal(typeof library.ReactFlowProvider,'function')
})

test('camera restores useful transforms but recovers a screen lost after resize',()=>{
 const node={position:{x:493,y:311},measured:{width:226,height:126}}
 const camera={x:0,y:0,zoom:1}
 assert.ok(cameraContains(node,camera,1100,600))
 for(const width of [371,500])assert.equal(cameraContains(node,camera,width,600),false)
 assert.equal(cameraContains(node,camera,1100,300),false)
 assert.ok(cameraContains(node,{x:-200,y:-100,zoom:.5},371,400))
 assert.equal(cameraContains(undefined,camera,371,400),false)
})

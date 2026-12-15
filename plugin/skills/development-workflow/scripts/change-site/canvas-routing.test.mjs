import assert from 'node:assert/strict'
import {test} from 'node:test'
import {canvasPlan,balanceRanks} from './canvas-ranks.mjs'
import {routeCanvas} from './canvas-routing.mjs'
import {neighbourhood} from './graph-focus.mjs'

const settings={width:228,height:246,gap:84}
const node=(id,x,y,h=246)=>({id,position:{x,y},measured:{width:228,height:h}})
const links=pairs=>pairs.map(([source,target],i)=>({source,target,id:'edge'+i,data:{actions:[{id:'go'+i}]}}))
function checkLines(nodes,edges,paths){
 assert.equal(paths.size,edges.length)
 for(const e of edges){
  const {points,path}=paths.get(e.id)
  assert.doesNotMatch(path,/NaN|Infinity/)
  for(const [i,p] of points.entries()){
   if(!i)continue
   const q=points[i-1]
   assert.ok(p.x===q.x||p.y===q.y)
   for(const {id,position:{x,y},measured:{width,height}} of nodes){
    const overlap=Math.max(q.x,p.x)>x&&Math.min(q.x,p.x)<x+width&&Math.max(q.y,p.y)>y&&Math.min(q.y,p.y)<y+height
    assert.ok(!overlap,e.id+' enters '+id)
   }
  }
 }
}
test('direct paths stay straight and longer, returning and self paths avoid cards',()=>{
 const nodes=[node('a',0,0),node('b',350,0),node('c',700,0),node('d',350,365)]
 const direct=links([['a','b'],['b','c'],['b','d']])
 const straight=routeCanvas(nodes,direct)
 for(const p of straight.values())assert.equal(p.points.length,2)
 const edges=links([['a','b'],['a','c'],['c','a'],['b','d'],['d','b'],['b','b']])
 const routed=routeCanvas(nodes,edges)
 checkLines(nodes,edges,routed)
 assert.deepEqual(routed,routeCanvas(nodes,edges))
 assert.equal(new Set(edges.slice(0,2).map(e=>routed.get(e.id).points[0].y)).size,2)
 assert.match(routed.get('edge5').path,/ Q/)
 nodes[1]=node('b',380,-35,300)
 const moved=routeCanvas(nodes,edges)
 checkLines(nodes,edges,moved)
 assert.notEqual(moved.get('edge0').path,routed.get('edge0').path)
})
test('the projection follows the selected flow, retaining all connections, loops and destinations',()=>{
 const screens=['a','b','c','d'].map(id=>({id}))
 const ranks=new Map(screens.map(({id},i)=>[id,{x:i*360,y:0}]))
 const edges=links([['a','d'],['a','b'],['b','c'],['c','a'],['c','c'],['b','d']])
 const {layout,paths}=canvasPlan(screens,ranks,edges,{...settings,flow:{startId:'a',actionIds:['go1','go2']}})
 assert.deepEqual([...paths],[['edge1','main'],['edge2','main'],['edge0','related']])
 assert.equal(layout.get('b').y,layout.get('c').y)
 assert.equal(layout.get('d').x,layout.get('a').x)
 assert.ok(layout.get('d').y>layout.get('a').y)
 assert.equal(neighbourhood(edges,'c').connections.length,3)
 assert.equal(edges.length,6)
 assert.deepEqual([...layout.keys()].sort(),['a','b','c','d'])
})
test('dense ranks wrap within platform lanes without hiding siblings or overlapping the next level',()=>{
 const screens=Array.from({length:24},(_,i)=>({id:String(i),platformId:i<19?'web':'native'}))
 const pos=new Map(screens.map(({id},i)=>[id,{x:i===0?0:i===18?740:370,y:i*330}]))
 const {layout,groups}=balanceRanks(screens,pos,{...settings,platform:true})
 assert.equal(groups.length,1)
 const members=groups[0].ids.map(id=>layout.get(id))
 assert.equal(members.length,17)
 assert.ok(new Set(members.map(p=>p.y)).size<=5)
 assert.ok(new Set(members.map(p=>p.x)).size>=4)
 assert.ok(members.every(p=>p.x+228<layout.get('18').x&&p.y+246<layout.get('19').y))
 assert.equal(new Set([...layout.values()].map(p=>p.x+','+p.y)).size,24)
 const edges=links(groups[0].ids.map(id=>['0',id]))
 const nodes=[...layout].map(([id,p])=>node(id,p.x,p.y))
 checkLines(nodes,edges,routeCanvas(nodes,edges))
})
test('parallel platforms keep their rows and the real cross-platform edge',()=>{
 const screens=['a','b','c','d'].map((id,i)=>({id,platformId:i<2?'web':'app'}))
 const ranks=new Map(screens.map(({id},i)=>[id,{x:i*360,y:0}]))
 const edges=links([['a','b'],['b','c'],['c','d']])
 const {groups,layout,paths}=canvasPlan(screens,ranks,edges,{...settings,platform:true})
 assert.equal(groups.length,2)
 assert.equal(paths.size,3)
 assert.ok(layout.get('c').y>layout.get('a').y)
 assert.equal(layout.get('a').y,layout.get('b').y)
 assert.equal(layout.get('c').y,layout.get('d').y)
})

test('the main path survives an isolated screen, a return cycle and a line wrap',()=>{
 const screens=Array.from({length:10},(_,i)=>({id:String(i)}))
 const ranks=new Map(screens.map(({id},i)=>[id,{x:i*370,y:0}]))
 const edges=links([...Array.from({length:8},(_,i)=>[String(i+1),String(i+2)]),['9','1'],['8','8']])
 const {layout,paths}=canvasPlan(screens,ranks,edges,settings)
 assert.equal(layout.size,10)
 assert.equal(paths.size,8)
 for(const edge of edges.slice(0,8))assert.equal(paths.get(edge.id),'main')
 assert.equal(layout.get('8').x,0)
 assert.ok(layout.get('8').y>layout.get('7').y)
 assert.equal(layout.get('9').y,layout.get('8').y)
 assert.equal(neighbourhood(edges,'8').connections.length,3)
})
test('the first selected action wins across platforms, even in a bundle behind a return link',()=>{
 const screens=['app','web','other'].map(id=>({id,platformId:id==='app'?'app':'web'}))
 const ranks=new Map(screens.map(({id},i)=>[id,{x:i*370,y:0}]))
 const edges=links([['app','web'],['web','other'],['web','app']])
 edges[2].data.actions.push({id:'start'})
 const flow={startId:'web',actionIds:['start','go0','go1','go2']}
 const {paths,groups}=canvasPlan(screens,ranks,edges,{...settings,flow})
 assert.equal(paths.get('edge2'),'main')
 assert.equal(paths.get('edge1'),'related')
 assert.equal(paths.has('edge0'),false)
 assert.equal(groups[0].title,'web')
})
test('two primary platform rows and one shared branch row preserve natural order and handoff',()=>{
 const screens=Array.from({length:16},(_,i)=>({id:String(i+1),platformId:i<12?'web':'app'}))
 const ranks=new Map(screens.map(({id},i)=>[id,{x:i*370,y:0}]))
 const edges=links([
  ['1','2'],['2','3'],['3','4'],['4','5'],['5','6'],['6','7'],
  ['3','13'],['13','14'],['14','15'],['15','16'],
  ['2','8'],['4','9'],['9','10'],['10','11'],['11','12'],
  ['8','2'],['4','2'],['6','6'],['11','4']
 ])
 const {layout,paths,groups}=canvasPlan(screens,ranks,edges.slice().reverse(),{...settings,platform:true})
 assert.equal(groups.length,2)
 assert.equal(new Set([...layout.values()].map(p=>p.y)).size,3)
 for(let i=1;i<=7;i++)assert.deepEqual(layout.get(String(i)),{x:(i-1)*(228+114),y:0})
 assert.equal(layout.get('8').x,layout.get('2').x)
 assert.equal(layout.get('9').x,layout.get('4').x)
 assert.equal(layout.get('8').y,layout.get('12').y)
 assert.ok(groups[1].y>groups[0].y+groups[0].height+100)
 assert.equal(paths.size,15)
 for(const [i,e] of edges.slice(0,15).entries())assert.equal(paths.get(e.id),i<10?'main':'related')
})
test('17 sibling cards keep one line style and numeric order without moving the adjacent platform',()=>{
 const children=Array.from({length:17},(_,i)=>'child-'+(i+1))
 const screens=['home',...children].map(id=>({id,platformId:'web'}))
 screens.push(...['a','b','c'].map(id=>({id,platformId:'app'})))
 const ranks=new Map(screens.map(({id},i)=>[id,{x:i===0?0:i<18?370:370*i,y:1000-i*50}]))
 const edges=links([...children.map(id=>['home',id]),['a','b'],['b','c']])
 const names=new Map([['web','Portal'],['app','Android']])
 const {layout,paths,groups}=canvasPlan(screens,ranks,edges,{...settings,platform:true,names})
 const lanes=groups.filter(g=>g.platform)
 assert.deepEqual(lanes.map(g=>g.title),['Portal','Android'])
 assert.deepEqual(groups.find(g=>!g.platform).ids,children)
 assert.equal(new Set(children.map(id=>layout.get(id).x)).size,4)
 assert.equal(new Set(children.map(id=>layout.get(id).y)).size,5)
 assert.ok(edges.slice(0,17).every(e=>paths.get(e.id)==='related'))
 assert.equal(layout.get('a').x,0)
 assert.equal(layout.get('c').x,2*(228+114))
 assert.equal(layout.get('c').y,layout.get('a').y)
 assert.ok(layout.get('a').y>lanes[0].y+lanes[0].height)
})
test('a dense rank leaves the continuing route on the top row and groups only its siblings',()=>{
 const siblings=Array.from({length:6},(_,i)=>'item-'+i)
 const screens=['start','next',...siblings,'end'].map(id=>({id}))
 const ranks=new Map(screens.map(({id},i)=>[id,{x:id==='start'?0:id==='end'?740:370,y:i*300}]))
 const edges=links([...siblings.map(id=>['start',id]),['start','next'],['next','end']])
 const {layout,paths,groups}=canvasPlan(screens,ranks,edges,settings)
 assert.equal(layout.get('start').y,layout.get('next').y)
 assert.equal(layout.get('next').y,layout.get('end').y)
 assert.equal(paths.get('edge6'),'main')
 assert.equal(paths.get('edge7'),'main')
 assert.deepEqual(groups[0].ids,siblings)
 assert.ok(groups[0].y>layout.get('next').y+settings.height)
})

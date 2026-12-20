import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectImpactAnalysis} from './development-data.mjs'

const demo=()=>developmentData(developmentDemo(),{mode:'demo',change:'CHG-001'}).impactAnalysis
const page=(m,opts={})=>developmentData(m,{change:'work',...opts}).impactAnalysis
const node=(p,key)=>p.nodes.find(n=>n.id===key)
const source=(roots,content={})=>({id:'service',content:{revision:'r1',changePages:{items:[
 {id:'work',stage:'Impact analysis',status:'Planned',directIds:roots}]},...content}})
const recorded=(id,kind='service')=>({id,kind,label:id,confidence:'recorded'})
const edge=(from,to,kind='calls')=>({from,to,kind,confidence:'recorded'})

test('D06-T01 the map and the list share one filtered set, including a proposal and a gap',()=>{
 const m=developmentDemo(),before=structuredClone(m)
 const p=developmentData(m,{change:'CHG-001',mode:'demo'}).impactAnalysis
 assert.deepEqual(p.nodes.map(n=>n.id),['FEAT-001','SCR-LP','API-PROG','DATA-LP','TC-2','TC-1','REL-07','GAP-08'])
 assert.equal(p.nodes.filter(n=>n.confirmed).length,6)
 assert.equal(p.example,true)
 assert.equal(p.edges.length,7)
 assert.equal(p.active.taskId,'T07')
 assert.equal(p.active.progress.done,6)
 for(const [filter,count] of [['all',8],['web',6],['mobile',7],['review',3]]){
  const map=selectImpactAnalysis(p,{filter,viewMode:'map'})
  const list=selectImpactAnalysis(map,{viewMode:'list'})
  assert.equal(map.selection.visible.length,count)
  assert.deepEqual(map.selection.visible,list.selection.visible)
  assert.deepEqual(map.selection.edgeIds,list.selection.edgeIds)
  assert.equal(new Set(map.selection.visibleIds).size,count)
  for(const e of p.edges)if(map.selection.edgeIds.includes(e.id))
   assert.ok([e.from,e.to].every(r=>map.selection.visibleIds.includes(r.id)))
 }
 assert.deepEqual(m,before)
})

test('D06-T02 identical display names never merge a feature, screen or their sources',()=>{
 const p=demo()
 const feature=node(p,'FEAT-001'),screen=node(p,'SCR-LP')
 assert.equal(feature.label,screen.label)
 assert.notDeepEqual(feature.ref,screen.ref)
 assert.equal(feature.destination.page,'Features')
 assert.equal(screen.destination.page,'Design')
 assert.equal(selectImpactAnalysis(p,{focus:'Lesson player'}).selection.focus,null)
 assert.equal(selectImpactAnalysis(p,{focus:{kind:'screen',id:feature.id}}).selection.focus,null)
})

test('D06-T03 preserves the active review target, current case proof and origin without transferring a Web pass',()=>{
 const p=demo(),tc=node(p,'TC-2')
 assert.equal(tc.status,'Needs review')
 assert.deepEqual(tc.taskIds,['T07'])
 assert.deepEqual(tc.criterionIds,['AC-2'])
 assert.equal(tc.proofs[0].validity,'stale')
 assert.equal(tc.proofs[0].target.platformId,'mobile')
 assert.equal(node(p,'TC-1').status,'Passed in demo')
 const mobile=selectImpactAnalysis(p,{focus:'TC-2',filter:'mobile'})
 assert.equal(mobile.actions.risk.params.focus,'TC-2')
 assert.equal(mobile.actions.risk.params.target,'mobile')
 assert.equal(mobile.actions.review.params.item,'TC-2')
 const filtered=selectImpactAnalysis(mobile,{filter:'web'})
 assert.equal(filtered.selection.focus,null)
 assert.ok(filtered.selection.reason)
 assert.deepEqual(selectImpactAnalysis(filtered,{reset:true}).selection.visible,p.selection.visible)
})

test('D06-T04 a documented route is not a runtime trace; reachability and direction are explicit',()=>{
 const p=demo()
 const path=p.paths.find(p=>p.end.id==='TC-2')
 assert.equal(path.confirmed,true)
 assert.equal(path.start.id,'FEAT-001')
 assert.deepEqual(path.via.map(r=>r.id),['SCR-LP','API-PROG','DATA-LP'])
 assert.equal(path.direction,'outgoing')
 assert.ok(p.edges.every(e=>e.confidence!=='observed'))
 assert.equal(node(p,'DATA-LP').sourceId,'DATA-PROG')
})

test('D06-T05 simulation is reversible, excludes unconfirmed effects and never materializes a schema field',()=>{
 const p=demo(),before=structuredClone(p)
 const preview=selectImpactAnalysis(p,{simulate:true,focus:'REL-07'})
 assert.deepEqual(preview.scenario.proposed,[{kind:'field',id:'REL-07'}])
 assert.ok(preview.scenario.gaps.some(i=>i.refs.some(r=>r.id==='GAP-08')))
 assert.equal(preview.scenario.affected.some(r=>r.id==='GAP-08'||r.id==='REL-07'),false)
 assert.equal(node(p,'GAP-08').destination,null)
 assert.deepEqual(node(p,'GAP-08').origin,[])
 assert.equal(node(p,'REL-07').destination,null)
 assert.equal(selectImpactAnalysis(preview,{simulate:true,baseRevision:'old'}).scenario,null)
 assert.equal(selectImpactAnalysis(preview,{simulate:false}).scenario,null)
 assert.deepEqual(p,before)
})

test('D06-T06 service-only project retains an offline subgraph while rejecting outdated registry records',()=>{
 const m=source(['op'],{registry:{revision:'old',entries:[{id:'outdated',type:'services'}],links:[edge('op','outdated')]}})
 m.endpoints=[{id:'op',method:'GET',path:'/orders',serviceId:'svc',entityIds:['data']}]
 m.services=[{id:'svc',name:'Availability'}]
 m.entities=[{id:'data',name:'Orders'}]
 const d=page(m,{offline:true})
 assert.deepEqual(d.nodes.map(n=>n.id).sort(),['data','op','svc'])
 assert.ok(d.edges.some(e=>e.from.id==='op'&&e.to.id==='data'))
 assert.equal(d.coverage.staleRegistry,true)
 assert.equal(d.example,false)
 assert.equal(d.actions.workspace.area,'workspace')
 assert.equal(d.actions.workspace.page,'Architecture')
 assert.deepEqual(d.actions.workspace.params,{tab:'Impact',item:'op'})
 assert.equal(d.canSimulate,false)
 assert.equal(selectImpactAnalysis(d,{simulate:true}).scenario,null)
 assert.equal(d.nodes.some(n=>n.kind==='screen'),false)
})

test('D06 traces a recorded chain, terminates cycles and preserves parallel and reciprocal edges in a shared service',()=>{
 const nodes=['feature','screen','action','api','service','table','test','consumer'].map(k=>recorded(k,k))
 const edges=nodes.slice(1,7).map((n,i)=>edge(nodes[i].id,n.id))
 edges.push(edge('consumer','service'),edge('api','service','checks'),edge('service','api'),edge('api','service'))
 const m=source(['service'],{flow:{nodes,edges,revision:'r1'}})
 const p=page(m)
 assert.equal(p.nodes.length,8)
 assert.equal(p.edges.length,9)
 assert.deepEqual(p.paths.find(r=>r.end.id==='consumer').direction,'incoming')
 assert.equal(p.edges.filter(e=>e.from.id==='api'&&e.to.id==='service').length,2)
 assert.ok(p.edges.some(e=>e.from.id==='service'&&e.to.id==='api'))
 assert.ok(p.paths.every(path=>path.start.id!==path.end.id))
 assert.equal(p.coverage.truncated,false)
})

test('D06 combines identical edge provenance and keeps a proposed path and unsourced object unconfirmed',()=>{
 const nodes=[recorded('a'),recorded('b'),{id:'unknown',kind:'object'}]
 const flow={nodes,edges:[edge('a','b'),{...edge('b','unknown'),confidence:'proposed'}]}
 const registry={revision:'r1',entries:[],links:[edge('a','b')]}
 const d=page(source(['a'],{flow,registry}))
 assert.equal(d.edges.length,2)
 assert.deepEqual(d.edges[0].origin.map(o=>o.kind).sort(),['flow','registry'])
 assert.equal(d.paths.find(p=>p.end.id==='unknown').confirmed,false)
 assert.equal(node(d,'unknown').confirmed,false)
})

test('D06 partial indexes do not fabricate objects or expose payloads; exact changed paths can seed a scoped graph',()=>{
 const m=source([])
 const g=m.content.changePages.items[0]
 g.events=['event']
 m.events=[{id:'event',changeId:'work',changedFiles:['src/api.js']}]
 m.endpoints=[{id:'op',source:'src/api.js',serviceId:'hidden',request:'token=secret-value'}]
 m.services=[{id:'hidden',private:true,name:'PRIVATE SERVICE'}]
 m.studioDetails={flow:'later'}
 const d=page(m)
 assert.deepEqual(d.roots,[{kind:'api',id:'op'}])
 assert.equal(d.state,'partial')
 assert.doesNotMatch(JSON.stringify(d),/PRIVATE SERVICE|secret-value|src\/api.js/)
 m.endpoints.push({id:'second',source:'src/api.js'})
 const ambiguous=page(m)
 assert.deepEqual(ambiguous.roots,[])
 assert.deepEqual(ambiguous.actions.workspace.params,{tab:'Impact'})
 assert.equal(ambiguous.canSimulate,false)
 assert.ok(ambiguous.issues.some(i=>i.code==='file'))
})

test('D06 long paths retain every recorded edge within the graph budget even if expanded routes are truncated',()=>{
 const nodes=Array.from({length:320},(_,i)=>recorded('n'+i))
 const edges=nodes.slice(1).map((item,i)=>edge(nodes[i].id,item.id))
 const p=page(source(['n0'],{flow:{nodes,edges}}))
 assert.equal(p.coverage.truncated,true)
 assert.equal(p.nodes.length,nodes.length)
 assert.equal(p.edges.length,edges.length)
 assert.equal(p.selection.edgeIds.length,edges.length)
 assert.equal(p.edges.at(-1).to.id,'n319')
})

test('D06 invalid or missing work never falls back to the first graph; pending sources remain unverified',()=>{
 const m=source(['unknown'])
 m.studioDetails={flow:'later',registry:'later'}
 assert.equal(page(m).state,'pending')
 assert.equal(page(m,{change:'other'}).nodes.length,0)
 assert.equal(page(m,{change:null}).roots.length,0)
 assert.equal(page(m,{mode:'demo',change:'CHG-001'}).nodes.length,0)
 const {nodes,coverage}=page(source(['a'],{flow:{revision:'old',nodes:[recorded('a')],edges:[]}}))
 assert.equal(nodes[0].confirmed,false)
 assert.equal(coverage.staleFlow,true)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {healthIndex,healthURL,readHealth,selectHealth} from './health-model.mjs'
import {healthCounts} from './product-data.mjs'

function project(){
 const items=[
  {id:'FEAT',message:'unit · Failed',caseIds:['TC'],level:'issue'},
  {id:'FEAT',message:'integration · Incomplete mapping',level:'review'},
  {id:'B',message:'Double',level:'issue'},
  {id:'A',message:'Double',level:'issue'},
  {id:'R2',message:'Failed · runtime not recorded',level:'issue',point:32}]
 const groups=[{name:'Testing',items},{name:'Architecture',items:[]},{name:'Documentation',items:['D1','D2'].map(id=>({id,code:'empty',level:'review'}))}]
 return {targets:[{id:'W',name:'Web'},{id:'N',name:'Android'}],docs:[{id:'D1',path:'delivery.md'},{id:'D2',path:'product.md'}],
  cases:[{id:'TC',name:'Retry'}],runs:[{id:'R1',platformId:'W',caseId:'TC'},{id:'R2',platformId:'N',caseId:'TC',evidenceIds:['E2']}],
  content:{health:{groups},findings:[{id:'A',state:'Open',blocking:true,priority:'P1',platformId:'N',regressionCaseId:'TC'},{id:'B',state:'Open',priority:'P0'}],
   features:[{id:'FEAT',name:'Pinjam buku'}],testing:{caseInfo:{TC:{featureIds:['FEAT']}}},
   registry:{links:[{from:'A',to:'API',field:'targetId'}]},changePages:{items:[{id:'CHG',scope:{cases:['TC']}}]},
   environmentResults:[{caseId:'TC',runId:'R1',platformId:'W',result:'passed'},{caseId:'TC',runId:'R2',platformId:'N',result:'failed'}]}}
}
test('priority is evidence based and counts stay aligned with Overview without merging names',()=>{
 const m=project(),before=JSON.stringify(m),index=healthIndex(m)
 assert.deepEqual(index.counts,healthCounts(m.content.health.groups.flatMap(g=>g.items)))
 assert.equal(index.blockers,1)
 assert.deepEqual(index.rows.slice(0,2).map(x=>x.id),['A','B'])
 assert.ok(index.rows[0].refs.includes('API'))
 assert.equal(index.rows[0].changeList[0].id,'CHG')
 assert.equal(index.rows[1].caseIds.length,0)
 assert.equal(JSON.stringify(m),before)
})
test('target-specific rows cannot inherit a different target’s passing result',()=>{
 const index=healthIndex(project())
 assert.deepEqual(index.rows[0].outcomes.map(x=>x.result),['failed'])
 assert.deepEqual(selectHealth(index,{target:'W'}).visible.map(r=>r.id),['FEAT'])
 const matches=selectHealth(index,{q:'pinjam buku',level:'issue'})
 assert.equal(matches.active.id,'A')
 assert.deepEqual(matches.visible.find(x=>x.id==='FEAT').outcomes.map(x=>x.result),['passed','failed'])
 assert.equal(selectHealth(index,{q:'E2',target:'N'}).visible.length,3)
})
test('Back and shared URLs retain status, selected run, area, target, search and Explore context',()=>{
 const index=healthIndex(project()),selected=index.rows.find(x=>x.id==='R2').key
 const state={q:'TC',point:'14',area:'Testing',level:'issue',target:'N',selected}
 const restored=readHealth(new URLSearchParams(healthURL(state)))
 assert.deepEqual(restored,state)
 assert.equal(selectHealth(index,restored).active.id,'R2')
 assert.equal(selectHealth(index,{...state,q:'missing'}).blocks.length,0)
 assert.equal(readHealth(new URLSearchParams('level=constructor')).level,'')
})
test('repeated document rules collapse after filtering and each source remains addressable',()=>{
 const index=healthIndex(project()),state={area:'Documentation'}
 const list=selectHealth(index,state)
 assert.equal(list.blocks.length,1)
 assert.equal(list.blocks[0].length,2)
 assert.equal(selectHealth(index,{...state,q:'delivery.md'}).active.id,'D1')
 assert.equal(selectHealth(index,{level:'verified'}).blocks.length,0)
})
test('legacy checks without IDs, baseline or registry stay visible and distinct',()=>{
 const m={content:{health:{groups:[{name:'Integrity',items:['First','Other'].map(message=>({level:'unknown',message}))}]}}}
 const index=healthIndex(m)
 assert.equal(new Set(index.rows.map(x=>x.key)).size,2)
 assert.equal(index.counts.unknown,2)
 assert.equal(healthIndex({}).rows.length,0)
})

test('inline detail opens only for an explicit visible check and never silently substitutes a different result',()=>{
 const index=healthIndex(project())
 const selected=index.rows.find(x=>x.id==='R2').key
 const restore=state=>selectHealth(index,readHealth(new URLSearchParams(healthURL(state))))
 assert.equal(restore({}).expanded,undefined)
 assert.equal(restore({selected}).expanded.run.id,'R2')
 assert.equal(restore({selected,level:'review'}).expanded,undefined)
 assert.equal(restore({selected:'removed'}).expanded,undefined)
 assert.equal(restore({selected:''}).expanded,undefined)
})
test('document shortcuts match exact IDs, expose titles and preserve path searches on legacy records',()=>{
 const m=project()
 m.docs[0].title='Delivery'
 m.docs[1].id='D10'
 m.content.health.groups[2].items[1].id='D10'
 const index=healthIndex(m),area='Documentation'
 const result=selectHealth(index,{area,q:'D1'})
 assert.deepEqual(result.visible.map(x=>x.id),['D1'])
 assert.equal(result.document.title,'Delivery')
 assert.equal(result.visible[0].title,'Delivery')
 assert.equal(selectHealth(index,{area,q:'delivery.md'}).visible[0].id,'D1')
 assert.equal(selectHealth(index,{area,q:'D10'}).visible[0].title,'product.md')
 assert.equal(selectHealth(index,{q:'D1'}).visible.length,2)
 assert.equal(selectHealth(index,{area,q:'delivery'}).document,null)
})

test('Health topic URLs preserve explicit selections and Explore context across reload',()=>{
 for(const [point,area] of [['15','Documentation'],['16','Architecture'],['17','Consistency'],['18',''],['14','']]){
  const p=new URLSearchParams({point,explore_group:'3',explore_q:'API + DB',private:'ignore'})
  const state=readHealth(p)
  assert.equal(state.area,area)
  for(const next of [state,{...state,area:'',target:'N',q:'legacy'},{...state,area:'Testing',selected:'Testing/T'}]){
   const saved=new URLSearchParams(healthURL(next,p))
   assert.deepEqual(readHealth(saved),next)
   assert.equal(saved.get('explore_group'),'3')
   assert.equal(saved.get('explore_q'),'API + DB')
   assert.equal(saved.has('private'),false)
  }
 }
 assert.equal(readHealth(new URLSearchParams('point=15&check=Testing%2FT')).area,'')
})
test('Area totals track the current search and status independently of the selected area',()=>{
 const idx=healthIndex({content:{health:{groups:['Testing','Architecture'].map(name=>({name,items:[{level:'issue',message:'match'},{level:'review',message:'match'},{level:'verified',message:'other'}]}))}}})
 const s=selectHealth(idx,{area:'Testing',q:'match',level:'review'})
 assert.equal(s.total,2)
 assert.equal(s.counts.issue,1)
 assert.equal(s.visible.length,1)
 assert.equal(s.byArea.get('Architecture'),1)
})

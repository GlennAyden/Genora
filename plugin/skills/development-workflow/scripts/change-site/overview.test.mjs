import test from 'node:test'
import assert from 'node:assert/strict'
import {overview} from './overview-model.mjs'
import {attentionPage} from './overview-attention.mjs'
const domains=['Product','Experience','Engineering','Delivery','Validation','Operations']
const draft=()=>({results:domains.map(()=>({total:3,passed:0,checked:0,issues:[]}))})
function model(){
 return {schemaVersion:1,review:{domains},screens:[],content:{health:{groups:[]},testing:{caseInfo:{}},features:[]}}
}
test('attention pages preserve priority order, totals and filtered links when the queue shrinks',()=>{
 const queue=['Critical','High','Issue','Review','Review','Pending','Pending'].map((priority,i)=>({priority,href:'?item='+i}))
 const pages=[1,2,3].map(page=>attentionPage(queue,page))
 assert.deepEqual(pages.flatMap(p=>p.items),queue)
 assert.deepEqual(pages.map(({first,last})=>[first,last]),[[1,3],[4,6],[7,7]])
 assert.deepEqual([...pages[2].counts],[['Critical',1],['High',1],['Issue',1],['Review',2],['Pending',2]])
 assert.equal(attentionPage(queue.slice(0,3),3).page,1)
 assert.equal(attentionPage(queue.slice(0,1),1).pages,1)
 assert.equal(attentionPage([],2).first,0)
 assert.deepEqual(attentionPage([],2).items,[])
})
test('attention, historical activity and current work open the specific record',()=>{
 const m=model()
 m.runs=[{id:'old',caseId:'C',at:'2026-12-01T10:00:00Z',result:'failed'},{id:'new',caseId:'C',at:'2026-12-01T11:00:00Z',result:'passed'}]
 m.content.findings=[{id:'bug',name:'Bug',blocking:true,state:'Open'}]
 m.content.environmentResults=[{caseId:'C',runId:'old',result:'failed'}]
 m.content.health.groups=[{name:'Testing',items:[{level:'issue',id:'old',message:'Failed'}]}]
 const state=overview(m,draft())
 assert.deepEqual(state.recent.map(x=>x.href),['?view=Testing#run-new','?view=Testing#run-old'])
 assert.equal(state.queue.find(x=>x.id==='bug').href,'?view=Testing#finding-bug')
 assert.equal(state.queue.find(x=>x.id==='old').href,'?view=Testing#run-old')
 assert.equal(state.focus[0].href,'?view=Testing#finding-bug')
})
test('empty Review cannot hide open Health findings or duplicate a known ID',()=>{
 const m=model(),d=draft()
 m.content.health.groups=[{name:'Testing',items:[{level:'issue',id:'B',message:'Bug'},{level:'unknown'},{level:'review',message:'Review test files'}]}]
 m.content.findings=[{id:'B',name:'Bug',blocking:true,state:'Open'}]
 const state=overview(m,d)
 assert.equal(state.metrics[2][1],'1')
 assert.equal(state.counts.unknown,1)
 assert.equal(state.queue.filter(x=>x.id==='B').length,1)
 assert.equal(state.release.state,'Blocked')
 assert.equal(state.domains[4].status,'Issue')
 d.results[0].issues=['change']
 const updated=overview(m,d)
 assert.equal(updated.metrics[2][1],'1')
 assert.equal(updated.domains[0].count,1)
 assert.equal(updated.domains[1].status,'Not assessed')
})
test('one case across two targets uses the evaluated results, not the last run or a combined average',()=>{
 const m=model(),c=m.content
 m.targets=[{id:'w',name:'Web'},{id:'a',name:'Android'}]
 c.testing.caseInfo={C:{status:'Gagal',regression:true}}
 c.environmentResults=[{platformId:'w',caseId:'C',runId:'W',result:'passed',required:true},{platformId:'a',caseId:'C',runId:'A',result:'failed',required:true}]
 c.technical=[{point:32,items:[{id:'W',level:'verified'},{id:'A',level:'issue'}]}]
 c.health.groups=[{name:'Testing',items:[{id:'A',level:'issue',message:'Failed'},{id:'F',level:'issue',message:'unit · Failed',caseIds:['C']}]}]
 const state=overview(m,draft())
 assert.equal(state.metrics[3][1],'0 / 1')
 assert.equal(state.metrics[2][1],'2')
 assert.deepEqual(state.queue.map(x=>x.id),['A'])
 assert.deepEqual(state.release.platforms.map(x=>x.state),['Evidence verified','Blocked'])
 assert.equal(state.release.state,'Blocked')
 c.technical[0].items[0].level='unknown'
 assert.equal(overview(m,draft()).release.platforms[0].state,'Needs verification')
})
test('Features and tasks use their owner definitions, release proofs are scoped',()=>{
 const m=model()
 m.tasks=[{id:'a',status:'Done'},{id:'b',status:'Blocked'},{id:'c',status:'Cancelled'}]
 m.content.features=[{criteria:['K'],verified:1,taskIds:['b']},{criteria:['Z'],verified:1,taskIds:['a']}]
 m.targets=[{id:'w'},{id:'a'}]
 m.releases=[{id:'R',platformId:'w',status:'Deployed'}]
 m.content.technical=[{point:33,items:[{id:'R',level:'verified'}]}]
 const state=overview(m,draft())
 assert.equal(state.metrics[0][1],'1 / 2')
 assert.equal(state.metrics[1][1],'1 / 2')
 assert.equal(state.release.distributionState,'Unverified')
 assert.equal(state.release.platforms[1].evidence.length,0)
 assert.equal(state.domains[3].count,1)
})
test('active changes are scoped, prioritized and capped. Activity uses only valid dates',()=>{
 const m=model()
 m.events=Array.from({length:7},(_,i)=>({id:'E'+i,name:'event '+i,at:'2026-01-0'+(i+1),version:'1.0.0'}))
 m.content.memory={timeline:[...m.events,{name:'undated',at:'invalid'}]}
 m.tasks=[{id:'b',status:'Blocked',depends:['a','a']}]
 m.content.changePages={items:[{id:'closed',status:'Done'},...m.events.map(x=>({...x,status:'In Progress',scope:{tasks:x.id==='E1'?['b']:[]}}))]}
 const state=overview(m,draft())
 assert.deepEqual(state.focus.map(x=>x.id),['E1','E6','E5'])
 assert.equal(state.focus[0].dependencies,1)
 assert.equal(state.recent.length,5)
 assert.equal(state.recent[0].name,'event 6')
 assert.equal(state.version,null)
})
test('fresh, legacy and UI-free sources are read without mutation or invented readiness',()=>{
 const m=model()
 assert.equal(overview(m,draft()).setup,true)
 delete m.schemaVersion
 m.history=['Earlier activity']
 m.screens=[{id:'S',status:'Done',evidence:'record'}]
 const old=JSON.stringify(m)
 const state=overview(m,draft())
 assert.equal(state.metrics[0][1],'1 / 1')
 assert.equal(state.metrics[3][1],'—')
 assert.equal(state.release.state,'Not assessed')
 assert.equal(state.recent[0].at,undefined)
 assert.equal(JSON.stringify(m),old)
 m.screens=[]
 m.content.hasUI=false
 assert.ok(!overview(m,draft()).actions.some(x=>x.href.includes('Experience')))
})
test('approved and pending designs are kept distinct',()=>{
 const m=model()
 m.screens=[{id:'S1',designPhase:'Awaiting Selection'},{id:'S2',designPhase:'Approved',designStatus:'Approved'}]
 const state=overview(m,draft())
 assert.deepEqual(state.queue.map(x=>x.id),['S1'])
 assert.equal(state.focus[0].id,'S1')
})

test('unknown legacy states are not inferred as incomplete work or failed design approval',()=>{
 const m=model()
 delete m.schemaVersion
 m.tasks=[{id:'T01',status:'Dipetakan'}]
 m.screens=[{id:'S',views:[{design:'existing.png'}]}]
 const d=overview(m,draft())
 assert.equal(d.release.state,'Not assessed')
 assert.equal(d.metrics[1][1],'1')
 assert.equal(d.focus[0].status,'Status not mapped')
})
test('product identity never inherits Studio version, and recommendations give specific next steps',()=>{
 const m=model()
 m.projectVersion='0.3.1'
 m.updatedAt='2026-12-12T09:00:00Z'
 m.targets=[{id:'android',name:'Android'}]
 m.content.findings=[{id:'FND-A',state:'Open',name:'Duplicate',regressionCaseId:'TC-A',blocking:true,platformId:'android'}]
 const d=overview(m,draft())
 assert.equal(d.setup,false)
 assert.equal(d.focus[0].id,'FND-A')
 assert.equal(d.version,m.projectVersion)
 assert.equal(d.updated,m.updatedAt)
 assert.match(d.actions[0].label,/FND-A.*TC-A/)
})

test('an Experience documentation warning cannot trigger a design recommendation',()=>{
 const m=model()
 m.docs=[{id:'DOC',url:'experience.html'}]
 m.review.docs=[{key:'experience',url:'experience.html'}]
 m.content.health.groups=[{name:'Documentation',items:[{id:'DOC',level:'review',message:'Missing text'}]}]
 m.screens=[{id:'S1',name:'Catalog',designPhase:'Draft'}]
 const before=overview(m,draft())
 assert.equal(before.domains[1].count,1)
 assert.ok(!before.actions.some(x=>x.label.includes('design')))
 m.screens[0].designPhase='Awaiting Selection'
 assert.ok(overview(m,draft()).actions.some(x=>x.label.includes('design for Catalog')))
})

test('readiness and completion open the affected checklist instead of a general testing table',()=>{
 const m=model()
 m.content.features=[{id:'F1',criteria:[],taskIds:[],readiness:{ready:true,done:false}},{id:'F2',criteria:[],taskIds:[],readiness:{ready:false,done:false}}]
 const {release}=overview(m,draft())
 for(const [label,id] of [['Feature readiness','F2'],['Feature completion','F1']]){
  const query=new URLSearchParams(release.gates.find(row=>row.label===label).href)
  assert.equal(query.get('ft_preview'),id)
  assert.equal(query.get('ft_detail'),'readiness')
 }
})

test('first action advances from prose to structured data without implying verification',()=>{
 const m=model(),start=()=>overview(m,draft()).focus[0]
 assert.equal(start().name,'Define the product brief')
 m.review.docs=[{key:'product',sections:[{blocks:[{type:'text',text:'A short brief'}]}]}]
 assert.equal(start().name,'Map your first feature')
 m.content.features=[{id:'FEAT-001',name:'Borrow',criteria:[],taskIds:[],readiness:{ready:false,done:false}}]
 assert.equal(start().name,'Define a requirement')
 m.requirements=[{id:'REQ-001',featureId:'FEAT-001'}]
 assert.equal(start().name,'Add acceptance criteria')
 m.criteria=[{id:'AC-001',requirementId:'REQ-001'}]
 m.capabilities=['api'];m.content.hasUI=false
 assert.equal(start().href,'?view=Integration')
 m.content.hasUI=true
 assert.equal(start().href,'?view=Experience')
 m.content.integrity={blocked:true}
 assert.equal(overview(m,draft()).setup,false)
 delete m.content.integrity
 m.content.findings=[{id:'F',state:'Open',blocking:true}]
 assert.equal(start().id,'F')
 assert.equal(overview(m,draft()).setup,false)
})

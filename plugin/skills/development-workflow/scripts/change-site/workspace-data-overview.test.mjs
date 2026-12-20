import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'

const summary=model=>workspaceData(model).overview

test('Overview distinguishes missing, deferred, empty and partial sources on the same snapshot',()=>{
 const source={studioDetails:{testing:'later',health:'later',memory:'later',technical:'later'},content:{}}
 const before=summary(source)
 assert.equal(before.snapshot.tests,null)
 assert.equal(before.snapshot.openIssues,null)
 assert.equal(before.availability.tasks,'unavailable')
 for(const key of ['tests','issues','activity','platforms'])assert.equal(before.availability[key],'pending')
 source.content={testing:{caseInfo:{}},health:{groups:[]},memory:{timeline:[]},technical:[]}
 const empty=summary(source)
 assert.equal(empty.snapshot.tests,0)
 assert.equal(empty.snapshot.openIssues,0)
 for(const key of ['tests','issues','activity'])assert.equal(empty.availability[key],'empty')
 source.cases=[{id:'named'},{id:'unassessed'}]
 source.content.testing.caseInfo={named:{status:'Lulus'},imported:{status:'Gagal'}}
 const partial=summary(source)
 assert.equal(partial.snapshot.tests,3)
 assert.equal(partial.passedTests,null)
 assert.equal(partial.availability.tests,'partial')
 assert.equal(partial.release.state,'Blocked')
 source.content.testing.caseInfo.unassessed={status:'Lulus'}
 assert.equal(summary(source).passedTests,2)
})

test('Overview counts shared tasks once and only selects eligible work in each scope',()=>{
 const tasks=[{id:'done',status:'Selesai',milestone:'Prepare'},
  {id:'now',status:'Sedang dikerjakan',depends:['done'],featureIds:['a','b'],milestone:'Build'},
  {id:'after',status:'Planned',depends:['now'],milestone:'Ship'},
  {id:'old',status:'Cancelled',milestone:'Retired'}]
 const items=[{id:'first',priority:'High',status:'In progress',scope:{tasks:['done','now','now']}},
  {id:'second',priority:'Low',status:'Planned',scope:{tasks:['after','not-recorded']}}]
 const data=summary({tasks,content:{changePages:{items}}})
 assert.equal(data.snapshot.activeWork,1)
 assert.equal(data.progress.total,3)
 assert.equal(data.progress.cancelled,1)
 assert.equal(data.focus[0].progress.percent,50)
 assert.deepEqual(data.focus[0].taskIds,['done','now'])
 assert.equal(data.focus[0].nextTask.id,'now')
 assert.equal(data.focus[1].nextTask,null)
 assert.equal(data.focus[1].progress.percent,null)
 assert.deepEqual(data.milestones.map(row=>row.name),['Prepare','Build','Ship'])
})

test('Overview does not resolve duplicate IDs to the last task, case or target',()=>{
 const data=summary({targets:[{id:'dup',name:'One'},{id:'dup',name:'Two'}],
  tasks:[{id:'wait',depends:['duplicate'],status:'Planned'},
   {id:'duplicate',status:'In progress'},{id:'duplicate',status:'Done'}],
  cases:[{id:'check'},{id:'check'}],content:{testing:{caseInfo:{check:{status:'Lulus'}}},
   environmentResults:[{platformId:'dup',caseId:'check',result:'passed'}]}})
 assert.equal(data.nextTask,null)
 assert.equal(data.focus[0].nextTask,null)
 assert.equal(data.progress.percent,null)
 assert.equal(data.snapshot.tests,1)
 assert.equal(data.passedTests,null)
 assert.deepEqual(data.release.platforms,[])
 for(const key of ['tasks','tests','platforms'])assert.equal(data.availability[key],'partial')
})

test('Overview keeps stale review, missing groups and dated activity distinct from checked work',()=>{
 const review={id:'source',revision:'latest',domains:['Product','Experience','Delivery'],groups:[['a'],[]],
  saved:{schema:1,project:'source',revision:'old',checks:{a:{state:'Lulus',note:'Earlier'}}}}
 const data=summary({review,history:['Earlier release'],events:[
  {id:'newer',name:'Newer',at:'2025-06-24'},{id:'unknown',name:'Undated',at:'unspecified'},
  {id:'earlier',name:'Earlier',at:'2025-06-23'}]})
 assert.equal(data.availability.domains,'partial')
 assert.equal(data.domains[0].passed,0)
 assert.equal(data.domains[1].total,0)
 assert.equal(data.domains[2].total,null)
 assert.equal(data.domains[2].status,null)
 assert.deepEqual(data.recent.map(x=>x.id),['newer','earlier'])
 const legacy=summary({history:['First','Second']})
 assert.deepEqual(legacy.recent.map(x=>x.name),['Second','First'])
 assert.ok(legacy.recent.every(x=>x.at===null))
})

test('Overview handles long reverse-ordered work chains and redacts unsafe detail links',()=>{
 const tasks=Array.from({length:1500},(_,i)=>({id:'t'+i,status:i?'Planned':'Done',depends:i?['t'+(i-1)]:[]})).reverse()
 const data=summary({tasks,docs:[{id:'D',url:'https://outside.invalid/project'}],
  content:{health:{groups:[{name:'Documentation',items:[{id:'D',message:'C:/Users/sample/details.txt',level:'issue'}]}]}}})
 assert.equal(data.tasks.length,tasks.length)
 assert.equal(data.nextTask.id,'t1')
 assert.equal(data.attention[0].href,null)
 assert.equal(data.findings[0].name,'D')
 assert.doesNotMatch(JSON.stringify(data),/outside\.invalid|details\.txt/)
})

test('Overview counts applicable checks on both sides of the domain meter',()=>{
 const review={id:'scope',revision:'v1',domains:['Product','Delivery','Operations'],groups:[['a','b'],['c','d'],['e']],
  saved:{schema:1,project:'scope',revision:'v1',checks:{
   a:{state:'Lulus',note:'Accepted'},b:{state:'Tidak berlaku',note:'Outside scope'},
   c:{state:'Tidak berlaku',note:'Manual delivery'},e:{state:'Tidak berlaku',note:'No service'}}}}
 const {overview,quality}=workspaceData({review})
 assert.deepEqual(overview.domains.map(d=>[d.checked,d.total,d.status]),[
  [1,1,'Checks passed'],[0,1,'Not assessed'],[0,0,'Not applicable']])
 assert.equal(quality.review.groups[0].items.length,2)
})

test('Overview milestone details match the task denominator while retaining cancelled history',()=>{
 const data=summary({tasks:[{id:'open',status:'Planned',milestone:'Package'},
  {id:'dropped',status:'Cancelled',milestone:'Package'}]})
 const [phase]=data.milestones
 assert.deepEqual(phase.taskIds,['open'])
 assert.equal(phase.taskIds.length,phase.progress.total)
 assert.equal(phase.progress.cancelled,1)
 assert.equal(data.tasks.length,2)
})

test('Overview uses open findings only until a Health inventory is supplied',()=>{
 const model={findings:[{id:'issue',state:'Open',blocking:true}]}
 assert.equal(summary(model).snapshot.openIssues,1)
 model.content={health:{groups:[]}}
 const {overview,quality}=workspaceData(model)
 assert.equal(overview.snapshot.openIssues,quality.health.counts.issue)
 assert.deepEqual(overview.findings,[])
 assert.equal(overview.release.state,'Blocked')
 assert.ok(overview.attention.some(item=>item.id==='issue'))
})

test('Overview projects only explicit case links to uniquely declared cases on every task surface',()=>{
 const source={cases:[{id:'z'},{id:'a'},{id:'dup'},{id:'dup'}],
  content:{testing:{caseInfo:{metadata:{status:'Lulus'}}}},
  tasks:[{id:'now',status:'In progress',milestone:'Check',caseIds:['z','a','dup','missing','metadata','z']},
   {id:'later',status:'Planned',milestone:'Check',depends:['now'],relatedIds:['a']}]}
 const data=summary(source)
 for(const task of [data.tasks[0],data.activeTasks[0],data.nextTask,data.focus[0].nextTask,data.milestones[0].nextTask])
  assert.deepEqual(task.caseIds,['z','a'])
 assert.deepEqual(data.tasks[1].caseIds,[])
 assert.equal(source.tasks[0].caseIds.length,6)
})

test('Overview resolves target and calendar deadline independently within each milestone',()=>{
 const targets=[{id:'ios'},{id:'desk'},{id:'ambiguous'},{id:'ambiguous'}]
 const tasks=[
  ['First','ios','2028-02-29'],['First','ios','2028-02-29'],['First','desk','2028-01-01','Cancelled'],
  ['Second','desk','2028-03-01T19:00:00+07:00'],['Second'],
  ['Conflicting targets','ios','2028-04-01'],['Conflicting targets','desk','2028-04-01'],
  ['Conflicting dates','ios','2028-05-02'],['Conflicting dates','ios','2028-05-03'],
  ['Invalid','missing','2027-02-29'],['Unknown','ambiguous','next month'],['ios 2028-06-01']
 ].map(([milestone,targetId,dueAt,status='Planned'],i)=>({id:'task-'+i,milestone,targetId,dueAt,status}))
 const {milestones}=summary({targets,tasks})
 assert.deepEqual(milestones.map(row=>[row.name,row.targetId,row.dueAt]),[
  ['First','ios','2028-02-29'],['Second','desk','2028-03-01T19:00:00+07:00'],
  ['Conflicting targets',null,'2028-04-01'],['Conflicting dates','ios',null],
  ['Invalid',null,null],['Unknown',null,null],['ios 2028-06-01',null,null]])
})

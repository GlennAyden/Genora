import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectRoadmap} from './development-data.mjs'
import {phaseRequired} from './phase-review.mjs'
import {statusLabel} from './ui-status.mjs'

const road=(input,options)=>developmentData(input,{page:'roadmap',...options}).roadmap
const demo=change=>road(developmentDemo(),{change,mode:'demo'})
const model=(tasks,items=[])=>({id:'service',tasks,content:{revision:'r1',changePages:{items}}})
const group=(data,id)=>data.groups.find(g=>g.id===id)
const task=(data,id)=>data.tasks.find(t=>t.id===id)
const visible=(data,filters)=>selectRoadmap(data,filters).selection.visibleIds

test('D03-T01 counts active work once and keeps the unassigned archive accessible',()=>{
 const data=developmentData(developmentDemo(),{mode:'demo'}),d=data.roadmap
 assert.equal(d.scope.kind,'project')
 assert.deepEqual(d.summary.progress,data.overview.projectProgress)
 assert.deepEqual(d.summary.progress,{done:11,total:41,unknown:0,cancelled:1,percent:27})
 assert.equal(d.summary.remaining,30)
 assert.equal(d.summary.recordCount,42)
 assert.equal(new Set(d.groups.flatMap(g=>g.taskIds)).size,42)
 assert.deepEqual(group(d,'ARC').taskIds,['X01'])
 assert.equal(task(d,'X01').destination.params.task,'X01')
 assert.equal(task(d,'X01').destination.params.change,undefined)
 assert.deepEqual(visible(d,{status:'cancelled'}),['X01'])
 assert.deepEqual(visible(d,{ungrouped:true}),['T10','X01'])
 assert.equal(group(d,'M04').name,'Subject selection')
 assert.equal(group(d,'M04').changeId,'CHG-002')
})

test('D03-T02 a scoped roadmap has a separate denominator and preserves the three milestones and ungrouped task',()=>{
 const d=demo('CHG-001')
 assert.equal(d.scope.label,'Continue learning')
 assert.deepEqual(d.summary.progress,{done:6,total:10,unknown:0,cancelled:0,percent:60})
 assert.deepEqual(d.groups.map(g=>[g.id,g.progress.done,g.progress.total]),
  [['M01',3,3],['M02',3,5],['M03',0,1],['UNG',0,1]])
 assert.deepEqual(visible(d,{ungrouped:true}),['T10'])
 assert.equal(group(d,'M01').stage,'Requirements')
 assert.equal(group(d,'M02').name,'Progress sync')
 assert.equal(group(d,'M02').stage,'Implementation')
 assert.equal(group(d,'M03').name,'Playback validation')
 assert.equal(group(d,'M02').destination.params.change,'CHG-001')
 assert.equal(d.summary.remaining,4)
 assert.equal(task(d,'T15'),undefined)
 assert.ok(d.edges.some(e=>e.from==='T07'&&e.to==='T15'&&e.external))
})

test('D03-T03 the reopened task links to its current attempt, not the failed attempt, with both consumers visible',()=>{
 const d=demo()
 const current=task(d,'T07')
 assert.equal(current.label,'Reopened')
 assert.equal(current.status,'In progress')
 assert.equal(current.target,'Mobile')
 assert.deepEqual(current.consumers,['T08','T15'])
 assert.deepEqual(current.attempts.map(a=>[a.id,a.current]),[['01',false],['02',true]])
 assert.deepEqual(current.destination.params,{task:'T07',change:'CHG-001',attempt:'02'})
 assert.equal(current.destination.page,'task-detail')
 assert.deepEqual(d.plan.implementation.params,current.destination.params)
 assert.equal(d.plan.destination.page,'planning')
 assert.equal(d.plan.activeTask,'T07')
 assert.match(d.plan.reason,/7\/10 to 6\/10/)
 assert.deepEqual(visible(d,{status:'reopened'}),['T07'])
 assert.deepEqual(visible(d,{status:'blocked'}),['T08','T15'])
 assert.deepEqual(group(d,'M02').taskIds.map(id=>[task(d,id).label,task(d,id).depends[0],task(d,id).target]),
  [['Done','T03','Data'],['Done','T04','Web'],['Done','T05','Web'],
   ['Reopened','T06','Mobile'],['Blocked','T07','Web + Mobile']])
})

test('D03-T04 intersect filters without altering scope totals, source records or dependency order',()=>{
 const d=demo('CHG-001'),original=structuredClone(d)
 const blocked=selectRoadmap(d,{milestone:'M02',status:'blocked'})
 assert.deepEqual(blocked.selection.visibleIds,['T08'])
 assert.equal(blocked.summary.matched,1)
 assert.equal(blocked.summary.progress.percent,60)
 assert.equal(group(blocked,'M02').progress.total,5)
 assert.equal(visible(blocked,{query:'missing'}).length,0)
 assert.deepEqual(visible(blocked,{status:'all',query:' T07 '}),['T07'])
 assert.deepEqual(visible(d,{milestone:'M02',status:'done'}),['T04','T05','T06'])
 assert.equal(visible(d,{status:'open'}).length,4)
 const sorted=selectRoadmap(d,{sort:'most-open'})
 assert.equal(sorted.groups[0].id,'M02')
 assert.deepEqual(visible(sorted,{sort:'order'}),d.scope.taskIds)
 assert.deepEqual(visible(d,{milestone:'M02',sort:'name'}),['T04','T06','T08','T05','T07'])
 assert.deepEqual(d,original)
})

test('D03-T05 cyclic, missing, cancelled and external prerequisites stay distinguishable',()=>{
 const raw=[
  {id:'one',milestone:'first',status:'Planned',depends:['two']},
  {id:'two',milestone:'second',status:'Planned',depends:['one']},
  {id:'unassigned',status:'Planned',depends:['missing']},
  {id:'old',status:'Cancelled'},
  {id:'queued',status:'Planned',depends:['old']},
  {id:'consumer',status:'Planned',depends:['two']}]
 const d=road(model(raw))
 assert.equal(d.tasks.length,6)
 assert.equal(d.edges.filter(e=>e.issue==='Dependency cycle').length,2)
 assert.equal(d.edges.find(e=>e.to==='consumer').issue,null)
 assert.ok(group(d,'first').orderConflict&&group(d,'second').orderConflict)
 assert.match(task(d,'unassigned').blockedReason,/Missing/)
 assert.match(task(d,'queued').blockedReason,/Cancelled/)
 assert.equal(task(d,'unassigned').destination.params.change,undefined)
 assert.ok(d.tasks.every(t=>!t.available))
 assert.equal(d.summary.remaining,5)
})

test('D03-T06 rounded 100 percent does not complete 199 out of 200 or enable an implementation',()=>{
 const tasks=Array.from({length:200},(_,i)=>({id:'job-'+i,milestone:'Import',status:i<199?'Done':'Planned'}))
 const d=road(model(tasks))
 assert.equal(d.summary.progress.percent,100)
 assert.equal(d.summary.complete,false)
 assert.equal(d.summary.remaining,1)
 assert.equal(d.plan,null)
})

test('D03 explicit missing scopes do not fall back to the project; legacy and unreported totals stay distinct',()=>{
 const m=model([{id:'lone',status:'Selesai'}],[{id:'legacy',status:'Planned'}])
 const missing=road(m,{change:'missing'})
 assert.equal(missing.scope.valid,false)
 assert.equal(missing.summary.recordCount,null)
 assert.deepEqual(missing.tasks,[])
 assert.equal(road(m,{change:'legacy'}).summary.recordCount,null)
 assert.equal(road(m).summary.progress.done,1)
 assert.equal(road({}).summary.progress,null)
 assert.equal(road({studioDetails:{tasks:'later'}}).state,'pending')
 assert.equal(road(model([])).summary.recordCount,0)
 const unknown=road(model([{id:'custom',status:'Deferred'}]))
 assert.equal(unknown.summary.progress.unknown,1)
 assert.equal(unknown.summary.remaining,null)
 assert.equal(unknown.summary.progress.percent,null)
})

test('D03 cancelled-only legacy work has zero remaining tasks, no percentage and no active phase',()=>{
 const old={id:'old',status:'Dibatalkan',milestone:'Past',criterionIds:['criterion'],relatedIds:['operation']}
 const cancelled=road(model([old]))
 assert.deepEqual(cancelled.summary.progress,{done:0,total:0,unknown:0,cancelled:1,percent:null})
 assert.equal(cancelled.summary.complete,false)
 assert.equal(cancelled.summary.remaining,0)
 assert.deepEqual(visible(cancelled,{status:'cancelled'}),['old'])
 assert.deepEqual(visible(cancelled,{status:'open'}),[])
 assert.equal(statusLabel(old.status),'Cancelled')
 assert.equal(phaseRequired({schemaVersion:1},[old]),false)
 assert.equal(old.status,'Dibatalkan')
})

test('D03 mixed legacy cancellations agree across scopes and cannot satisfy a prerequisite',()=>{
 const tasks=[{id:'finished',status:'Selesai'},{id:'withdrawn',status:'Dibatalkan'},
  {id:'cancelled',status:'Cancelled'},{id:'pending',status:'Direncanakan',depends:['withdrawn']}]
 const input=model(tasks,[{id:'work',status:'In progress',taskIds:tasks.map(t=>t.id)}])
 const before=structuredClone(input)
 const data=developmentData(input,{change:'work'})
 const expected={done:1,total:2,unknown:0,cancelled:2,percent:50}
 assert.deepEqual(data.overview.projectProgress,expected)
 assert.deepEqual(data.allDevelopments.items[0].progress,expected)
 assert.deepEqual(data.roadmap.summary.progress,expected)
 assert.equal(data.roadmap.summary.remaining,1)
 assert.equal(task(data.roadmap,'pending').available,false)
 assert.equal(data.roadmap.edges[0].issue,'Cancelled prerequisite')
 assert.deepEqual(input,before)
})

test('D03 shared task has an owner only after an explicit selection and impact alone never becomes ownership',()=>{
 const tasks=[{id:'shared',status:'In progress',milestone:'Core'},{id:'related',status:'Planned'}]
 const m=model(tasks,[{id:'A',taskIds:['shared'],scope:{tasks:['shared','related']}},{id:'B',taskIds:['shared']}])
 const d=road(m)
 assert.equal(d.summary.recordCount,2)
 assert.equal(task(d,'shared').changeId,null)
 assert.deepEqual(task(d,'shared').changeIds,['A','B'])
 assert.equal(task(d,'related').changeId,null)
 assert.deepEqual(road(m,{change:'A'}).scope.taskIds,['shared'])
 assert.equal(task(road(m,{change:'B'}),'shared').destination.params.change,'B')
})

test('D03 milestone fields require identical active members and unambiguous dates and targets',()=>{
 const m=model([{id:'one',status:'Planned',milestone:'Deploy',targetId:'a',dueAt:'2027-08-01'},
  {id:'two',status:'Planned',milestone:'Deploy',targetId:'b',dueAt:'2027-09-01'}],[{id:'A',taskIds:['one']}])
 m.targets=[{id:'a',name:'Service'},{id:'b',name:'Worker'}]
 assert.equal(group(road(m),'Deploy').dueAt,null)
 assert.equal(group(road(m),'Deploy').targetId,null)
 m.tasks[1].targetId='a'
 m.tasks[1].dueAt='2027-08-01'
 assert.equal(group(road(m),'Deploy').dueAt,'2027-08-01')
 assert.equal(group(road(m),'Deploy').targetId,'a')
 assert.equal(group(road(m,{change:'A'}),'Deploy').dueAt,null)
})

test('D03 task details, evidence search and read-only projections reject ambiguous IDs and private locations',()=>{
 const m=model([{id:'dup',name:'first'},{id:'dup',name:'second'},
  {id:'service',status:'Planned',name:'Update',depends:['dup'],steps:['token=private-value','Review report'],evidenceIds:['proof']}])
 m.evidence=[{id:'proof',name:'C:\\Users\\private-person\\proof.txt'}]
 const before=structuredClone(m)
 const d=road(m,{offline:true,mode:'static'})
 assert.equal(d.tasks.length,1)
 assert.equal(d.summary.progress.percent,null)
 assert.equal(task(d,'service').available,false)
 assert.ok(d.edges[0].issue)
 assert.deepEqual(visible(d,{query:'review report'}),['service'])
 assert.doesNotMatch(JSON.stringify(d),/private-person|private-value/)
 assert.deepEqual(m,before)
})

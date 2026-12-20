import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo} from './development-data.mjs'
import {workspaceData} from './workspace-data.mjs'

const overview=(model,options)=>developmentData(model,options).overview
const example=options=>overview(developmentDemo(),{mode:'demo',...options})
const one=(tasks,items,content={})=>({id:'project',title:'Local project',tasks,content:{revision:'v1',changePages:{items},...content}})

test('D01-T01 counts work once, including blocked work within Active, independently of task progress',()=>{
 const d=example()
 assert.deepEqual(d.summary,{all:11,draft:0,active:4,blocked:1,planned:7,completed:0,cancelled:0,other:0})
 assert.equal(new Set([...d.active,...d.planned].map(w=>w.id)).size,11)
 assert.deepEqual(d.active.map(w=>[w.id,w.progress.done,w.progress.total]),[
  ['CHG-001',6,10],['CHG-002',1,4],['CHG-004',3,3],['CHG-005',1,3]])
 assert.equal(d.active.find(w=>w.id==='CHG-004').status,'Needs review')
 assert.equal(d.focus.source,'recorded')
})

test('D01-T02 records step and attempt independently, never resuming a past attempt',()=>{
 const d=example({change:'CHG-001',task:'T07',attempt:'01'})
 assert.equal(d.focus.source,'selected')
 assert.equal(d.focus.stepId,'S3')
 assert.equal(d.taskPeek.step,'Connect mobile client')
 assert.deepEqual([d.taskPeek.stepPosition,d.taskPeek.stepTotal],[3,4])
 assert.deepEqual(d.taskPeek.attempts.map(row=>[row.id,row.status,row.current]),[['01','Failed',false],['02','Retest',true]])
 assert.equal(d.focus.attemptId,'02')
 assert.equal(d.actions.continue.page,'implementation')
 assert.deepEqual(d.actions.continue.params,{change:'CHG-001',task:'T07',attempt:'02'})
 assert.equal(d.actions.detail.page,'task-detail')
 assert.equal(d.actions.request.page,'discovery')
 assert.equal(d.actions.plan.page,'planning')
 assert.equal(d.focus.lastProof,null)
})

test('D01-T03 distinguishes project and work scope, preserving aggregate fields supplied by Workspace',()=>{
 const model=developmentDemo(),workspace=workspaceData(model)
 const d=overview(model,{workspace,mode:'demo'})
 assert.deepEqual(d.actions.roadmap.params,{change:'CHG-001'})
 assert.equal(d.focus.progress.percent,60)
 assert.deepEqual(d.projectProgress,{done:11,total:41,unknown:0,cancelled:1,percent:27})
 assert.equal(d.upcoming[0].name,'Cross-device resume')
 assert.equal(d.upcoming[0].dueAt,null)
 assert.equal(d.dependencies[0].title,'Progress API')
 assert.equal(d.dependencies[0].destination.area,'workspace')
 assert.strictEqual(d.projectHealth,workspace.quality.health)
 assert.strictEqual(d.release,workspace.releases.readiness)
})

test('D01-T04 explicit reasons take precedence over derived blocked notices, without combining platforms',()=>{
 const model=developmentDemo()
 const d=overview(model)
 assert.equal(d.queue.length,4)
 assert.equal(new Set(d.queue.map(x=>x.id)).size,4)
 assert.deepEqual(d.queue.map(x=>x.ref.id),['CHG-002','AC-2','CHG-004','CHG-005'])
 assert.equal(d.queue[0].destination.page,'design-decision')
 const entry=model.content.development.attention[1]
 model.content.development.attention.push({...entry},{...entry,platformId:'web'})
 assert.deepEqual(overview(model).queue.filter(x=>x.ref.id==='AC-2').map(x=>x.target.platformId),['mobile','web'])
})

test('D01-T05 web activity does not establish mobile proof, and waiting for a decision has its own action',()=>{
 const d=example()
 assert.equal(d.activity[0].label,'Web retest passed')
 assert.equal(d.activity[0].target.platformId,'web')
 assert.equal(d.queue[1].target.platformId,'mobile')
 assert.equal(d.queue[1].destination.page,'final-validation')
 const decision=example({change:'CHG-002'})
 assert.equal(decision.focusState.kind,'decision')
 assert.equal(decision.actions.continue.page,'design-decision')
 assert.equal(decision.actions.roadmap.params.change,'CHG-002')
 assert.equal(decision.taskPeek.task,null)
})

test('D01-T06 unreported, deferred, recorded empty and ambiguous inputs have distinct states',()=>{
 const unknown=overview({})
 assert.equal(unknown.summary.all,null)
 assert.equal(unknown.availability.work,'unavailable')
 assert.equal(unknown.release,null)
 const pending=overview({studioDetails:{changePages:'later',health:'later'}})
 assert.equal(pending.availability.work,'pending')
 assert.equal(pending.availability.queue,'pending')
 const empty=overview(one([],[]))
 assert.equal(empty.summary.all,0)
 assert.equal(empty.availability.work,'empty')
 assert.equal(empty.focus,null)
 const task={id:'shared',name:'One task',status:'In Progress'}
 const model=one([task],['A','B'].map(id=>({id,status:'In progress',directIds:['shared']})))
 const conflict=overview(model)
 assert.equal(conflict.focusState.kind,'conflict')
 assert.equal(conflict.actions.continue,null)
 assert.equal(conflict.focus,null)
 assert.equal(overview(model,{change:'B'}).focus.changeId,'B')
 assert.equal(overview(model,{task:'shared'}).focus,null)
})

test('D01 scoped legacy links never become inferred ownership or permission to execute',()=>{
 const task={id:'service',name:'Sync report',status:'Sedang dikerjakan',steps:['Inspect log']}
 const model=one([task],[{id:'legacy',title:'API change',status:'Sedang dikerjakan',scope:{tasks:['service']}}])
 const d=overview(model)
 assert.equal(d.active[0].progressBasis,'scope')
 assert.equal(d.active[0].progress.total,1)
 assert.equal(d.actions.continue.page,'development-path')
 assert.equal(d.taskPeek.task,null)
 assert.equal(d.release,null)
 const standalone=overview({tasks:[task]})
 assert.equal(standalone.focus.taskId,'service')
 assert.equal(standalone.focus.changeId,null)
 assert.equal(standalone.taskPeek.step,null)
 assert.equal(standalone.actions.continue.page,'task-detail')
})

test('D01 invalid combinations, foreign snapshot and duplicate keys cannot resolve to arbitrary records',()=>{
 for(const request of [{change:'absent'},{change:'CHG-002',task:'T07'},{attempt:'02'},{task:'T07',attempt:'missing'}]){
  const d=example(request)
  assert.equal(d.focusState.kind,'conflict')
  assert.equal(d.actions.continue,null)
 }
 const duplicate=one([{id:'dup'},{id:'dup'}],[{id:'A'},{id:'A'}])
 assert.equal(overview(duplicate).availability.work,'partial')
 const local=one([],[])
 const data=developmentData(local,{workspace:workspaceData(developmentDemo()),offline:true,mode:'static'})
 assert.equal(data.project.id,'project')
 assert.equal(data.snapshot.offline,true)
 assert.equal(data.snapshot.mode,'static')
 assert.equal(data.overview.summary.all,0)
 assert.equal(data.overview.queue.length,0)
})

test('D01 same-time conflicting transitions cannot select the winning stage',()=>{
 const model=one([],[{id:'A',status:'In progress',events:['e1','e2']}])
 model.events=['Planning','Implementation'].map((toStage,i)=>({id:'e'+(i+1),toStage,at:'2026-12-20T09:00:00Z'}))
 const d=overview(model,{change:'A'})
 assert.equal(d.focusState.kind,'conflict')
 assert.equal(d.actions.continue,null)
 assert.ok(d.issues.some(x=>x.code==='ambiguous-transition'))
})

test('D01 does not expose private input or mutate user data, and demo sessions do not share changes',()=>{
 const seed=developmentDemo()
 const item=seed.content.changePages.items[0]
 item.requestExcerpt='api_key=private-request'
 item.summary='C:\\Users\\person\\project'
 seed.content.development.attention[0].impact='credential=private-note'
 const original=structuredClone(seed)
 const projection=developmentData(seed,{mode:'demo'})
 assert.deepEqual(seed,original)
 assert.doesNotMatch(JSON.stringify(projection),/private-request|private-note|person/)
 seed.tasks[0].status='Cancelled'
 assert.equal(developmentDemo().tasks[0].status,'Done')
 assert.equal(projection.snapshot.updatedAt,seed.updatedAt)
})

test('D01 blocks completion when prerequisites are missing and preserves unrecognized work',()=>{
 const model=one([{id:'t',name:'Worker',status:'In progress',depends:['missing']}],
  [{id:'a',status:'In progress',directIds:['t'],stage:'Implementation'},{id:'other',status:'Project custom'}])
 const d=overview(model,{change:'a'})
 assert.equal(d.focusState.kind,'blocked')
 assert.equal(d.summary.other,1)
 assert.equal(d.actions.continue.page,'task-detail')
 assert.equal(d.dependencies[0].destination,null)
})

test('D01 requires matching evidence for the focused case, current attempt, platform and revision',()=>{
 const model=developmentDemo()
 const task=model.tasks.find(t=>t.id==='T07')
 task.caseIds=['TC-1']
 task.platformId='web'
 model.runs[0].attemptId='02'
 assert.equal(overview(model).focus.lastProof?.ref.id,'WEB-PROOF')
 task.platformId='mobile'
 assert.equal(overview(model).focus.lastProof,null)
 task.platformId='web'
 model.runs[0].attemptId='01'
 assert.equal(overview(model).focus.lastProof,null)
 model.runs[0].attemptId='02'
 model.content.revision='r19'
 assert.equal(overview(model).focus.lastProof,null)
 assert.equal(overview(model).activity[0].target.revision,'r18')
})

test('D01 project activity with no date cannot displace dated events and unresolved references remain partial',()=>{
 const model=one([{id:'real',status:'Done'}],[{id:'change',status:'Planned',taskIds:['real','absent'],events:['later','unknown']}])
 model.events=[{id:'unknown',name:'Undated'},{id:'later',name:'Published notes',at:'2026-12-20T12:00:00Z'}]
 const d=overview(model)
 assert.equal(d.activity[0].event.id,'later')
 assert.equal(d.activity[0].destination.params.change,'change')
 assert.equal(d.availability.summary,'partial')
 assert.equal(d.planned[0].progress.percent,null)
})

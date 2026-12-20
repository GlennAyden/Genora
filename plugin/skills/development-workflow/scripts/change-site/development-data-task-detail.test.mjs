import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo} from './development-data.mjs'

const data=(m,options={})=>developmentData(m,{page:'task-detail',task:'T07',change:'CHG-001',mode:'demo',...options})
const detail=(m,options={})=>data(m,options).taskDetail
const task=m=>m.tasks.find(t=>t.id==='T07')
const attempt=(d,id)=>d.attempts.find(row=>row.id===id)
const check=(d,code)=>d.completion.checks.some(c=>c.code===code)
const fallback=tasks=>({id:'legacy',tasks,content:{revision:'abc'}})
const legacy=(m,id='old',options={})=>developmentData(m,{task:id,...options}).taskDetail

function retest(model,edit={}){
 const row={id:'RUN-02',caseId:'TC-2',taskId:'T07',attemptId:'02',at:'2026-12-20T09:58:00+07:00',
  platformId:'mobile',device:'Phone',environment:'Demo',revision:'r18',result:'passed',evidenceIds:['PROOF-02'],...edit}
 model.runs.push(row)
 const {platformId,device,environment,revision,at}=row
 model.evidence.push({id:'PROOF-02',targetId:'API-PROG',kind:'integration',platformId,device,environment,revision,at})
 model.content.evidenceState['PROOF-02']='Valid'
 return row
}

test('D03-B-T01 every origin selects the same scoped task, references, step and attempt',()=>{
 const m=developmentDemo(),before=structuredClone(m)
 for(const view of ['roadmap','board','list','implementation']){
  const result=data(m,{viewMode:view,attempt:'02'})
  const d=result.taskDetail
  assert.strictEqual(d.task,result.roadmap.tasks.find(t=>t.id==='T07'))
  assert.equal(d.task.changeId,'CHG-001')
  assert.equal(d.task.label,'Reopened')
  assert.equal(d.selectedAttemptId,'02')
  assert.equal(d.latestAttemptId,'02')
  assert.equal(d.detail.stepPosition,3)
  assert.equal(d.detail.goal,'Resume on the phone at the second saved on the laptop.')
  assert.deepEqual(d.detail.prerequisites.map(t=>[t.id,t.title,t.status]),[['T06','Handle expired sessions','Done']])
  assert.deepEqual(d.detail.consumers.map(t=>[t.id,t.external]),[['T08',false],['T15',true]])
  assert.equal(d.detail.consumers[1].destination,null)
  assert.equal(d.actions.repair.page,'implementation')
  assert.equal(d.actions.repair.params.attempt,'02')
  assert.equal(d.actions.quality.params.target,'mobile')
  assert.equal(d.actions.quality.params.item,'TC-2')
 }
 assert.deepEqual(m,before)
 assert.equal(detail(m,{change:undefined}).detail.consumers[1].destination.params.change,'CHG-003')
})

test('D03-B-T02 steps are authored individually and point to typed records, never raw files',()=>{
 const d=detail(developmentDemo())
 assert.deepEqual(d.steps.map(s=>[s.title,s.status,s.current]),[
  ['Update API contract','Done',false],['Update database mapping','Done',false],
  ['Connect mobile client','In progress',true],['Finalize synchronization','Pending',false]])
 assert.equal(d.steps[2].repair,true)
 assert.equal(d.detail.stepId,'S3')
 assert.equal(d.detail.stepTotal,4)
 assert.deepEqual(d.links.slice(0,4).map(l=>[l.title,l.summary]),[
  ['Progress API','PUT /progress/:lessonId'],['Progress data','lesson_progress · revision and time'],
  ['Lesson player','Mobile · resume function'],['Test record','AC-2 · Resume on a second device']])
 for(const [i,s] of d.steps.entries()){
  assert.deepEqual(s.source,{kind:d.links[i].kind,id:d.links[i].id})
  assert.equal(d.links[i].destination.params.item,s.source.id)
 }
 assert.equal(d.reproduction.target,'Mobile')
 assert.equal(d.reproduction.label,'Test SYNC-02')
 assert.equal(d.reproduction.criterionId,'AC-2')
})

test('D03-B-T03 an older failure remains accessible without inheriting current steps, web proof or the repair action',()=>{
 const m=developmentDemo(),latest=detail(m)
 assert.equal(latest.detail.reopenedByAttemptId,'01')
 assert.deepEqual(latest.attempts.map(a=>[a.id,a.current,a.status,a.revision]),[['01',false,'Failed','r17'],['02',true,'Retest','r18']])
 assert.equal(attempt(latest,'02').priorId,'01')
 assert.equal(attempt(latest,'01').cause,'01:48 instead of 02:14')
 const first=attempt(latest,'01').proofs[0]
 assert.equal(first.validity,'stale')
 assert.equal(first.result,'failed')
 assert.equal(first.historical,true)
 assert.equal(first.destination.params.target,'mobile')
 assert.deepEqual(attempt(latest,'02').proofs,[])
 assert.deepEqual(latest.unassignedProofs,[])
 const old=detail(m,{attempt:'01'})
 assert.equal(old.selectedAttemptId,'01')
 assert.equal(old.latestAttemptId,'02')
 assert.equal(old.actions.repair,null)
 assert.equal(old.completion,null)
 assert.equal(old.detail.stepId,null)
 assert.deepEqual(old.steps,[])
 assert.deepEqual(old.attempts,latest.attempts)
 assert.equal(detail(m).selectedAttemptId,'02')
})

test('D03-B-T04 preview explains incomplete repair, checks and blockers without granting mutation',()=>{
 const m=developmentDemo(),before=structuredClone(m)
 const demo=detail(m)
 assert.equal(demo.completion.allowedInDemo,true)
 assert.equal(check(demo,'steps'),true)
 assert.ok(demo.completion.checks.some(c=>c.code==='proof'&&c.reason.includes('Mobile')))
 assert.deepEqual(demo.completion.remaining.filter(r=>r.kind==='step').map(s=>s.id),['S3','S4'])
 for(const options of [{offline:true},{mode:'static'},{mode:'live'}])
  assert.equal(detail(m,options).completion.allowedInDemo,false)
 const other=detail(m,{task:'T08'})
 assert.equal(other.detail.available,false)
 assert.equal(other.detail.blockReason,'Waiting for T07')
 assert.equal(other.detail.prerequisites[0].destination.params.attempt,'02')
 assert.equal(check(other,'dependency'),true)
 assert.deepEqual(m,before)
})

test('D03-B-T05 a confirmed Mobile retest clears the evidence check, but only a source change releases the successor',()=>{
 const m=developmentDemo()
 const run=retest(m)
 Object.assign(m.content.environmentResults[0],{environment:'Demo',runId:run.id,result:'passed'})
 const d=detail(m)
 assert.equal(attempt(d,'02').proofs[0].validity,'current')
 assert.equal(check(d,'proof'),false)
 assert.equal(check(d,'steps'),true)
 assert.equal(detail(m,{task:'T08'}).detail.available,false)
 const t=task(m)
 t.status='Done'
 t.steps.forEach(s=>s.status='Done')
 delete t.activeStepId
 Object.assign(t.attempts[1],{status:'Passed',summary:'Verified on Mobile.',batchId:'B02'})
 m.testing={batches:[{id:'B02',runIds:[run.id],taskIds:['T07'],revision:'r18',completedAt:'2026-12-20T09:59:00+07:00'}]}
 const done=detail(m)
 assert.equal(done.task.label,'Done')
 assert.equal(done.detail.reopenedByAttemptId,null)
 assert.equal(done.completion.allowedInDemo,false)
 assert.equal(done.completion.batchId,'B02')
 assert.deepEqual(done.completion.checks,[])
 assert.equal(attempt(done,'01').proofs[0].result,'failed')
 assert.equal(detail(m,{task:'T08'}).detail.available,true)
})

test('D03-B rejects unrelated, ambiguous or stale batch declarations without exposing the unverified ID',()=>{
 for(const edit of [{taskIds:['T08']},{changeId:'CHG-002'},{attemptId:'01'},{revision:'r17'},
  {runIds:['WEB-RETEST']},{runIds:['absent']},{runIds:['RUN-02','RUN-02']},
  {completedAt:'2026-12-20T09:50:00+07:00'},{duplicate:true}]){
  const m=developmentDemo()
  retest(m)
  task(m).attempts[1].batchId='unconfirmed-batch'
  const batch={id:'unconfirmed-batch',taskIds:['T07'],changeId:'CHG-001',attemptId:'02',revision:'r18',
   runIds:['RUN-02'],completedAt:'2026-12-20T09:59:00+07:00',...edit}
  m.content.testing.batches=edit.duplicate?[batch,{...batch}]:[batch]
  const d=detail(m)
  assert.equal(d.completion.batchId,null)
  assert.equal(check(d,'batch'),true)
  assert.doesNotMatch(JSON.stringify(d),/unconfirmed-batch/)
 }
})

test('D03-B-T06 bad links never substitute a different task, attempt or private source',()=>{
 const m=developmentDemo()
 for(const options of [{task:'unknown'},{task:null},{change:'CHG-002'},{change:'unknown'}])
  assert.equal(detail(m,options).task,null)
 const t=task(m)
 t.attempts.push({id:'no',taskId:'T08',status:'Passed'},{id:'wrong',changeId:'CHG-002'},
  {id:'dup',taskId:'T07'},{id:'dup',taskId:'T07'})
 t.owner='C:\\Users\\private-person\\notes.txt'
 t.steps[0].note='token=hidden-key'
 t.steps[2].result='/home/private-person/private.txt'
 t.relatedIds.push('not-found')
 for(const id of ['no','wrong','dup','missing']){
  const d=detail(m,{attempt:id})
  assert.equal(d.task.id,'T07')
  assert.equal(d.selectedAttemptId,null)
  assert.equal(d.latestAttemptId,'02')
  assert.equal(d.completion,null)
  assert.deepEqual(d.attempts.map(a=>a.id),['01','02'])
  assert.ok(d.issues.some(i=>i.code==='attempt-selection'))
  assert.equal(d.links.some(l=>l.id==='not-found'),false)
 }
 assert.doesNotMatch(JSON.stringify(detail(m)),/private-person|hidden-key/)
 m.tasks.push({...t})
 assert.equal(detail(m).task,null)
})

test('D03-B denied evidence hides artifacts, repair notes and case actions but preserves the recorded steps',()=>{
 const m=developmentDemo()
 task(m).canReadEvidence=false
 const d=detail(m)
 assert.equal(d.availability.evidence,'denied')
 assert.equal(d.steps.length,4)
 assert.equal(d.actions.quality,null)
 assert.equal(d.reproduction,null)
 assert.equal(d.completion.allowedInDemo,false)
 assert.equal(check(d,'restricted'),true)
 assert.doesNotMatch(JSON.stringify(d),/MOBILE-FIRST-PROOF|01:48|Retest pending|Test SYNC-02/)
})

test('D03-B legacy text steps, standalone archives and missing attempt metadata remain read-only',()=>{
 const m=fallback([{id:'old',name:'Retired',status:'Dibatalkan',steps:['Inspect scope',{text:'Record outcome'}]}])
 const d=legacy(m)
 assert.equal(d.task.changeId,null)
 assert.equal(d.detail.owner,null)
 assert.deepEqual(d.steps.map(s=>[s.title,s.id,s.status]),[['Inspect scope',null,null],['Record outcome',null,null]])
 assert.deepEqual(d.attempts,[])
 assert.equal(d.completion.allowedInDemo,false)
 assert.equal(d.actions.implementation,null)
 assert.equal(d.availability.evidence,'unavailable')
 assert.equal(legacy({studioDetails:{tasks:'later'}}).state,'pending')
})

test('D03-B runs are not attempts, and a case on a related feature alone does not attach its evidence',()=>{
 const m=developmentDemo()
 retest(m,{attemptId:null})
 const d=detail(m,{offline:true})
 assert.deepEqual(d.attempts.map(a=>a.id),['01','02'])
 assert.equal(d.unassignedProofs.length,1)
 assert.equal(d.unassignedProofs[0].contextOnly,true)
 assert.equal(check(d,'proof'),true)
 task(m).attempts=[]
 delete task(m).activeAttemptId
 const legacyView=detail(m)
 assert.deepEqual(legacyView.attempts,[])
 assert.equal(legacyView.unassignedProofs.length,2)
 task(m).featureIds=['feature']
 m.features=[{id:'feature',name:'Unrelated scope'}]
 m.cases[0].featureIds=['feature']
 assert.equal(detail(m).unassignedProofs.some(p=>p.caseId==='TC-1'),false)
})

test('D03-B wrong target, revision, environment, missing evidence or later failure cannot satisfy the gate',()=>{
 for(const edit of [{platformId:'web'},{revision:'r17'},{device:'Desktop'},{evidenceIds:[]},{result:'failed'},{taskId:'T08'}]){
  const m=developmentDemo()
  retest(m,edit)
  m.content.environmentResults[0].result='passed'
  assert.equal(check(detail(m),'proof'),true)
 }
 const m=developmentDemo()
 retest(m)
 m.content.environmentResults[0].result='passed'
 m.content.environmentResults[0].environment='Staging'
 assert.equal(check(detail(m),'proof'),true)
 delete m.content.environmentResults[0].environment
 retest(m,{id:'newer',at:'2026-12-20T09:59:00+07:00',result:'failed',evidenceIds:[]})
 m.evidence.pop()
 assert.equal(check(detail(m),'proof'),true)
})

test('D03-B ambiguous attempt order, repeated step IDs and cross-task runs fail closed',()=>{
 const m=developmentDemo()
 const t=task(m)
 delete t.activeAttemptId
 t.steps[1].id=t.steps[0].id
 const d=detail(m)
 assert.equal(d.latestAttemptId,null)
 assert.equal(d.selectedAttemptId,null)
 assert.equal(d.completion.allowedInDemo,false)
 assert.equal(d.steps[0].id,null)
 assert.ok(d.issues.some(i=>i.code==='attempt-current'))
 assert.ok(d.issues.some(i=>i.code==='step-id'))
 const historical=detail(m,{attempt:'01'})
 assert.equal(historical.selectedAttemptId,'01')
 assert.equal(historical.latestAttemptId,null)
 assert.deepEqual(historical.steps,[])
})

test('D03-B a shared task needs explicit scope and unassigned results cannot claim another owner’s attempt',()=>{
 const m=developmentDemo()
 m.content.changePages.items[1].taskIds.push('T07')
 assert.equal(detail(m,{change:undefined}).task,null)
 assert.equal(detail(m).task.id,'T07')
 task(m).attempts[0].changeId='CHG-001'
 const other=detail(m,{change:'CHG-002'})
 assert.equal(attempt(other,'01'),undefined)
 assert.equal(other.latestAttemptId,'02')
})

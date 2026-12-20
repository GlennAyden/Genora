import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData} from './development-data.mjs'

const page=m=>developmentData(m,{change:'job',task:'t',page:'implementation',mode:'static'}).implementation
const at=minute=>'2026-12-20T10:'+String(minute).padStart(2,'0')+':00Z'
function fixture(){
 const m={id:'service',tasks:[{id:'t',name:'Repair storage',status:'Done',milestone:'Data',
  caseIds:['A','B'],regressionCaseIds:['B'],cause:'A stale response replaced the active value.'}],
  cases:['A','B'].map(id=>({id,name:id,targetId:'store',kind:'integration',environments:['ci']})),runs:[],evidence:[],
  testing:{revision:'now',batches:[]},content:{revision:'now',evidenceState:{},environmentResults:[],
   changePages:{items:[{id:'job',title:'Service change',taskIds:['t'],activeTaskId:'t'}]}}}
 return m
}
function batch(m,id,minute,passed,caseIds=['A','B']){
 const revision=passed?'now':'earlier'
 const b={id,taskIds:['t'],changeId:'job',revision,completedAt:at(minute),runIds:[]}
 m.testing.batches.push(b)
 for(const caseId of caseIds){
  const runId=id+'-'+caseId,key='proof-'+runId
  const scope={at:at(minute+1),revision,environment:'ci'}
  const result=passed?'passed':'failed'
  b.runIds.push(runId)
  m.runs.push({...scope,id:runId,caseId,taskId:'t',changeId:'job',result,evidenceIds:[key]})
  m.evidence.push({...scope,id:key,targetId:'store',kind:'integration'})
  m.content.evidenceState[key]=passed?'Valid':'Stale'
  m.content.environmentResults=m.content.environmentResults.filter(r=>r.caseId!==caseId)
  m.content.environmentResults.push({caseId,revision,runId,required:true,environment:'ci',result})
 }
 return b
}
const review=(taskIds,milestone,next)=>({milestone,taskIds,changeId:'job',revision:'now',status:'ready',
 checks:['phase-integration','validation-batch'].map(code=>({code,status:'ready'})),next})

test('D09-T10 two failures survive partial repair, only the full current batch links the repair to a rerun',()=>{
 const m=fixture()
 batch(m,'first',1,false)
 batch(m,'partial',5,true,['A'])
 let p=page(m)
 assert.deepEqual(p.batch[0].failedRunIds,['first-A','first-B'])
 assert.equal(p.batch[1].status,'review')
 assert.ok(p.batch[1].issues.some(i=>i.code==='batch-rerun'))
 assert.equal(p.repairs[0].failed.length,2)
 assert.equal(p.repairs[0].rerun,null)
 assert.deepEqual(p.repairs[0].regressionCaseIds,['B'])
 batch(m,'full',9,true)
 p=page(m)
 assert.equal(p.batch[2].status,'ready',JSON.stringify(p.batch[2].issues))
 assert.deepEqual(p.repairs[0].rerun,{kind:'batch',id:'full'})
 assert.equal(p.repairs[0].failed.length,2)
 assert.equal(p.phases[0].status,'review')
 assert.equal(p.phases[0].next,'review')
})

test('D09-T11 batches cannot reuse foreign identities, private artifacts or mismatched revisions',()=>{
 for(const defect of ['other-task','other-revision','missing','private','before','duplicate','unrelated']){
  const m=fixture(),b=batch(m,'current',10,true)
  if(defect==='other-task')m.runs[0].taskId='another'
  if(defect==='other-revision')m.runs[0].revision='other'
  if(defect==='missing')m.evidence.length=1
  if(defect==='private')m.evidence[0].private=true
  if(defect==='before')b.completedAt=at(30)
  if(defect==='duplicate')m.testing.batches.push({...b})
  if(defect==='unrelated')b.changeId='another'
  const p=page(m)
  assert.ok(!p.batch.some(row=>row.status==='ready'),defect)
  assert.notEqual(p.phases[0].status,'ready')
 }
})

test('D09-T12 phases require aligned reviews, current evidence and a clear prior phase before the next handoff',()=>{
 const m=fixture()
 batch(m,'full',5,true)
 m.content.changePages.items[0].taskIds.push('u')
 m.tasks.push({id:'u',status:'Planned',milestone:'Next',depends:['t']})
 m.content.phaseReviews=[review(['t'],'Data',{status:'ready',milestone:'Next',availableTaskIds:['u','foreign']})]
 const p=page(m)
 assert.equal(p.phases[0].next,'ready')
 assert.deepEqual(p.phases[0].availableTaskIds,['u'])
 m.content.phaseReviews[0].revision='earlier'
 const stale=page(m)
 assert.equal(stale.phases[0].status,'review')
 assert.deepEqual(stale.phases[0].availableTaskIds,[])
 assert.ok(stale.phases[1].checks.some(c=>c.code==='prior-phase'))
})

test('D09-T13 a Web pass cannot stand in for the required Mobile outcome',()=>{
 const m=fixture()
 batch(m,'full',5,true)
 m.targets=[{id:'web',name:'Web'},{id:'mobile',name:'Mobile'}]
 for(const record of [...m.runs,...m.evidence,...m.content.environmentResults])
  Object.assign(record,{platformId:'web',device:'Desktop'})
 for(const c of m.cases){
  delete c.environments
  c.targets=[{targetId:'web',device:'Desktop',environment:'ci'}]
 }
 m.cases[0].targets.push({targetId:'mobile',device:'Phone',environment:'ci'})
 m.content.environmentResults.push({caseId:'A',platformId:'mobile',device:'Phone',required:true,revision:'now',result:'untested'})
 m.content.phaseReviews=[review(['t'],'Data',{status:'final'})]
 const p=page(m)
 assert.equal(p.phases[0].status,'review')
 assert.equal(p.phases[0].next,'review')
 assert.ok(p.phases[0].checks.some(c=>c.code==='phase-target'))
})

test('D09-T14 records without a batch are evidence history, not a completed phase',()=>{
 const m=fixture()
 batch(m,'full',5,true)
 delete m.testing.batches
 const p=page(m)
 assert.equal(p.execution[0].lastResult.result,'passed')
 assert.deepEqual(p.batch,[])
 assert.equal(p.phases[0].status,'review')
 assert.equal(p.canSimulate,false)
})

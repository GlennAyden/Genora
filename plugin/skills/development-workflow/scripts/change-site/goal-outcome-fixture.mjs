import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {planFixture} from './goal-fixture.mjs'
import {loadProject,projectCommand} from './project-workflow.mjs'

// All artifacts in this disposable fixture are simulated test records.
export function recordedPhase(t,{second='Blocked',replacement,review=true,complete=false}={}){
 const {root,room,id,dir,put,tasks}=planFixture(t,{stage:'In development'})
 const feature='FEAT-001',screen='SCR-001',revision='r2',environment='local'
 const task=tasks[0]
 tasks[1].steps[0].name='Review search results against AC-001'
 if(replacement)task.replacements=[replacement]
 if(complete){
  tasks.pop()
  writeFileSync(join(dir,'02-plan.md'),'# Work\n\n~~~mermaid\nflowchart TD\n A[TASK-001] --> B[Check]\n~~~\n\nTASK-001 implement and verify.')
  writeFileSync(join(dir,'03-review.md'),'# Review\n\nRecorded results in Validation.')
 }
 const scope={revision,environment},v={testing:{revision},cases:[],runs:[],evidence:[]}
 const testCases=[['CASE-001','unit'],['CASE-002','integration']]
 if(complete)testCases.push(['CASE-003','e2e'])
 for(const [key,kind] of testCases){
  v.cases.push({id:key,kind,targetId:screen,criterionIds:['AC-001'],name:kind,expected:'Match',environments:[environment]})
 }
 task.steps[0].status='Done'
 put('delivery',{tasks});put('validation',v)
 const stamps=loadProject(room).inv.fingerprints
 const at='2026-01-02T02:01:00Z'
 const proof=(key,targetId,kind)=>({id:key,kind,targetId,ref:'result.txt',fingerprint:stamps[targetId],at,...scope})
 writeFileSync(join(room,'result.txt'),'Synthetic test proof only.')
 v.evidence.push(proof('EV-T',task.id,'unit'),proof('EV-1',screen,'unit'),proof('EV-2',screen,'integration'))
 task.status='Done';task.evidenceIds=['EV-T']
 if(tasks[1])tasks[1].status=second
 put('delivery',{tasks})
 for(const n of [1,2])v.runs.push({id:'RUN-'+n,caseId:'CASE-00'+n,result:'passed',at,...scope,evidenceIds:['EV-'+n]})
 v.testing.batches=[{id:'B-1',taskIds:[task.id],revision,changeId:id,runIds:['RUN-1','RUN-2'],completedAt:'2026-01-02T02:00:00Z'}]
 const outcome={stage:'phase',changeId:id,milestone:task.milestone,at:'2026-01-02T02:02:00Z',revision,verdict:'met',caseIds:['CASE-002'],summary:'Matching rows available.'}
 v.testing.outcomes=review?[outcome]:[]
 const save=()=>put('validation',v)
 const check=(name=task.milestone)=>projectCommand(['check',root,'--change',id,'--phase',name]).workflow
 save()
 return {id,root,room,dir,v,outcome,task,tasks,check,save,put,feature}
}

export function recordGoal(f,verdict='met'){
 const {v,id,save}=f
 const proof={...v.evidence[2],id:'EV-3',kind:'e2e',at:'2026-01-02T02:03:00Z'}
 v.evidence.push(proof)
 v.runs.push({...v.runs[1],at:proof.at,id:'RUN-3',caseId:'CASE-003',evidenceIds:['EV-3']})
 // The final, cross-phase case is evaluated separately from the task batch.
 v.testing.outcomes.push({stage:'goal',changeId:id,revision:'r2',at:'2026-01-02T02:04:00Z',
  caseIds:['CASE-003'],verdict,summary:verdict==='met'?'Matching records returned.':'User cannot access the result.'})
 save()
}

// A negative control with the same behavior and target as CASE-002. Keep the
// original positive outcome to exercise contradictions, not stale fixtures.
export function addFailedIntegration(f,{owner}={}){
 const {v}=f
 v.cases.push({...v.cases[1],id:'CASE-ADD',name:'Denied path',...(owner?{relatedIds:[owner]}:{})})
 v.evidence.push({...v.evidence[2],id:'EV-X'})
 v.runs.push({...v.runs[1],id:'RUN-X',caseId:'CASE-ADD',result:'failed',evidenceIds:['EV-X']})
 refreshProof(f)
}
export function refreshProof(f){
 f.save()
 const {inv}=loadProject(f.room)
 for(const ev of f.v.evidence)ev.fingerprint=inv.fingerprints[ev.targetId]
 f.save()
}

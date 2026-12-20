import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,implementationDemoModel,selectFinalValidation,selectCompletionHandoff} from './development-data.mjs'

const data=(m,opts={})=>developmentData(m,{change:'CHG-001',mode:'demo',page:'completion-handoff',...opts})
const page=(m=developmentDemo(),opts)=>data(m,opts).completionHandoff
const move=(p,action,options={})=>selectCompletionHandoff(p,{action,baseRevision:p.revision,...options})
const through=(p,...actions)=>actions.reduce((previous,action)=>{
 const next=move(previous,action)
 assert.equal(next.actionReason,null,action+' · '+next.actionReason)
 return next
},p)
const group=m=>m.content.changePages.items[0]
const live=(m,opts={})=>page(m,{mode:'live',change:'job',...opts})
function example(){
 const stamp={platformId:'api',environment:'ci',revision:'v1',device:'Server'}
 const at='2026-12-20T10:00:00Z'
 return {id:'service',targets:[{id:'api',name:'API'}],features:[{id:'feature',name:'Orders'}],
  requirements:[{id:'r',name:'Store the order',featureId:'feature',text:'Preserve the order.'}],
  criteria:[{id:'ac',requirementId:'r',text:'The saved order can be read.',targetIds:['api']}],
  tasks:[{id:'t',name:'Save',criterionIds:['ac'],status:'Done'}],
  cases:[{id:'case',kind:'api',targetId:'op',criterionIds:['ac']}],
  runs:[{...stamp,id:'run',caseId:'case',result:'passed',evidenceIds:['proof'],at}],
  evidence:[{...stamp,id:'proof',kind:'api',targetId:'op',at}],
  testing:{revision:'v1',outcomes:[{stage:'goal',changeId:'job',revision:'v1',caseIds:['case'],verdict:'met',
   at:'2026-12-20T10:05:00Z',summary:'Order retrieved successfully.'}]},
  docs:[{id:'guide',title:'Storage design',url:'guide.html'}],
  decisions:[{id:'approved',status:'Accepted',revision:'v1',affectedIds:['job']}],
  content:{revision:'v1',changePages:{items:[{id:'job',title:'Order storage',goal:'Preserve an order.',status:'Completed',
   stage:'Closure',docs:['guide'],taskIds:['t'],activeTaskId:'t',requirementIds:['r'],targetIds:['api'],
   closure:{revision:'v1',policy:{requiresDecision:true},decisionId:'approved'},
   handoff:{allowed:true,canCopy:true,purpose:'review',recipientKind:'person',revision:'v1',
    documentIds:['guide'],permissions:['Inspect the design.'],proofIds:['proof']}}]},
   evidenceState:{proof:'Valid'},environmentResults:[{...stamp,required:true,caseId:'case',result:'passed',runId:'run'}]}}
}

test('D11-T01 active handoff carries the current attempt and both open checks without offering closure',()=>{
 const m=developmentDemo(),before=structuredClone(m)
 const p=page(m)
 assert.equal(p.work.progress.done,6)
 assert.equal(p.handoff.id,'HO-001')
 assert.deepEqual(p.result.openCriteria,['AC-2','AC-101'])
 assert.equal(p.handoff.lastTask,'T07')
 assert.equal(p.handoff.attempt,'02')
 assert.equal(p.handoff.next.page,'implementation')
 assert.deepEqual(p.actions.task.params,{change:'CHG-001',task:'T07',attempt:'02'})
 assert.equal(p.closure.canConfirm,false)
 assert.equal(through(p,'review').stage,'unavailable')
 assert.ok(move(p,'confirm').actionReason)
 const preview=through(p,'prepare','preview')
 for(const key of ['SIMULATION','AC-2','AC-101','T07','02','HO-001'])assert.ok(preview.preview.text.includes(key),key)
 assert.equal(preview.preview.canCopy,false)
 assert.equal(preview.copyRequested,false)
 assert.equal(through(preview,'copy').copyRequested,true)
 assert.equal(through(preview,'cancel').preview.text,null)
 assert.deepEqual(m,before)
})

test('D11-T02 all four destinations use scoped D10 checks and retained D09 retests',()=>{
 const m=developmentDemo(),initial=data(m)
 assert.deepEqual(initial.completionHandoff.criteria.map(c=>c.destination.params),
  initial.finalValidation.criteria.map(c=>({change:'CHG-001',criterion:c.id,target:c.targets[0].platformId})))
 let v=initial.finalValidation
 for(const action of ['fail','repair','finish','retest'])v=selectFinalValidation(v,{action,baseRevision:v.revision})
 const p=page(implementationDemoModel(m,v.implementationSelection),{finalValidationSelection:v.selection})
 assert.equal(p.summary.passed,3)
 assert.equal(p.work.progress.done,6)
 assert.deepEqual(p.result.openCriteria,['AC-101'])
 assert.equal(p.handoff.attempt,'02')
 assert.equal(p.actions.validation.params.criterion,'AC-2')
})

test('D11-T03 drafts are bound to the authorized recipient and purpose, never to private source text',()=>{
 const m=example(),g=group(m)
 m.docs.push({id:'private-doc',title:'private-project-name',private:true},{id:'unsafe',title:'https://invalid.local/?token=private-value'})
 g.docs.push('private-doc','unsafe')
 g.handoff.documentIds.push('private-doc','unsafe')
 g.handoff.prohibited=['Do not publish.','Bearer hidden-token','someone@example.org']
 const p=through(live(m),'prepare','preview')
 assert.deepEqual(p.documents.included.map(d=>d.id),['guide'])
 assert.equal(p.documents.omitted,null)
 assert.equal(p.preview.allowed,true)
 assert.equal(p.preview.canCopy,true)
 assert.match(p.preview.text,/guide/)
 assert.doesNotMatch(JSON.stringify(p),/private-project-name|private-doc|private-value|hidden-token|someone@/)
 const recipient=move(p,'select',{recipientKind:'ai'})
 assert.equal(through(recipient,'preview').preview.allowed,false)
 assert.ok(move(p,'copy',{recipientKind:'self'}).actionReason)
 assert.equal(through(p,'copy').copyRequested,true)
 assert.equal(p.copyRequested,false)
})

test('D11-T04 changed revision or permissions invalidate copy, reload uses the latest source',()=>{
 const m=example(),p=through(live(m),'prepare','preview')
 m.content.revision='v2'
 const conflict=move(p,'copy')
 assert.ok(conflict.actionReason)
 assert.equal(conflict.copyRequested,false)
 assert.equal(conflict.preview.text,null)
 const stale=live(m,{completionHandoffSelection:p.selection})
 assert.equal(stale.stage,'stale')
 group(m).handoff.revision='v2'
 const reloaded=move(stale,'reload')
 assert.equal(reloaded.revision,'v2')
 assert.equal(reloaded.stage,'draft')
 const preview=through(reloaded,'preview')
 group(m).handoff.allowed=false
 assert.ok(move(preview,'copy').actionReason)
 assert.equal(through(live(m),'prepare','preview').preview.allowed,false)
})

test('D11-T05 closure example is isolated, survives D02 and restores the untouched register on exit',()=>{
 const m=developmentDemo(),before=structuredClone(m),p=page(m)
 const example=through(p,'example')
 assert.equal(example.work.id,'DEMO-C01')
 assert.equal(example.work.title,'Caption preferences')
 assert.equal(example.work.kind,'UI adjustment')
 assert.equal(example.work.progress.total,3)
 assert.deepEqual(example.release,[])
 assert.ok(move(example,'confirm').actionReason)
 const review=through(example,'keep-open','review-again','review')
 assert.ok(move(review,'confirm',{baseRevision:'stale'}).actionReason)
 const confirmed=through(review,'confirm')
 assert.equal(confirmed.completedCount,1)
 assert.equal(confirmed.actions.completed.params.status,'completed')
 const linked=data(m,{page:'all-developments',status:'completed',completionHandoffSelection:confirmed.selection})
 assert.equal(linked.completionHandoff.stage,'confirmed')
 assert.equal(linked.completionHandoff.completedExample.work.bucket,'completed')
 assert.equal(linked.completionHandoff.completedExample.work.kind,'UI adjustment')
 assert.deepEqual(linked.allDevelopments.examples.map(e=>[e.work.id,e.work.kind]),[
  ['DEMO-D01','Feature'],['DEMO-C01','UI adjustment'],['DEMO-X01','UI adjustment']])
 assert.equal(linked.allDevelopments.counts.all,11)
 assert.equal(linked.allDevelopments.counts.completed,0)
 assert.equal(through(confirmed,'exit').completedCount,0)
 assert.equal(page(m,{completionHandoffSelection:{...confirmed.selection}}).stage,'stale')
 assert.deepEqual(m,before)
})

test('D11-T06 releases need an explicit relationship and retain independent approval and platform',()=>{
 const m=example()
 m.releases=[{id:'R1',version:'2.3.0',platformId:'api',taskIds:['t'],status:'Planned'},
  {id:'R2',version:'9.9.9',platformId:'api',status:'Released'}]
 const p=live(m)
 assert.equal(p.closure.eligibility,'ready',JSON.stringify(p.closure.blockers))
 assert.equal(p.closure.completed,true)
 assert.equal(p.release.length,1)
 assert.equal(p.release[0].version,'2.3.0')
 assert.equal(p.release[0].approval,null)
 assert.equal(p.actions.releases.params.item,'R1')
 assert.equal(p.actions.releases.params.target,'api')
 assert.equal(p.actions.knowledge.params.item,'guide')
 m.releases[0].taskIds=[]
 assert.deepEqual(live(m).release,[])
 group(m).scope={releases:['R2']}
 assert.equal(live(m).actions.releases.params.item,'R2')
})

test('D11-T07 missing policy, decision or goal proof never overwrites a recorded completion',()=>{
 for(const edit of [m=>delete group(m).closure.policy,m=>delete group(m).closure.decisionId,
  m=>{m.decisions[0].revision='old'},m=>{m.testing.outcomes=[]},m=>{m.tasks[0].status='Planned'}]){
  const m=example()
  edit(m)
  const p=live(m)
  assert.equal(p.closure.recordedStatus,'Completed')
  assert.notEqual(p.closure.eligibility,'ready')
  assert.equal(p.closure.conflict,true)
  assert.ok(p.closure.blockers.length)
  assert.deepEqual(p.release,[])
  assert.ok(move(p,'confirm').actionReason)
 }
})

test('D11-T08 conflicting documents, duplicate references and an unapproved catalog prevent unsafe inclusion',()=>{
 const m=example()
 group(m).docs.push('guide')
 const p=through(live(m),'prepare','preview')
 assert.ok(p.documents.conflicts.length)
 assert.equal(p.preview.allowed,false)
 group(m).docs=['guide']
 m.sharing={mode:'private',documents:[{id:'guide',title:'Storage design',external:false,hash:'h',issues:[{blocking:true}]}]}
 const blocked=live(m)
 assert.deepEqual(blocked.handoff.sources,[])
 assert.doesNotMatch(through(blocked,'prepare','preview').preview.text,/guide/)
})

test('D11-T09 read-only and offline hosts retain safe views without clipboard authorization',()=>{
 for(const opts of [{mode:'static'},{offline:true},{readOnly:true},{canCopy:false}]){
  const p=through(live(example(),opts),'prepare','preview')
  assert.equal(p.preview.allowed,true)
  assert.equal(p.preview.canCopy,false)
  assert.ok(move(p,'copy').actionReason)
 }
 assert.equal(through(live(example(),{canShare:false}),'prepare','preview').preview.allowed,false)
 const p=page(developmentDemo(),{readOnly:true})
 assert.ok(move(p,'example').actionReason)
 assert.equal(page(developmentDemo(),{change:'not-found'}).work,null)
})

test('D11-T10 confirmed continuation keeps its identity, unrelated requests and archives remain separate',()=>{
 const p=page()
 assert.equal(p.followUp.existing.id,'CHG-001')
 assert.equal(p.followUp.destination.params.change,'CHG-001')
 assert.equal(p.actions.request.page,'new-development')
 const m=example()
 group(m).followUp={requestId:'candidate',reason:'Another scope.'}
 assert.equal(live(m).followUp.destination.page,'new-development')
 group(m).status='Archived'
 const archive=live(m)
 assert.equal(archive.closure.archived,true)
 assert.equal(archive.followUp,null)
 assert.equal(archive.actions.request,null)
 assert.equal(through(archive,'prepare','preview').preview.allowed,false)
})

test('D11-T11 explicit deferrals retain their decision without clearing the open criterion',()=>{
 const m=example()
 m.cases=[]
 m.decisions.push({id:'later',affectedIds:['ac'],revision:'v1',status:'Accepted'})
 group(m).closure.deferred=[{criterionId:'ac',decisionId:'later',reason:'Wait for the next service build.'}]
 const p=live(m)
 assert.equal(p.closure.deferred[0].decision.id,'later')
 assert.deepEqual(p.result.openCriteria,['ac'])
 assert.notEqual(p.closure.eligibility,'ready')
 m.decisions[1].status='Proposed'
 assert.deepEqual(live(m).closure.deferred,[])
})

test('D11-T12 selection and copy capabilities cannot cross the project or its permissions',()=>{
 const m=example(),p=through(live(m),'prepare','preview')
 const other=example()
 other.id='separate'
 assert.equal(live(other,{completionHandoffSelection:p.selection}).stage,'stale')
 assert.ok(move(p,'copy',{baseRevision:'before'}).actionReason)
 m.readOnly=true
 assert.ok(move(p,'copy').actionReason)
 assert.equal(through(live(m),'prepare','cancel').copyRequested,false)
})

test('D11-T13 no recipient choices without a selected record, and a selected record never exposes its machine path',()=>{
 const m=developmentDemo()
 const source=group(m)
 source.summary='C:\\Users\\private-machine-identity\\project'
 source.requestExcerpt='api_key=private-request-sentinel'
 m.content.development.attention[0].impact='credential=private-note-sentinel'
 const before=structuredClone(m)
 for(const change of [undefined,'missing']){
  const p=page(m,{change})
  assert.equal(p.work,null)
  assert.deepEqual(p.purposes,[])
  assert.deepEqual(p.recipients,[])
  assert.equal(p.handoff,null)
 }
 const projection=data(m)
 assert.ok(projection.completionHandoff.recipients.some(r=>r.id==='person'))
 assert.doesNotMatch(JSON.stringify(projection),/private-machine-identity|private-request-sentinel|private-note-sentinel/)
 assert.deepEqual(m,before)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectNewDevelopment} from './development-data.mjs'

const project=requests=>({id:'repo',title:'Data tools',tasks:[],content:{
 revision:'one',development:{requests},changePages:{items:[
  {id:'A',title:'Import',status:'In progress'},{id:'B',title:'Import',status:'In progress'}]}}})
const page=(model,options)=>developmentData(model,options).newDevelopment
const demo=options=>page(developmentDemo(),{mode:'demo',...options})
const proposal={id:'REQ',intent:'new',summary:'Review an import',draft:{title:'Import',scope:['Database']}}
const match={id:'FOLLOW',intent:'follow-up',summary:'Check import again',draft:{changeId:'B'},
 matches:[{workId:'B',confirmed:true,reason:'The source supplied this work ID.'}]}

test('D02-A-T01 an explicit demo proposal adds no change or task and remains separate from an equal request',()=>{
 const model=developmentDemo(),before=structuredClone(model)
 const data=developmentData(model,{mode:'demo'})
 const d=data.newDevelopment
 assert.equal(d.request.id,'new')
 assert.equal(d.draft.draftId,'DEMO-S01')
 assert.equal(d.draft.title,'Resume across devices')
 assert.equal(d.draft.kind,'New Feature')
 assert.equal(d.draft.scope[0],'Lesson player')
 assert.equal(d.draft.proposedStages.length,8)
 assert.equal(d.draft.proposedTasks.length,3)
 assert.equal(d.draft.changeId,null)
 assert.equal(d.actions.continue,null)
 assert.deepEqual(d.actions.discovery.params,{})
 assert.deepEqual(d.actions.path.params,{})
 assert.equal(d.request.summary,selectNewDevelopment(d,{requestId:'follow-up'}).request.summary)
 assert.equal(data.allDevelopments.counts.all,11)
 assert.equal(data.overview.projectProgress.total,41)
 assert.deepEqual(model,before)
})

test('D02-A-T02 a follow-up uses the confirmed change and its current task and attempt',()=>{
 const d=demo({requestId:'follow-up'})
 assert.equal(d.decision.state,'follow-up')
 assert.equal(d.draft.changeId,'CHG-001')
 assert.deepEqual(d.actions.path.params,{change:'CHG-001'})
 assert.deepEqual(d.actions.continue.params,{change:'CHG-001',task:'T07',attempt:'02'})
 assert.equal(d.actions.continue.page,'implementation')
 const corrected=selectNewDevelopment(d,{corrected:true})
 assert.deepEqual(corrected.draft.targets.map(t=>t.platformId),['mobile'])
 assert.equal(corrected.actions.continue,null)
 assert.equal(corrected.decision.canCancel,false)
 assert.deepEqual(corrected.preview.removed,[{kind:'target',id:'web'}])
 assert.deepEqual(selectNewDevelopment(corrected,{corrected:false}).actions.continue,d.actions.continue)
})

test('D02-A.2 replaying the same request is idempotent and same-title work is never inferred',()=>{
 const model=project([match,structuredClone(match),{...proposal,id:'OTHER',summary:match.summary}])
 const d=page(model)
 assert.equal(d.requests.length,2)
 assert.equal(d.matches[0].workId,'B')
 assert.equal(d.draft.changeId,'B')
 assert.equal(d.actions.path.params.change,'B')
 assert.equal(selectNewDevelopment(d,{requestId:'OTHER'}).draft.changeId,null)
 model.content.changePages.items.pop()
 const stale=page(model)
 assert.equal(stale.decision.state,'conflict')
 assert.equal(stale.actions.continue,null)
 assert.equal(stale.actions.path,null)
})

test('D02-A-T03 ambiguous candidates, discussion and read-only audits have no implementation action',()=>{
 const d=demo({requestId:'ambiguous'})
 assert.equal(d.decision.state,'ambiguous')
 assert.deepEqual(d.matches.map(m=>m.workId),['CHG-001','CHG-004'])
 assert.equal(d.actions.continue,null)
 const discussion=selectNewDevelopment(d,{requestId:'discussion'})
 assert.equal(discussion.draft,null)
 assert.equal(discussion.preview,null)
 assert.equal(discussion.actions.continue,null)
 const audit=selectNewDevelopment(d,{requestId:'audit'})
 assert.equal(audit.decision.state,'audit')
 assert.deepEqual(audit.draft.proposedTasks,[])
 assert.equal(audit.decision.canCorrect,false)
 assert.equal(audit.actions.continue,null)
})

test('D02-A clarification choices can be reviewed, changed and deferred without becoming approval',()=>{
 const d=demo({requestId:'saved',answer:'private'})
 assert.equal(d.draft.draftId,'DEMO-D01')
 assert.equal(d.decision.answer,'private')
 assert.deepEqual(d.draft.scope,['Private list'])
 const shared=selectNewDevelopment(d,{answer:'shared'})
 assert.ok(shared.draft.scope.includes('Invitation permissions'))
 const later=selectNewDevelopment(shared,{answer:'later'})
 assert.equal(later.decision.answer,'later')
 assert.equal(later.draft.changeId,null)
 assert.deepEqual(later.draft.proposedTasks,[])
 assert.equal(later.actions.continue,null)
 assert.equal(selectNewDevelopment(later,{requestId:'new'}).decision.answer,null)
})

test('D02-A.1 and T04 Keep preserves the corrected draft, Undo restores it, withdrawal cannot reopen it',()=>{
 const base=demo(),corrected=selectNewDevelopment(base,{corrected:true})
 assert.equal(corrected.decision.canUndo,true)
 assert.ok(corrected.draft.excluded.includes('Offline sync'))
 assert.ok(corrected.preview.recheck.some(r=>r.id==='TC-2'))
 assert.deepEqual(selectNewDevelopment(corrected,{withdrawn:false}).draft,corrected.draft)
 assert.deepEqual(selectNewDevelopment(corrected,{corrected:false}).draft,base.draft)
 const gone=selectNewDevelopment(corrected,{withdrawn:true})
 assert.equal(gone.decision.state,'withdrawn')
 assert.equal(gone.decision.canCorrect,false)
 assert.deepEqual(gone.draft,corrected.draft)
 assert.equal(gone.preview,null)
 assert.equal(gone.actions.path,null)
 assert.equal(selectNewDevelopment(gone,{withdrawn:false}).decision.state,'withdrawn')
 assert.deepEqual(selectNewDevelopment(gone,{withdrawn:false,corrected:false}).draft,corrected.draft)
 assert.equal(selectNewDevelopment(gone,{requestId:'follow-up'}).decision.state,'follow-up')
})

test('D02-A.3 and T05 three Operations contexts preserve target, question and return destination independently',()=>{
 const base=demo()
 const inputs=['mobile','privacy','access'].map(requestId=>selectNewDevelopment(base,{requestId}))
 assert.equal(inputs[0].decision.state,'investigation')
 assert.equal(inputs[0].origin.ref.id,'REV-02')
 assert.deepEqual(inputs[0].origin.related,[{kind:'case',id:'TC-2'}])
 assert.equal(inputs[0].origin.target.build,null)
 assert.equal(new Set(inputs.map(d=>d.origin.target.targetId)).size,3)
 assert.equal(new Set(inputs.map(d=>d.decision.question)).size,3)
 assert.deepEqual(inputs.map(d=>d.actions.back.params.section),['Investigation','Privacy','Access control'])
 for(const d of inputs){
  assert.equal(d.actions.discovery.page,'discovery')
  assert.equal(d.actions.back.page,'Operations')
  assert.equal(d.actions.continue,null)
  assert.equal(d.draft.changeId,null)
  assert.deepEqual(d.draft.proposedTasks,[])
 }
})

test('D02-A.4 and T06 read-only, offline and stale comparisons never change project records',()=>{
 for(const options of [{offline:true},{readOnly:true},{canEdit:false}]){
  const d=demo({...options,corrected:true,withdrawn:true})
  assert.equal(d.decision.canCancel,false)
  assert.equal(d.decision.corrected,false)
  assert.equal(d.decision.state,'new')
 }
 const stale=demo({requestId:'follow-up',baseRevision:'r17'})
 assert.equal(stale.decision.state,'conflict')
 assert.equal(stale.actions.continue,null)
 assert.equal(stale.preview,null)
 assert.equal(stale.matches[0].destination,null)
 const anon=page(project([{...proposal,id:null}]))
 assert.equal(anon.request.id,null)
 assert.equal(anon.draft.changeId,null)
 assert.equal(anon.decision.canCorrect,false)
 assert.equal(anon.actions.path,null)
 const mixed=page(project([proposal,{...proposal,id:null,summary:'Temporary'}]))
 const temporary=selectNewDevelopment(mixed,{requestId:null})
 assert.equal(temporary.request.summary,'Temporary')
 assert.equal(temporary.actions.discovery,null)
})

test('D02-A local Operations lookup needs the right source and target before exposing a return action',()=>{
 const request={id:'check',intent:'audit',origin:{area:'Operations',ref:{kind:'control',id:'policy'},
  section:'Privacy',target:{platformId:'desktop',build:'27'}},draft:{kind:'Audit',title:'Review',proposedTasks:['Write code']}}
 const model=project([request])
 model.targets=[{id:'desktop',name:'Desktop'},{id:'phone',name:'Phone'}]
 model.controls=[{id:'policy',name:'Local policy',platformId:'desktop'}]
 const local=page(model)
 assert.equal(local.origin.target.build,'27')
 assert.equal(local.origin.returnTo.params.item,'policy')
 assert.deepEqual(local.draft.proposedTasks,[])
 model.controls[0].platformId='phone'
 const stale=page(model)
 assert.equal(stale.state,'partial')
 assert.equal(stale.actions.discovery,null)
 assert.equal(stale.origin.returnTo.params.item,undefined)
})

test('D02-A only explicit handoffs are projected, with no raw messages, credentials or cross-project matches',()=>{
 const model=project([{...proposal,id:'private',private:true,summary:'private words'},
  {...proposal,id:'different',projectId:'foreign',summary:'foreign words'},
  {...proposal,summary:'token=sensitive-secret',transcript:'raw words',draft:{scope:['approved','C:\\Users\\hidden\\private']}}])
 const d=page(model)
 assert.equal(d.requests.length,1)
 assert.deepEqual(d.draft.scope,['approved'])
 assert.doesNotMatch(JSON.stringify(d),/private words|foreign words|sensitive-secret|raw words|hidden/)
 assert.equal(page({}).state,'unavailable')
 assert.equal(page({studioDetails:{development:'later'}}).state,'pending')
 assert.equal(page(project([])).state,'empty')
 assert.deepEqual(page(developmentDemo()).requests,[])
 assert.equal(page(model,{requestId:'missing'}).decision.state,'conflict')
 assert.equal(page(project([proposal,{...proposal,summary:'Conflicting'}])).state,'partial')
})

test('D02-A More requests exposes exactly twelve isolated examples with selectable stable IDs',()=>{
 const d=demo()
 assert.equal(d.classifications.length,12)
 assert.equal(new Set(d.classifications.map(sample=>sample.kind)).size,12)
 for(const sample of d.classifications){
  const chosen=selectNewDevelopment(d,{requestId:sample.requestId})
  assert.equal(chosen.draft.draftId,sample.id)
  assert.equal(chosen.draft.kind,sample.kind)
  assert.equal(chosen.draft.changeId,null)
 }
 assert.deepEqual(page(project([proposal])).classifications,[])
})

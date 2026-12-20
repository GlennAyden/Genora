import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectDevelopmentPath} from './development-data.mjs'

const demo=(options={})=>developmentData(developmentDemo(),{mode:'demo',page:'development-path',...options})
const path=options=>demo(options).developmentPath
const project=(group,extra={})=>({id:'other',title:'Other project',content:{revision:'r1',changePages:{items:[{id:'work',...group}]}},...extra})
const actual=(model,options)=>developmentData(model,{change:'work',...options}).developmentPath

test('D02-B-T01 inspecting Discovery preserves Implementation, work identity, current progress and original draft',()=>{
 const d=demo({change:'CHG-001'})
 const original=d.developmentPath
 assert.strictEqual(original.work,d.allDevelopments.items.find(w=>w.id==='CHG-001'))
 assert.equal(original.currentStage,'implementation')
 assert.equal(original.viewedStage,'implementation')
 assert.equal(original.stages.length,8)
 assert.equal(original.kind,'New Feature')
 const before=structuredClone(original)
 const viewed=selectDevelopmentPath(original,{stage:'discovery'})
 assert.equal(viewed.currentStage,'implementation')
 assert.equal(viewed.inspector.key,'discovery')
 assert.equal(viewed.viewedStage,'discovery')
 assert.equal(viewed.stages.find(s=>s.key==='discovery').state,'done')
 assert.equal(viewed.stages.find(s=>s.key==='implementation').state,'current')
 assert.deepEqual(viewed.inspector.inputs,[{kind:'event',id:'EV-01'}])
 assert.equal(viewed.work.progress.percent,60)
 assert.deepEqual(viewed.related.roadmap.params,{change:'CHG-001'})
 assert.equal(viewed.related.dependencies[0].title,'Progress API')
 assert.equal(viewed.requestExcerpt,'Resume on my phone at the exact second I left my laptop.')
 assert.notEqual(viewed.requestExcerpt,d.overview.taskPeek.requestExcerpt)
 assert.deepEqual(original,before)
})

test('D02-B-T02 review follows the recorded repair, never promotes Web context to Mobile proof',()=>{
 const d=demo({change:'CHG-001'})
 const p=d.developmentPath,r=p.review
 assert.equal(r.taskId,'T07')
 assert.equal(r.attemptId,'02')
 assert.deepEqual(r.attempts.map(a=>[a.id,a.current]),[['01',false],['02',true]])
 assert.deepEqual(r.task.params,{change:'CHG-001',task:'T07',attempt:'02'})
 assert.equal(r.task.page,'task-detail')
 assert.equal(r.evidence.page,'final-validation')
 assert.deepEqual(r.evidence.params,r.task.params)
 assert.match(r.reason,/AC-2/)
 assert.equal(r.proof[0].target.platformId,'web')
 assert.equal(r.proof[0].contextOnly,true)
 assert.equal(d.overview.focus.lastProof,null)
 assert.deepEqual(p.related.next,d.overview.actions.continue)
 assert.equal(path({change:'CHG-001',task:'T12'}).work,null)
 assert.equal(path({change:'CHG-001',task:'T07',attempt:'99'}).work,null)
})

test('D02-B all 11 recorded examples resolve independently, preserving their scope and known stage',()=>{
 const labels=['Implementation','Decision','Planning','Verification','Findings','Goal','Alternatives','Direct revision','Impact','Source documents','Contract']
 const data=demo()
 for(const [index,item] of data.allDevelopments.items.entries()){
  const p=path({change:item.id})
  assert.equal(p.title,item.title)
  assert.equal(p.stages.find(s=>s.key===p.currentStage)?.label,labels[index],item.id)
  assert.equal(p.stages.filter(s=>s.state==='current').length,1)
  assert.equal(p.related.roadmap.params.change,item.id)
  assert.equal(p.related.history.params.change,item.id)
  assert.deepEqual(p.scope.targets,item.targets)
  if(index)assert.notEqual(p.review?.taskId,'T07')
 }
 assert.deepEqual(path({change:'CHG-011'}).scope.serviceNames,['API'])
 const bug=path({change:'CHG-004'})
 assert.equal(bug.work.progress.percent,100)
 assert.equal(bug.status,'Needs review')
 assert.equal(bug.stages.find(s=>s.label==='Diagnosis').action.page,'impact-analysis')
})

test('D02-B-T03 all 12 classifications use their own stage order, conditions and rationale without fictitious work',()=>{
 const base=demo()
 assert.equal(base.developmentPath.work,null)
 assert.equal(base.developmentPath.draft,null)
 for(const row of base.newDevelopment.classifications){
  const p=path({requestId:row.requestId})
  assert.equal(p.work,null)
  assert.equal(p.draft.draftId,row.id)
  assert.equal(p.currentStage,null)
  assert.equal(p.kind,row.kind)
  assert.ok(p.reason)
  assert.doesNotMatch(p.reason,/CHG-001/)
  assert.equal(p.stages.length,p.draft.proposedStages.length)
  assert.equal(new Set(p.stages.map(s=>s.key)).size,p.stages.length)
  assert.ok(p.stages.every(s=>['proposed','skipped'].includes(s.state)&&!s.action?.params.change))
  assert.equal(p.related.roadmap,null)
 }
 assert.match(base.newDevelopment.draft.reasons[0],/without CHG-001/)
 const skip=path({requestId:'sample-02'}).stages.find(s=>s.label==='Impact')
 assert.equal(skip.state,'skipped')
 assert.ok(skip.reason)
 assert.equal(skip.action,null)
 assert.ok(path({requestId:'sample-10'}).stages.some(s=>s.label.includes('rollback')))
 assert.ok(path({requestId:'sample-04'}).stages.some(s=>s.label==='Regression'))
 assert.ok(path({requestId:'sample-06'}).stages.every(s=>s.label!=='Alternatives'))
 assert.ok(path({requestId:'sample-09'}).stages.every(s=>s.key!=='design'))
})

test('D02-B-T04 audit, documentation and work without screens do not require a production step',()=>{
 for(const change of ['CHG-005','CHG-010']){
  const p=path({change})
  assert.ok(!p.related.next)
  assert.ok(p.stages.every(s=>s.action?.page!=='implementation'))
  assert.equal(p.stages.at(-1).label,'Review')
 }
 const api=path({change:'CHG-011'})
 assert.ok(api.scope.skipped.some(row=>row.label==='Design'&&row.reason))
 assert.equal(api.currentStage,'contract')
 assert.equal(api.scope.targets.length,0)
})

test('D02-B-T05 draft changes preserve explicit rechecks and never authorize the new scope',()=>{
 const corrected=path({requestId:'new',corrected:true,baseRevision:'r18'})
 assert.equal(corrected.status,'Revised draft')
 assert.equal(corrected.corrected,true)
 assert.equal(corrected.work,null)
 assert.ok(corrected.scope.included.includes('Online sessions only'))
 assert.deepEqual(corrected.review.recheck.map(r=>r.id),['API-PROG','TC-2'])
 assert.deepEqual(corrected.review.proof,[])
 assert.deepEqual(corrected.review.attempts,[])
 assert.deepEqual(corrected.stages.filter(s=>s.needsReview).map(s=>s.key),['impact-analysis','final-validation'])
 const follow=path({requestId:'follow-up',corrected:true})
 assert.equal(follow.work.id,'CHG-001')
 assert.equal(follow.currentStage,'implementation')
 assert.equal(follow.related.next,null)
 assert.deepEqual(follow.scope.targets.map(t=>t.platformId),['mobile'])
 assert.equal(follow.inspector.key,'implementation')
 assert.deepEqual(follow.review.revisit,['implementation','final-validation'])
 assert.equal(follow.work.progress.percent,60)
 assert.equal(path({change:'CHG-001'}).corrected,false)
 assert.equal(path({requestId:'new',withdrawn:true}).draft,null)
 assert.equal(path({requestId:'new',baseRevision:'old'}).draft,null)
 assert.equal(path({requestId:'new',change:'CHG-001'}).work,null)
})

test('D02-B carries only an answered visibility proposal through the local draft context',()=>{
 for(const answer of ['private','shared']){
  const d=demo({requestId:'saved',answer})
  assert.ok(d.newDevelopment.actions.path.enabled)
  assert.equal(d.developmentPath.draft.draftId,'DEMO-D01')
  assert.equal(d.developmentPath.stages.some(s=>s.key==='impact-analysis'),answer==='shared')
  assert.equal(d.developmentPath.currentStage,null)
 }
 for(const requestId of ['discussion','saved','ambiguous','missing'])
  assert.equal(path({requestId,answer:'later'}).draft,null)
})

test('D02-B-T06 legacy, absent and stale selections never borrow the first path or demo targets',()=>{
 const model=project({title:'Archived manual',status:'Planned',docs:['DOC-1']})
 const before=structuredClone(model)
 const legacy=actual(model,{offline:true})
 assert.equal(legacy.title,'Archived manual')
 assert.equal(legacy.stages.length,0)
 assert.equal(legacy.currentStage,null)
 assert.equal(legacy.related.next,null)
 assert.deepEqual(legacy.scope.targets,[])
 assert.equal(legacy.review.taskId,null)
 assert.equal(legacy.state,'partial')
 assert.equal(actual(model,{change:'missing'}).work,null)
 assert.equal(actual(model,{requestId:'new'}).draft,null)
 assert.equal(developmentData(model).developmentPath.work,null)
 assert.deepEqual(model,before)
 assert.equal(actual(project({path:{revision:'old'}})).work,null)
})

test('D02-B traceability uses explicit stages, authored decisions and only the relevant phase checks',()=>{
 const model=project({status:'In progress',docs:['DOC'],path:{currentStage:'planning',
  review:{revisit:['requirements']},stages:[
   {key:'requirements',label:'Define inputs',order:2,state:'done',decisionIds:['DEC']},
   {key:'planning',label:'Plan',order:3,owner:'Reviewer',prerequisites:['Approved inputs']},
   {key:'discovery',label:'Scope',order:1,state:'done'},{key:'design',label:'Design',applies:false,reason:'No screens'}]},
  parts:[{section:'plan',docId:'DOC',anchor:'section-3'}]},
  {decisions:[{id:'DEC',name:'Keep format',affectedIds:['work']},{id:'OTHER',affectedIds:['unrelated']}]})
 model.content.phaseReviews=[{changeId:'other',milestone:'Other'},{changeId:'work',milestone:'Plan'}]
 const p=actual(model)
 assert.deepEqual(p.stages.map(s=>s.key),['discovery','requirements','planning','design'])
 assert.equal(p.stages[1].state,'review')
 assert.equal(p.stages[3].action,null)
 assert.equal(p.inspector.owner,'Reviewer')
 assert.equal(p.stages[2].source[0].section,'section-3')
 assert.deepEqual(p.scope.decisionIds,['DEC'])
 assert.deepEqual(p.scope.phaseReviews.map(r=>r.milestone),['Plan'])
 assert.deepEqual(p.inspector.prerequisites,['Approved inputs'])
 assert.equal(selectDevelopmentPath(p,{stage:'unrelated'}).inspector,null)
})

test('D02-B conflicting or ambiguous stage records never confer a current step or unsafe actions',()=>{
 const d=actual(project({stage:'Planning',path:{stages:[
  {key:'planning',label:'Planning'},{key:'implementation',label:'Work',state:'current'},
  {key:'duplicate',label:'First'},{key:'duplicate',label:'Other'}]}}))
 assert.equal(d.currentStage,null)
 assert.equal(d.related.next,null)
 assert.ok(d.stages.every(s=>!s.action))
 assert.ok(d.issues.some(i=>i.code==='invalid-stage'))
 assert.ok(d.issues.some(i=>i.code==='stage-conflict'))
})

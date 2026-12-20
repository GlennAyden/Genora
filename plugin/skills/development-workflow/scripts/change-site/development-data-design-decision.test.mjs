import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectDesignDecision as select} from './development-data.mjs'

const view=(page,id)=>select(page,{action:'view',optionId:id})
const act=(page,action,options)=>select(page,{action,baseRevision:page.revision,...options})
const demo=(viewId='LP-D-DEFAULT',options={})=>developmentData(developmentDemo(),
 {mode:'demo',change:'CHG-001',page:'design-decision',designSelection:{viewId},...options}).designDecision
const read=(model,options={})=>developmentData(model,{change:'work',...options}).designDecision
const at='2026-12-01T12:00:00Z'
function example(){
 const shape={platformId:'site',device:'Phone',state:'Error',width:390,height:844,orientation:'portrait',theme:'light'}
 const captureMeta={...shape,screenId:'player',viewId:'retry',captureKind:'browser',designRevision:'v1',revision:'code1'}
 return {id:'legacy',targets:[{id:'site',platform:'web'}],
  screens:[{id:'player',name:'Player',platformId:'site',explorationId:'player-set',designStatus:'Approved',
   views:[{...shape,id:'retry',before:'assets/old.png',design:'assets/new.png',actual:'assets/retry.png',
    captureMeta,designRevision:'v1',captured:'2026-12-02T12:00:00Z',comparison:{state:'ready',comparable:true,verified:true}}],
   options:[{id:'original',label:'Original',views:[{...shape,design:'assets/old.png'}]},
    {id:'revision',label:'Revision',views:[{...shape,design:'assets/new.png'}]}],
   approval:{optionId:'revision',at,screenId:'player',explorationId:'player-set',reason:'Keep the saved position.'}}],
  tasks:[{id:'T',status:'Planned',screenId:'player'}],
  content:{revision:'live',changePages:{items:[{id:'work',screenIds:['player'],taskIds:['T']}]}}}
}

test('D07-A-T01 A → B → C → B changes only the viewed alternative',()=>{
 const input=developmentDemo(),before=structuredClone(input)
 const result=developmentData(input,{change:'CHG-001',mode:'demo'})
 let page=result.designDecision
 assert.equal(page.context.viewId,result.design.selection.viewId)
 assert.equal(page.proposal.id,'E01')
 assert.equal(page.visual.state,'Awaiting selection')
 for(const id of ['A','B','C','B']){
  page=view(page,id)
  assert.equal(page.viewedOptionId,id)
  assert.equal(page.phase,'preview')
  assert.equal(page.candidate,null)
  assert.equal(page.visual.optionId,null)
  assert.equal(page.actions.exploration.params.option,id)
  assert.equal(page.comparison.comparable,false)
 }
 assert.deepEqual(page.options.map(o=>o.sourceId),['53:7436','53:7438','53:7439'])
 assert.deepEqual(input,before)
})

test('D07-A-T02 cancelling confirmation retains option B and leaves both screens independent',()=>{
 const player=view(demo(),'A')
 const library=view(demo('CL-D-DEFAULT'),'B')
 const staged=act(library,'choose')
 assert.equal(staged.context.explorationId,player.context.explorationId)
 assert.equal(staged.options[1].sourceId,'53:7420')
 assert.deepEqual(staged.candidate.impact.map(r=>r.id),['SCR-CL','CL-D-DEFAULT'])
 assert.equal(staged.consequences.taskIds.includes('T07'),false)
 const cancelled=act(staged,'cancel')
 assert.equal(cancelled.phase,'preview')
 assert.equal(cancelled.viewedOptionId,'B')
 assert.equal(cancelled.candidate,null)
 assert.equal(cancelled.options.length,3)
 assert.equal(player.viewedOptionId,'A')
 assert.equal(player.visual.optionId,null)
})

test('D07-A-T03 Mobile Error uses only E04 and its matching archive with no desktop fallback',()=>{
 const d=demo('LP-M-ERROR')
 assert.equal(d.proposal.id,'E04')
 assert.equal(d.proposal.cta,'Coba lagi')
 assert.deepEqual(d.proposal.caseIds,['TC-2','TC-4'])
 assert.equal(d.comparison.before.id,'53:7447')
 assert.deepEqual(d.options,[])
 assert.equal(d.actions.exploration,null)
 assert.equal(d.actions.compare,null)
 assert.equal(d.actions.prototype,null)
 assert.equal(view(d,'A').viewedOptionId,null)
 const small=act(d,'choose',{mode:'small-edit'})
 assert.equal(small.phase,'confirm')
 assert.equal(small.candidate.optionId,null)
 assert.equal(act(small,'confirm').phase,'confirmed')
 assert.equal(act(small,'cancel').context.viewId,'LP-M-ERROR')
 assert.doesNotMatch(JSON.stringify(d),/53:7436|163:58020/)
})

test('D07-A-T04 comparison and prototype actions remain bound to a view, not a visual approval',()=>{
 const d=view(demo(),'B')
 assert.equal(d.options[1].explorationSourceId,'53:23977')
 assert.equal(d.options[1].compareId,'163:58115')
 assert.equal(d.comparison.before.id,'53:7437')
 assert.equal(d.prototypeSourceId,'53:14977')
 for(const key of ['compare','prototype','exploration']){
  assert.equal(d.actions[key].params.variant,'LP-D-DEFAULT')
  assert.equal(d.actions[key].params.item,'SCR-LP')
  assert.equal(d.actions[key].params.state,'Default')
 }
 assert.equal(d.actions.prototype.params.option,undefined)
 assert.equal(d.prototype,null)
 assert.equal(d.visual.at,null)
})

test('D07-A-T05 LP-B1 is a local preview; Done never updates visual status, evidence or progress',()=>{
 const d=demo()
 const chosen=act(view(d,'B'),'choose')
 assert.equal(chosen.candidate.proposedRevision,'LP-B1')
 const confirmed=act(chosen,'confirm')
 assert.equal(confirmed.candidate.confirmed,true)
 assert.equal(confirmed.visual.at,null)
 assert.deepEqual(confirmed.consequences.taskIds,['T07'])
 assert.equal(confirmed.consequences.tasks[0].title,'Sync across devices')
 assert.equal(confirmed.active.progress.done,6)
 const done=act(confirmed,'done')
 assert.equal(done.phase,'idle')
 assert.equal(done.visual.state,'Awaiting selection')
 assert.equal(done.candidate,null)
 assert.equal(done.viewedOptionId,null)
 assert.deepEqual(done.options,d.options)
})

test('D07-A-T06 defer preserves the last option; changed scope, revision or reason requires a new confirmation',()=>{
 for(const key of ['LP-D-DEFAULT','CL-D-DEFAULT'])for(const id of ['B','C']){
  const staged=act(view(demo(key),id),'choose')
  const deferred=act(staged,'defer')
  assert.equal(deferred.candidate.deferred,true)
  assert.equal(deferred.viewedOptionId,id)
  assert.equal(act(deferred,'view').viewedOptionId,id)
  for(const change of [{baseRevision:'r17'},{screenId:'not-this-screen'},{reason:'different'},{optionId:'A'}]){
   const conflict=act(staged,'confirm',change)
   assert.equal(conflict.phase,'conflict')
   assert.equal(conflict.candidate,null)
  }
 }
})

test('D07-A read-only and offline previews never grant a design choice',()=>{
 for(const opts of [{offline:true},{readOnly:true},{canEdit:false}]){
  const d=view(demo('LP-D-DEFAULT',opts),'C')
  assert.equal(d.viewedOptionId,'C')
  assert.equal(d.canChoose,false)
  assert.equal(act(d,'choose').candidate,null)
 }
 const original=example(),before=structuredClone(original),page=read(original)
 assert.equal(page.visual.optionId,'revision')
 assert.equal(page.visual.state,'Approved')
 assert.equal(page.comparison.comparable,true)
 const preview=view(page,'original')
 assert.equal(preview.comparison.comparable,false)
 assert.equal(preview.visual.optionId,'revision')
 assert.equal(act(preview,'choose').candidate,null)
 assert.deepEqual(original,before)
})

test('D07-A legacy edits with one reference need no invented alternatives',()=>{
 const m=example(),s=m.screens[0]
 delete s.options
 delete s.approval
 delete s.designStatus
 s.designMode='small-edit'
 s.designEdits=[{id:'fix',viewId:'retry',reason:'Clarify the retry action.',caseIds:['check']}]
 const d=read(m)
 assert.equal(d.context.mode,'small-edit')
 assert.equal(d.proposal.id,'fix')
 assert.deepEqual(d.options,[])
 assert.equal(d.visual.at,null)
 assert.equal(d.consequences.tasks[0].id,'T')
 assert.equal(d.consequences.recheck[0].id,'check')
})

test('D07-A a different exploration, screen or capture orientation invalidates the comparison',()=>{
 for(const change of [{explorationId:'other'},{screenId:'other'},{designRevision:'v0'},{viewId:'another'},{at:'invalid'}]){
  const m=example()
  Object.assign(m.screens[0].approval,change)
  const d=read(m)
  assert.equal(d.visual.optionId,null)
  assert.equal(d.references.some(r=>r.approval),false)
  assert.equal(d.comparison.comparable,false)
  assert.ok(d.issues.some(i=>i.code==='approval-scope'))
 }
 const m=example()
 m.screens[0].views[0].captureMeta.orientation='landscape'
 assert.equal(read(m).comparison.comparable,false)
 assert.equal(read(m,{designSelection:{viewId:'absent'}}).context,null)
})

test('D07-A stale prototype approval remains historical and never implies native execution',()=>{
 const m=example(),s=m.screens[0]
 s.codePrototype={runtime:'native',revision:'p2',approval:{revision:'p1',at}}
 s.prototypeState='stale'
 const d=read(m)
 assert.equal(d.visual.optionId,'revision')
 assert.equal(d.prototype.revision,'p2')
 assert.equal(d.prototype.approvedRevision,'p1')
 assert.equal(d.prototype.current,false)
 assert.deepEqual(d.prototype.evidence,[])
 assert.equal(d.comparison.comparable,false)
})

test('D07-A unlinked, mismatched and private options cannot borrow a preview or expose a source',()=>{
 const m=example()
 const screen=m.screens[0]
 screen.options.push({id:'other',views:[{device:'Desktop',state:'Default',design:'assets/desktop.png'}]},
  {id:'private',private:true,note:'restricted note',image:'assets/private.png'},
  {id:'blank',image:'https://example.invalid/private'})
 const d=read(m)
 assert.equal(d.options.find(o=>o.id==='other').matches,false)
 assert.equal(d.options.find(o=>o.id==='blank').preview,null)
 assert.equal(view(d,'other').actions.exploration,null)
 assert.doesNotMatch(JSON.stringify(d),/desktop.png|private.png|restricted note|example.invalid/)
})

test('D07-A all six desktop alternatives resolve to the original exploration, comparison and prototype',()=>{
 const references=[
  ['LP-D-DEFAULT','53:7437','53:14977',['53:10477','53:23977','53:24277'],['53:11677','163:58115','163:58116']],
  ['CL-D-DEFAULT','53:7419','53:14677',['53:10177','53:23377','53:23677'],['53:11377','163:58106','163:58107']]]
 for(const [key,before,prototype,exploration,compare] of references){
  const d=demo(key)
  assert.equal(d.prototypeSourceId,prototype)
  assert.deepEqual(d.options.map(o=>o.explorationSourceId),exploration)
  assert.deepEqual(d.options.map(o=>o.compareId),compare)
  assert.ok(d.options.every(o=>o.beforeId===before))
 }
})

test('D07-A E07 keeps the provisional library Before separate from D07 and verified captures',()=>{
 const data=developmentData(developmentDemo(),{mode:'demo',change:'CHG-001',designSelection:{viewId:'CL-D-DEFAULT'}})
 const d=data.designDecision
 assert.equal(d.proposal.id,'E07')
 assert.equal(d.evidence.title,'Desktop evidence provisional')
 assert.equal(d.evidence.summary,'Compare uses Desktop Default. A capture exists, but approval and revision details are pending.')
 const archive=d.references.find(r=>r.kind==='archive-capture')
 assert.equal(archive.sourceId,'53:7419')
 assert.equal(archive.validity,'provisional')
 assert.equal(archive.approval,null)
 assert.equal(d.comparison.actual,null)
 assert.equal(d.comparison.comparable,false)
 assert.equal(d.visual.state,'Awaiting selection')
 assert.equal(view(d,'B').comparison.before.id,archive.sourceId)
 assert.deepEqual(data.design.selection.references.map(r=>r.sourceId),['53:7418'])
 assert.equal(data.design.references.some(r=>r.sourceId==='53:7419'),false)
 assert.equal(d.references.some(r=>r.kind==='capture'),false)
})

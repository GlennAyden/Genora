import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectPlanning} from './development-data.mjs'

const data=(model,options={})=>developmentData(model,{page:'planning',mode:'demo',change:'CHG-001',...options})
const demo=options=>data(developmentDemo(),options).planning
const service=()=>({id:'project',content:{revision:'r1',changePages:{items:[
 {id:'job',title:'Service update',stage:'Planning',status:'Planned',taskIds:['t'],planning:{
  revision:'P1',readiness:{changeId:'job',projectId:'project',revision:'r1',taskIds:['t'],
   status:'ready',checks:[{code:'roadmap',status:'ready',message:'Task order checked.'}]}}}]}},
 tasks:[{id:'t',name:'Copy records',status:'Planned',steps:['Copy rows']}]})
const group=m=>m.content.changePages.items[0]
const real=m=>data(m,{mode:'static',change:'job'}).planning
const testing=p=>p.workstreams.find(w=>w.kind==='testing')
const has=(p,key)=>p.readiness?.outstanding.includes(key)

test('D08-T01 planning shares D03 order, active progress and a single ungrouped check',()=>{
 const m=developmentDemo(),before=structuredClone(m)
 const {planning:p,roadmap,overview}=data(m)
 assert.deepEqual(p.assignments.map(t=>t.taskId),roadmap.tasks.map(t=>t.id))
 assert.deepEqual(p.work.progress,roadmap.summary.progress)
 assert.deepEqual([p.work.progress.done,p.work.progress.total,overview.projectProgress.total],[6,10,41])
 assert.deepEqual(p.phases.map(f=>[f.id,f.milestones[0],f.progress.done,f.progress.total]),
  [['PH1','M01',3,3],['PH2','M02',3,5],['PH3','M03',0,1]])
 assert.equal(p.selection.phaseId,'PH2')
 assert.deepEqual(p.ungrouped.map(t=>t.taskId),['T10'])
 assert.deepEqual(p.ungrouped[0].suggestedAfter,['T03'])
 assert.deepEqual(roadmap.tasks.find(t=>t.id==='T10').depends,[])
 assert.deepEqual(m,before)
})

test('D08-T02 the Desktop and Mobile blocker refer to the same current attempt and task detail',()=>{
 const {planning:p,roadmap}=data(developmentDemo())
 assert.deepEqual(p.chain.map(t=>[t.taskId,t.label]),[['T06','Done'],['T07','Reopened'],['T08','Blocked']])
 assert.equal(p.blocker.label,'T08 on hold')
 assert.equal(p.blocker.title,'Why T08 is blocked')
 assert.equal(p.holdReason,'T07 reopened after the phone resumed too early.')
 assert.equal(p.holdShort,'T07 reopened after Mobile failed')
 const [,active,waiting]=p.chain
 assert.deepEqual(waiting.depends,['T07'])
 assert.equal(active.stepNames[2],'Connect mobile client')
 assert.deepEqual(active.criterionIds,['AC-2'])
 assert.deepEqual(active.caseIds,['TC-2'])
 assert.deepEqual(active.destination.params,{change:'CHG-001',task:'T07',attempt:'02'})
 assert.equal(active.destination.page,'task-detail')
 assert.equal(p.actions.roadmap.page,'roadmap')
 assert.equal(p.actions.roadmap.params.change,'CHG-001')
 assert.deepEqual(p.actions.implementation,roadmap.plan.implementation)
 assert.equal(p.actions.implementation.page,'implementation')
})

test('D08-T03 an R2 reconnect check never edits R1, Delivery tasks, results or progress',()=>{
 const p=demo(),before=structuredClone(p)
 const next=selectPlanning(p,{action:'preview',baseRevision:'R1',phaseId:'PH3'})
 assert.equal(next.preview,true)
 assert.deepEqual([next.plan.activeRevision,next.plan.revision,next.selection.phaseId],['R1','R2','PH3'])
 assert.deepEqual(testing(next).caseIds,['TC-1','TC-2','TC-3','TC-4'])
 assert.deepEqual(next.diff.retest,[{kind:'case',id:'TC-4'}])
 assert.deepEqual(next.assignments,before.assignments)
 assert.deepEqual(next.work.progress,before.work.progress)
 assert.deepEqual(next.comparison,before.comparison)
 assert.equal(selectPlanning(next,{phaseId:'PH1'}).preview,true)
 const cancelled=selectPlanning(next,{action:'cancel'})
 assert.deepEqual(cancelled.workstreams,p.workstreams)
 assert.equal(cancelled.plan.revision,'R1')
 assert.equal(selectPlanning(next,{action:'reset'}).preview,false)
 assert.deepEqual(p,before)
})

test('D08-T04 stale, offline or read-only edits stay out of the active plan',()=>{
 for(const options of [{offline:true},{readOnly:true},{canEdit:false}]){
  const p=demo({...options,planningSelection:{action:'preview'}})
  assert.equal(p.preview,false)
  assert.equal(p.plan.revision,'R1')
  assert.equal(p.holdShort,'T07 reopened after Mobile failed')
 }
 const stale=selectPlanning(demo(),{action:'preview',baseRevision:'old',phaseId:'unknown'})
 assert.equal(stale.preview,false)
 assert.ok(stale.previewReason)
 assert.equal(stale.selection.phaseId,null)
 assert.ok(stale.selection.reason)
})

test('D08-T05 no fallback to a sample, another change, or an ambiguous task index',()=>{
 for(const p of [demo({change:'CHG-002'}),demo({mode:'static'}),real(service())]){
  assert.equal(p.example,false)
  assert.equal(p.canRevise,false)
  assert.equal(p.diff,null)
  assert.deepEqual(p.phases,[])
 }
 assert.equal(demo({change:'missing'}).plan,null)
 const m=service()
 m.tasks.push({...m.tasks[0]})
 assert.deepEqual(real(m).assignments,[])
 assert.ok(has(real(m),'missing-task'))
 m.studioDetails={tasks:true}
 assert.equal(real(m).state,'pending')
})

test('D08-T06 migration needs recovery and planned replacement needs a matching regression',()=>{
 const m=service()
 const streams=group(m).planning.workstreams=[{kind:'migration',applies:true,reason:'Copy records.',taskIds:['t']}]
 m.tasks[0].replacements=[{from:'src/old.js',to:'src/new.js',disposition:'retain',reason:'Compatibility',caseIds:[]}]
 const p=real(m)
 assert.ok(has(p,'migration-recovery'))
 assert.ok(has(p,'replacement-tests'))
 assert.equal(p.readiness.status,'review')
 assert.equal(p.replacement[0].decision,'retain')
 assert.equal(p.replacement[0].before.id,'src/old.js')
 streams.push({kind:'recovery',applies:true,reason:'Restore the last verified copy.'})
 m.cases=[{id:'compat',name:'Compatibility'}]
 m.tasks[0].replacements[0].caseIds=['compat']
 const fixed=real(m)
 assert.equal(fixed.readiness.status,'ready')
 assert.deepEqual(fixed.replacement[0].caseIds,['compat'])
 assert.deepEqual(fixed.comparison.actual,[])
 assert.equal(fixed.actions.implementation,null)
})

test('D08-T07 docs-only and legacy milestone records require neither invented phases nor a migration',()=>{
 const m=service()
 const plan=group(m).planning
 delete plan.readiness
 plan.workstreams=[{kind:'documentation',applies:true,reason:'Revise the guide.'}]
 m.tasks[0].milestone='Guide'
 let p=real(m)
 assert.deepEqual(p.workstreams.map(s=>s.kind),['documentation'])
 assert.equal(p.readiness,null)
 assert.equal(p.plan.state,'Recorded')
 delete group(m).planning
 p=real(m)
 assert.equal(p.milestones[0].name,'Guide')
 assert.deepEqual(p.phases,[])
 assert.equal(p.readiness,null)
 assert.equal(p.actions.implementation,null)
 assert.ok(p.comparison.unknown.length)
})

test('D08-T08 an exported structural check alone cannot authorize work or certify rendering',()=>{
 const m=service(),plan=group(m).planning
 plan.sequence={body:['t'],mermaid:['t']}
 plan.authorization={state:'approved',eventId:'ok',changeId:'job',projectId:'project',revision:'r1'}
 const p=real(m)
 assert.equal(p.readiness.status,'ready')
 assert.equal(p.readiness.authorization,null)
 assert.equal(p.readiness.rendered,null)
 assert.equal(p.plan.state,'Recorded')
 m.events=[{id:'ok',changeId:'job',authorized:true,revision:'r1'}]
 assert.deepEqual(real(m).readiness.authorization,{kind:'event',id:'ok'})
 m.events[0].revision='older'
 assert.equal(real(m).readiness.authorization,null)
 plan.sequence.mermaid=['unrelated']
 assert.ok(has(real(m),'plan-mapping'))
})

test('D08-T09 readiness reports are bound to the project, change, active members and both revisions',()=>{
 for(const patch of [{revision:'old'},{projectId:'other'},{planRevision:'P0'},{changeId:'other'},
  {taskIds:[]},{taskIds:['t','t']},{taskIds:['u']}]){
  const m=service()
  Object.assign(group(m).planning.readiness,patch)
  const p=real(m)
  assert.ok(has(p,'readiness-scope'))
  assert.equal(p.readiness.source,'partial')
 }
 const m=service()
 group(m).planning.readiness.private=true
 assert.equal(real(m).readiness,null)
 group(m).planning.sourceRevision='old'
 assert.equal(real(m).state,'unavailable')
})

test('D08-T10 cycles and missing prerequisites never certify the implementation order',()=>{
 const m=service()
 group(m).taskIds.push('u')
 m.tasks[0].depends=['u']
 m.tasks.push({id:'u',status:'Planned',depends:['t']})
 const p=real(m)
 assert.equal(p.orderConflict,true)
 assert.ok(has(p,'order-conflict'))
 assert.equal(p.actions.implementation,null)
 m.tasks[1].depends=['missing']
 assert.ok(has(real(m),'missing-task'))
})

test('D08-T11 substantial scope requires linked criteria, feature ownership and shareable steps',()=>{
 const m=service()
 group(m).scale='substantial'
 group(m).requirementIds=['R']
 m.requirements=[{id:'R',name:'Retention',text:'Retain the record.',featureId:'A'}]
 m.criteria=[{id:'C',text:'Kept.',requirementId:'R'},{id:'D',text:'Restorable.',requirementId:'R'}]
 Object.assign(m.tasks[0],{featureIds:['B'],criterionIds:['C'],steps:['']})
 const p=real(m)
 for(const key of ['scope-decision','task-steps','criterion-owner','criteria-mapping'])assert.ok(has(p,key),key)
 assert.equal(p.readiness.status,'review')
})

test('D08-T12 sensitive commands, private notes and machine paths stay out of planning',()=>{
 const m=service()
 m.tasks[0].steps=['Check the copy','token=private-value','sudo migrate','npm run production']
 m.tasks[0].replacements=[{from:'C:/Users/private-person/app.js',to:'src/live.js',disposition:'remove'}]
 group(m).planning.workstreams=[{kind:'private-note',private:true,reason:'internal-only'},
  {kind:'migration',applies:false,reason:'psql production'}]
 const before=structuredClone(m),p=real(m)
 assert.deepEqual(p.assignments[0].stepNames,['Check the copy'])
 assert.equal(p.replacement[0].before,null)
 assert.ok(has(p,'exclusion'))
 assert.doesNotMatch(JSON.stringify(p),/private-person|private-value|sudo migrate|npm run production|internal-only|psql production/)
 assert.deepEqual(m,before)
})

test('D08-T13 explicit plan phases and revision comparisons are scoped and cannot be edited on real data',()=>{
 const m=service(),plan=group(m).planning
 plan.phases=[{id:'a',name:'Prepare',taskIds:['t']},{id:'b',name:'Verify',taskIds:['t','foreign']}]
 plan.diff={baseRevision:'P1',candidateRevision:'P2',projectId:'project',changeId:'job',sourceRevision:'r1',
  added:[{kind:'case',id:'new'}]}
 const p=real(m)
 assert.ok(has(p,'phase-overlap'))
 assert.ok(has(p,'phase-scope'))
 assert.equal(p.assignments[0].phaseId,null)
 assert.equal(p.diff.candidateRevision,'P2')
 assert.equal(p.canRevise,false)
 plan.diff.changeId='another'
 assert.equal(real(m).diff,null)
 assert.ok(has(real(m),'comparison-scope'))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'
import {developmentData,developmentDemo,implementationDemoModel,operationDiscovery,selectImplementation} from './development-data.mjs'
import {designFromWorkspace,intentURL,readDevelopment} from './development-route.mjs'
import {readRoute} from './workspace-route.mjs'

// Two independent revisions, two unrelated targets, and a phone-sized Web view.
function model(){
 const at='2026-12-20T10:00:00Z'
 const m={id:'project',title:'Case review',projectVersion:'1.2.0',
  content:{revision:'documents-3',changePages:{items:[]},environmentResults:[],evidenceState:{}},
  testing:{revision:'build-2',outcomes:[]},
  targets:[{id:'web',name:'Website',platform:'web'},{id:'app',name:'Android',platform:'android'}],
  features:[{id:'feature',name:'Reader'}],
  screens:[{id:'reader',name:'Reader',platformId:'web',featureIds:['feature'],
   views:[{id:'phone-error',device:'Mobile',state:'Error',design:'assets/error.png'},
    {id:'large',device:'Desktop',state:'Default',design:'assets/main.png'}]}],
  incidents:[{id:'incident',name:'Late reply',state:'Open',platformId:'app',relatedIds:['task-app','case-app']}],
  controls:[{id:'access',name:'Check access',area:'access'}],
  releases:[{id:'web-build',version:'1.2.0',platformId:'web',taskIds:['task-web'],status:'Pending'}],
  tasks:[],requirements:[],criteria:[],cases:[],evidence:[],runs:[]}
 for(const [platformId,device,environment,result] of [['web','Desktop','Staging','passed'],['app','Phone','Device','failed']]){
  const taskId='task-'+platformId,criterion='check-'+platformId,caseId='case-'+platformId,runId='run-'+platformId
  const changeId='change-'+platformId,requirementId='req-'+platformId,proof='proof-'+platformId
  const scope={platformId,device,environment,revision:m.testing.revision}
  m.content.changePages.items.push({id:changeId,title:'Review',stage:'Implementation',status:'In progress',
   activeTaskId:taskId,taskIds:[taskId],requirementIds:[requirementId],scope:{screens:platformId==='web'?['reader']:[]}})
  m.tasks.push({id:taskId,status:'In progress',name:'Check',platformId,featureIds:['feature'],criterionIds:[criterion],
   caseIds:[caseId],activeAttemptId:'A',attempts:[{id:'A',revision:scope.revision}]})
  m.requirements.push({id:requirementId,featureId:'feature',text:'Open the record.'})
  m.criteria.push({id:criterion,requirementId,targetIds:[platformId],text:'Record opens.'})
  m.cases.push({id:caseId,name:'Open record',criterionIds:[criterion],targetId:'feature',kind:'integration',
   targets:[{targetId:platformId,device,environment}]})
  m.runs.push({...scope,id:runId,taskId,attemptId:'A',changeId,caseId,at,result,evidenceIds:[proof]})
  m.evidence.push({...scope,id:proof,kind:'integration',targetId:'feature',at})
  m.content.environmentResults.push({...scope,caseId,runId,result,required:true})
  m.content.evidenceState[proof]='Valid'
  m.testing.outcomes.push({stage:'goal',changeId,at,revision:scope.revision,caseIds:[caseId],
   summary:'Reviewed the response.',verdict:result==='passed'?'met':'open'})
 }
 return m
}
const project=(m,platform='web',workspace=workspaceData(m))=>developmentData(m,{
 workspace,page:'task-detail',change:'change-'+platform,task:'task-'+platform,attempt:'A'})
const route=intent=>readRoute(intentURL(intent))

test('Workspace → Development → Quality preserves tested revision, task identity and environment independently of document revision',()=>{
 const m=model(),before=structuredClone(m),workspace=workspaceData(m)
 for(const key of ['web','app']){
  const d=project(m,key,workspace)
  const result=workspace.quality.results.find(r=>r.platformId===key)
  assert.equal(d.snapshot.revision,workspace.project.revision)
  assert.equal(d.snapshot.testingRevision,workspace.quality.coverage.revision)
  assert.equal(d.snapshot.testingRevision,'build-2')
  const evidence=d.taskDetail.attempts[0].proofs[0]
  assert.equal(evidence.validity,'current')
  assert.equal(evidence.runId,result.runId)
  assert.equal(d.implementation.execution[0].lastResult.ref.id,evidence.ref.id)
  assert.equal(d.changeHistory.attempts[0].proofs[0].ref.id,evidence.ref.id)
  assert.equal(d.requirements.criteria[0].status,key==='web'?'Passed':'Failed')
  assert.equal(d.planning.comparison.outcomes[0].revision,'build-2')
  assert.equal(d.finalValidation.scope.revision,'build-2')
  assert.equal(d.finalValidation.goalOutcome.status,key==='web'?'ready':'blocked')
  assert.deepEqual(d.completionHandoff.result.openCriteria,d.finalValidation.summary.openIds)
  for(const action of [d.taskDetail.actions.quality,d.finalValidation.actions.quality,d.requirements.criteria[0].actions.quality]){
   const to=route(action)
   assert.equal(to.page,'Quality')
   assert.equal(to.tab,'Cases & evidence')
   assert.equal(to.item,result.caseId)
   assert.equal(to.params.get('target'),key)
   assert.equal(to.params.get('environment'),result.environment)
  }
 }
 assert.deepEqual(m,before)
})

test('Workspace test revision changes invalidate a previous assessment and stale Workspace without changing the document ID',()=>{
 const m=model(),workspace=workspaceData(m)
 const previous=project(m,'web',workspace)
 m.testing.revision='build-3'
 const now=developmentData(m,{workspace,change:'change-web',task:'task-web',finalValidationSelection:previous.finalValidation.selection})
 assert.equal(now.snapshot.revision,'documents-3')
 assert.equal(now.snapshot.testingRevision,'build-3')
 assert.equal(now.taskDetail.attempts[0].proofs[0].validity,'stale')
 assert.equal(now.requirements.criteria[0].status,'Needs review')
 assert.equal(now.finalValidation.selected,null)
 assert.equal(now.finalValidation.summary.passed,0)
 assert.equal(now.implementation.execution[0].lastResult,null)
 assert.deepEqual(now.planning.comparison.outcomes,[])
 assert.notEqual(now.finalValidation.goalOutcome.status,'ready')
})

test('Workspace Release task and Operations task reach only the declared case targets even without a reproduction or change',()=>{
 const m=model()
 const workspace=workspaceData(m)
 for(const [id,expected] of [[workspace.releases.items[0].taskIds[0],'web'],['task-app','app']]){
  const task=developmentData(m,{workspace,page:'task-detail',task:id}).taskDetail
  assert.equal(task.reproduction,null)
  assert.equal(task.actions.quality.params.target,expected)
  assert.equal(route(task.actions.quality).item,'case-'+expected)
 }
 const source=m.tasks[0]
 delete source.platformId
 m.cases[0].targets.push({targetId:'app',device:'Phone',environment:'Device'})
 assert.equal(project(m).taskDetail.actions.quality.params.target,undefined)
 source.platformId='web'
 m.cases[0].targets.push({targetId:'web',device:'Desktop',environment:'Production'})
 const target=project(m).taskDetail.actions.quality.params
 assert.equal(target.target,'web')
 assert.equal(target.environment,undefined)
})

test('Workspace Specification → Development Design → Workspace Preview retains the Mobile error view on the Web platform',()=>{
 const m=model(),workspace=workspaceData(m)
 const screen=workspace.design.screens[0],view=screen.views.find(v=>v.id==='phone-error')
 assert.deepEqual(screen.changeIds,['change-web'])
 const request=readDevelopment(designFromWorkspace(screen,view))
 assert.equal(request.change,'change-web')
 const d=developmentData(m,{workspace,...request})
 assert.equal(d.design.selection.viewId,view.id)
 const back=route(d.design.actions.preview)
 assert.equal(back.tab,'Preview')
 assert.equal(back.item,'reader')
 assert.equal(back.params.get('variant'),view.id)
 assert.equal(back.params.get('platform'),'web')
 assert.equal(back.params.get('device'),'Mobile')
 assert.equal(back.params.get('state'),'Error')
})

test('A screen with unknown, conflicting, restricted or outdated ownership has no guessed change',()=>{
 const m=model(),[a,b]=m.content.changePages.items
 const screen=()=>workspaceData(m).design.screens[0]
 b.directIds=['reader']
 assert.deepEqual(screen().changeIds,['change-web','change-app'])
 assert.equal(screen().changeId,null)
 assert.equal(readDevelopment(designFromWorkspace(screen())).page,'all-developments')
 b.private=true
 assert.equal(screen().changeId,a.id)
 a.designScope={revision:'old'}
 assert.equal(screen().changeId,null)
 delete a.designScope
 m.screens.push({...m.screens[0]})
 assert.equal(screen().changeId,null)
 m.screens.pop()
 delete m.content.changePages
 assert.deepEqual(screen().changeIds,[])
})

test('Workspace Operations → Discovery returns to the original incident or access control without synthesizing a work item',()=>{
 const m=model(),workspace=workspaceData(m)
 for(const [kind,id,section] of [['incident','incident','Investigation'],['control','access','Access control']]){
  const origin=operationDiscovery(m,{workspace,kind,id})
  const d=developmentData(m,{workspace,page:'discovery',...origin})
  const back=route(d.discovery.actions.back)
  assert.equal(d.discovery.work,null)
  assert.equal(back.page,'Operations')
  assert.equal(back.item,id)
  assert.equal(back.params.get('section'),section)
 }
})

test('A different simulation with identical project ID and revision cannot lend its missing results or task totals',()=>{
 const base=developmentDemo(),original=workspaceData(base)
 let p=developmentData(base,{mode:'demo',change:'CHG-001'}).implementation
 for(const action of ['step4','finish','retest','review','confirm'])
  p=selectImplementation(p,{action,taskId:'T07',attemptId:'02',baseRevision:p.revision})
 const updated=implementationDemoModel(base,p.selection)
 const after=developmentData(updated,{mode:'demo',change:'CHG-001',workspace:original})
 assert.equal(after.snapshot.revision,original.project.revision)
 assert.equal(after.implementation.scope.progress.done,7)
 assert.equal(after.finalValidation.summary.passed,3)
 assert.equal(original.overview.progress.done,11)
 assert.equal(after.overview.projectProgress.done,12)
})

test('Private document events stay filtered in both areas, including derived recent entries and screen events',()=>{
 const m=model()
 m.docs=[{id:'hidden-doc',title:'Private guide',private:true}]
 m.events=[{id:'e',name:'Private source title',docId:'hidden-doc',affectedIds:['reader'],changeId:'change-web'}]
 m.content.memory={timeline:[{id:'e',name:'Private cached title'}]}
 const before=structuredClone(m),w=workspaceData(m),d=project(m,'web',w)
 assert.equal(w.design.events.length,0)
 assert.equal(w.overview.recent.some(x=>x.id==='e'),false)
 assert.equal(d.changeHistory.items.some(x=>x.id==='e'),false)
 assert.doesNotMatch(JSON.stringify([w.overview.recent,d.overview.activity,w.knowledge.memory]),/Private source title|Private cached title/)
 assert.deepEqual(m,before)
})

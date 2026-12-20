import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectRequirements} from './development-data.mjs'
import {workspaceData} from './workspace-data.mjs'

const view=(model,options={})=>developmentData(model,{page:'requirements',mode:'demo',change:'CHG-001',...options}).requirements
const row=(page,id)=>page.criteria.find(c=>c.id===id)
const demo=options=>view(developmentDemo(),options)
const draft=requestId=>demo({change:undefined,requestId})
const example=()=>({id:'server',content:{revision:'v1',changePages:{items:[
 {id:'change',title:'Update a service',taskIds:['T'],requirementIds:['R'],stage:'Requirements',status:'In progress'}]}},
 tasks:[{id:'T',name:'Review the response',status:'Planned',criterionIds:['X']}],
 requirements:[{id:'R',name:'Response',text:'Return a reason.',docId:'proposal'}],
 docs:[{id:'proposal',title:'Service proposal'}],criteria:[{id:'X',requirementId:'R',text:'No data loss.'}],
 cases:[],runs:[],evidence:[]})
const real=m=>view(m,{mode:'live',change:'change'})

test('D05-T01 distinct criteria and cases reconcile Product, Quality and the selected development',()=>{
 const m=developmentDemo(),workspace=workspaceData(m)
 const d=view(m,{workspace})
 assert.deepEqual(d.criteria.map(c=>[c.id,c.status,c.kind]),[
  ['AC-1','Passed','Functional'],['AC-2','Needs review','Integration'],
  ['AC-3','Passed','Access'],['AC-101','Test needed','Coverage']])
 assert.equal(d.coverage.passed,2)
 assert.equal(d.coverage.total,4)
 assert.equal(d.coverage.linkedCases,3)
 assert.equal(d.coverage.count,1)
 assert.deepEqual(d.coverage.unmappedIds,workspace.quality.coverage.unmappedCriteriaIds)
 assert.deepEqual(d.coverage.unmappedIds,workspace.product.unmappedCriteriaIds)
 assert.equal(d.requirements[0].featureName,'Lesson player')
 assert.equal(d.requirements[0].priority,null)
 assert.equal(d.roles[0].name,'Student')
 assert.equal(d.actions.discovery.params.change,'CHG-001')
 assert.equal(d.active.progress.done,6)
 assert.equal(d.active.progress.total,10)
 assert.equal(d.active.taskId,'T07')
})

test('D05 requirement priority survives serialization without inheriting the parent change priority',()=>{
 const m=example()
 m.content.changePages.items[0].priority='High'
 for(const [source,expected] of [[undefined,null],[null,null],[' ',null],['Low','Low'],[0,'0'],['token=private',null]]){
  if(source===undefined)delete m.requirements[0].priority
  else m.requirements[0].priority=source
  const row=JSON.parse(JSON.stringify(real(m).requirements[0]))
  assert.equal(row.priority,expected)
 }
 assert.equal(m.content.changePages.items[0].priority,'High')
})

test('D05-T02 Web proofs are case specific and a successful access check does not complete planned work',()=>{
 const d=demo()
 for(const [id,caseId,taskId,proof] of [['AC-1','TC-1','T05','WEB-PROOF'],['AC-3','TC-3','T10','ACCESS-PROOF']]){
  const c=row(d,id)
  assert.deepEqual(c.caseIds,[caseId])
  assert.deepEqual(c.taskIds,[taskId])
  assert.deepEqual(c.proofs.map(p=>p.ref.id),[proof])
  assert.equal(c.checks[0].target.platformId,'web')
  assert.equal(c.actions.quality.params.item,caseId)
  assert.equal(c.actions.task.params.task,taskId)
  assert.equal(c.checks[0].validation.params.criterion,id)
 }
 assert.equal(row(d,'AC-3').tasks[0].status,'Planned')
})

test('D05-T03 a prior Mobile run cannot be replaced by a current Web proof or a legacy verified flag',()=>{
 const m=developmentDemo()
 m.content.verifiedCriteria=['AC-2']
 m.cases[0].criterionIds.push('AC-2')
 const d=view(m,{criterion:'AC-2',target:'mobile'})
 const c=row(d,'AC-2')
 assert.equal(c.status,'Needs review')
 assert.equal(c.proofs.some(p=>p.target.platformId==='web'),false)
 assert.equal(c.checks.find(x=>x.caseId==='TC-2').proofs[0].validity,'stale')
 assert.deepEqual(d.actions.validation.params,{change:'CHG-001',criterion:'AC-2',target:'mobile'})
 assert.deepEqual(c.actions.task.params,{change:'CHG-001',task:'T07',attempt:'02'})
})

test('D05-T04 a known gap links to Coverage, while a deferred catalog cannot confirm gaps',()=>{
 const m=developmentDemo(),c=row(view(m),'AC-101')
 assert.equal(c.actions.quality.params.tab,'Coverage')
 assert.deepEqual(c.caseIds,[])
 assert.deepEqual(c.taskIds,['T08'])
 assert.deepEqual(c.actions.validation.params,{change:'CHG-001',criterion:'AC-101',target:'web'})
 delete m.cases
 m.studioDetails={cases:'later'}
 const pending=view(m)
 assert.equal(pending.state,'pending')
 assert.equal(pending.coverage.count,null)
 assert.equal(pending.coverage.linkedCases,null)
 assert.equal(pending.coverage.passed,null)
 assert.equal(row(pending,'AC-101').status,'Unknown')
})

test('D05-T05 a second required check or platform cannot inflate the number of criteria',()=>{
 const m=developmentDemo()
 m.cases.push({id:'additional',kind:'integration',criterionIds:['AC-1']})
 const d=view(m)
 assert.equal(d.coverage.total,4)
 assert.equal(d.coverage.passed,1)
 assert.equal(d.coverage.linkedCases,4)
 assert.equal(row(d,'AC-1').checks.length,2)
 assert.equal(row(d,'AC-1').status,'Not run')
 m.cases.pop()
 m.criteria[0].targetIds.push('mobile')
 const multi=view(m)
 assert.equal(row(multi,'AC-1').status,'Not run')
 assert.deepEqual(row(multi,'AC-1').checks.map(c=>c.status),['Passed','Not run'])
 assert.equal(row(multi,'AC-1').actions.validation.params.target,undefined)
 m.criteria.push({...m.criteria[0]})
 const conflict=view(m)
 assert.equal(row(conflict,'AC-1'),undefined)
 assert.equal(conflict.coverage.passed,null)
 assert.equal(conflict.coverage.total,null)
 assert.equal(conflict.coverage.count,null)
 assert.ok(conflict.coverage.unresolved.some(r=>r.id==='AC-1'))
})

test('D05-T06 previews are transient, scoped and disabled when stale, offline or read-only',()=>{
 const m=developmentDemo(),before=structuredClone(m),d=view(m)
 assert.deepEqual(d.rules.map(rule=>rule.category),['functional','quality','access','recovery','priority'])
 assert.equal(d.permissions[0].allowed,true)
 const p=selectRequirements(d,{action:'preview',baseRevision:d.revision})
 assert.deepEqual(p.preview.affected,[{kind:'criterion',id:'AC-2'}])
 assert.deepEqual(p.preview.unchanged.map(c=>c.id),['AC-1','AC-3','AC-101'])
 assert.ok(p.preview.recheck.some(r=>r.id==='TC-2'))
 assert.equal(p.preview.recheck.some(r=>r.id==='WEB-PROOF'),false)
 assert.deepEqual(selectRequirements(p,{action:'cancel'}),d)
 assert.equal(selectRequirements(p,{action:'preview',baseRevision:'stale'}).preview,null)
 for(const options of [{offline:true},{readOnly:true},{mode:'static'},{mode:'live'}]){
  const locked=view(m,options)
  assert.equal(locked.canPreview,false)
  assert.equal(selectRequirements(locked,{action:'preview'}).preview,null)
 }
 assert.deepEqual(m,before)
})

test('D05 preserves legacy document origins and orphan criteria without borrowing siblings or a feature',()=>{
 const m=example()
 m.criteria.push({id:'Y',text:'API response shape'},{id:'Z',requirementId:'unrelated'})
 m.content.changePages.items[0].criterionIds=['Y']
 const d=real(m)
 assert.equal(d.actions.feature,null)
 assert.deepEqual(d.requirements[0].origin,[{kind:'document',id:'proposal'}])
 assert.equal(d.coverage.count,2)
 assert.equal(row(d,'Y').linked,false)
 assert.ok(d.issues.some(i=>i.code==='orphan'))
 assert.equal(row(d,'Z'),undefined)
 delete m.content.changePages.items[0].requirementIds
 m.criteria.push({id:'sibling',requirementId:'R'})
 assert.equal(row(real(m),'sibling'),undefined)
})

test('D05 uses explicit subject IDs for decision trace and leaves deferred criteria open',()=>{
 const m=example()
 m.decisions=[{id:'decision',name:'Delay extra check',affectedIds:['R','X','T'],status:'Accepted',reason:'Waiting on the provider.'},
  {id:'other',name:'Same title',affectedIds:['elsewhere'],status:'Accepted'}]
 m.content.changePages.items[0].requirementScope={deferred:[{kind:'criterion',id:'X'}]}
 const d=real(m)
 assert.equal(d.trace.length,1)
 assert.deepEqual(d.trace[0].criteria,['X'])
 assert.deepEqual(d.trace[0].requirements,['R'])
 assert.deepEqual(d.trace[0].related,[{kind:'task',id:'T'}])
 assert.equal(d.scope.deferred[0].id,'X')
 assert.equal(d.coverage.passed,0)
 assert.equal(d.canPreview,false)
})

test('D05 reuses the selected request and never substitutes demo criteria into a different work item',()=>{
 for(const id of ['new','sample-09','sample-11']){
  const d=draft(id)
  assert.equal(d.work,null)
  assert.equal(d.request.id,id)
  assert.deepEqual(d.criteria,[])
  assert.equal(d.coverage.total,null)
  assert.equal(d.actions.validation,null)
 }
 assert.equal(draft('follow-up').work.id,'CHG-001')
 assert.deepEqual(demo({change:'CHG-002'}).criteria,[])
 assert.equal(demo({change:'CHG-002'}).coverage.total,null)
 assert.equal(demo({change:'missing'}).work,null)
})

test('D05 protects source scope when a focus or target is invalid and retains recorded failure',()=>{
 const m=developmentDemo()
 m.runs[0].result='failed'
 m.content.environmentResults.find(r=>r.runId==='WEB-RETEST').result='failed'
 const d=view(m,{criterion:'AC-1',target:'mobile'})
 assert.equal(row(d,'AC-1').status,'Failed')
 assert.equal(d.actions.validation.params.target,undefined)
 assert.ok(d.issues.some(i=>i.code==='selection'))
 assert.equal(view(m,{criterion:'unknown'}).actions.validation.params.criterion,undefined)
 assert.equal(row(view(m,{canReadEvidence:false}),'AC-1').proofs.length,0)
})

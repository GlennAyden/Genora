import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,operationDiscovery,selectDiscovery} from './development-data.mjs'
import {workspaceData} from './workspace-data.mjs'

const read=(model,options={})=>developmentData(model,{page:'discovery',...options}).discovery
const demo=options=>read(developmentDemo(),{mode:'demo',...options})
const modelFor=(group={})=>({id:'example',tasks:[],content:{revision:'r1',
 changePages:{items:[{id:'work',title:'Existing change',stage:'Discovery',status:'Planned',...group}]}}})
const originModel=()=>({id:'project',targets:[{id:'desktop',name:'Desktop'}],tasks:[],
 controls:[{id:'PR',name:'Masked export',area:'privacy'},{id:'ACL',name:'Roles',area:'access'}],
 incidents:[{id:'incident',name:'Playback',state:'Open',platformId:'desktop',build:'42'}],
 content:{revision:'local',development:{requests:[]}}})

test('D04-T01 reading Discovery retains the active stage, task, current attempt and scoped progress',()=>{
 const input=developmentDemo(),before=structuredClone(input)
 const data=developmentData(input,{page:'discovery',change:'CHG-001',mode:'demo'})
 const d=data.discovery
 assert.strictEqual(d.work,data.developmentPath.work)
 assert.equal(d.request.original,'Resume on my phone at the exact second I left my laptop.')
 assert.equal(d.contextLabel,'Learner request / Web + Mobile')
 assert.match(d.interpretation.summary,/signed-in learner/)
 assert.equal(d.active.stage,'Implementation')
 assert.equal(d.active.taskId,'T07')
 assert.equal(d.active.attemptId,'02')
 assert.equal(d.active.progress.done,6)
 assert.equal(d.active.progress.total,10)
 assert.equal(d.actions.task.page,'implementation')
 assert.equal(data.developmentPath.review.task.page,'task-detail')
 assert.deepEqual(d.actions.task.params,{change:'CHG-001',task:'T07',attempt:'02'})
 assert.deepEqual(d.next.params,{change:'CHG-001'})
 assert.equal(d.next.page,'requirements')
 assert.equal(d.evidence.title,'AC-2 · Mobile proof pending')
 assert.equal(d.evidence.proofs.length,0)
 assert.equal(d.canExecute,false)
 assert.deepEqual(input,before)
})

test('D04-T02 defer, revisit, preview and discard are reversible and never change the original decision',()=>{
 const page=demo({change:'CHG-001'}),before=structuredClone(page)
 const questionId=page.questions[0].id
 assert.equal(questionId,'build')
 const later=selectDiscovery(page,{questionId,action:'defer'})
 assert.equal(later.preview.state,'deferred')
 const revisited=selectDiscovery(later,{action:'revisit'})
 assert.equal(revisited.preview.state,'open')
 const answer=page.questions[0].options[0]
 const proposed=selectDiscovery(revisited,{action:'preview',answer,baseRevision:page.revision})
 assert.equal(proposed.preview.answer,answer)
 assert.equal(proposed.questions[0].state,'open')
 assert.deepEqual(proposed.decisions,page.decisions)
 assert.deepEqual(proposed.evidence,page.evidence)
 assert.deepEqual(selectDiscovery(proposed,{action:'discard'}),page)
 assert.equal(selectDiscovery(proposed,{questionId,action:'preview',answer,baseRevision:'old'}).preview,null)
 assert.equal(selectDiscovery(page,{questionId,action:'preview',answer:'token=secret-value'}).preview,null)
 assert.equal(demo({change:'CHG-001',offline:true}).canPreview,false)
 assert.deepEqual(page,before)
})

test('D04-T03 an older proposal is a summary, with traceable decisions, constraints and source conflicts',()=>{
 const model=modelFor({summary:'Review a request.',docs:['proposal'],parts:[{docId:'proposal',section:'proposal',anchor:'scope'}],
  events:['earlier'],discovery:{decisionIds:['d1'],questions:[{id:'q',text:'Select a region.',decisionId:'d1'},
   {text:'Color?',material:false}],scope:{included:['Report'],excluded:['Publication'],deferred:['Export']}}})
 model.docs=[{id:'proposal',title:'Proposal'}]
 model.events=[{id:'earlier',name:'Review',changeId:'work'}]
 model.decisions=[{id:'d1',key:'region',value:'east',status:'Accepted'},
  {id:'d2',key:'region',value:'west',status:'Accepted',affectedIds:['work']},
  {id:'unrelated',key:'region',value:'north',status:'Accepted'}]
 model.constraints=[{id:'limit',name:'Local only',affectedIds:['work']}]
 const page=read(model,{change:'work'})
 assert.equal(page.request.original,null)
 assert.equal(page.request.summary,'Review a request.')
 assert.equal(page.interpretation.goal,null)
 assert.deepEqual(page.sources.map(s=>s.id),['proposal','earlier'])
 assert.equal(page.sources[0].destination.params.section,'scope')
 assert.deepEqual(page.decisions.map(d=>d.id),['d1','d2'])
 assert.equal(page.scope.limits[0].id,'limit')
 assert.equal(page.questions.length,1)
 assert.equal(page.questions[0].state,'conflict')
 assert.ok(page.issues.some(i=>i.code==='decision-conflict'))
 assert.equal(page.canPreview,false)
 model.decisions[1].supersedes='d1'
 assert.ok(!read(model,{change:'work'}).issues.some(i=>i.code==='decision-conflict'))
})

test('D04-T04 missing Mobile capture retains the exact investigation without automatically declaring a bug',()=>{
 const page=demo({requestId:'mobile'})
 assert.equal(page.request.origin.id,'REV-02')
 assert.equal(page.request.returnTo.params.item,'REV-02')
 assert.equal(page.request.target.platformId,'mobile')
 assert.equal(page.request.target.build,null)
 assert.deepEqual(page.request.related,[{kind:'case',id:'TC-2'}])
 assert.match(page.interpretation.summary,/does not establish a playback bug/)
 assert.match(page.questions[0].text,/device and build/)
 assert.equal(page.reproduction,null)
 assert.equal(page.work,null)
 assert.equal(page.actions.history,null)
 assert.equal(page.next.page,'Operations')
})

test('D04-T05 Operations drafts are isolated and propose no execution, ownership or invented change',()=>{
 for(const [requestId,item,section] of [['mobile','REV-02','Investigation'],['privacy','Privacy','Privacy'],['access','Access','Access control']]){
  const d=demo({requestId})
  assert.equal(d.request.area,'Operations')
  assert.deepEqual(d.request.returnTo,d.actions.back)
  assert.deepEqual([d.actions.back.params.item,d.actions.back.params.section],[item,section])
  assert.equal(d.active,null)
  assert.equal(d.canExecute,false)
  assert.equal(d.actions.handoff,null)
  assert.equal(d.actions.requirements,null)
  assert.doesNotMatch(JSON.stringify(d),/CHG-001|WEB-PROOF/)
  assert.equal(demo({requestId,change:'CHG-001'}).work,null)
 }
})

test('D04-T06 reports without actual observations retain their uncertainty; reproduction stays local offline',()=>{
 const simulated=demo({change:'CHG-004'})
 assert.equal(simulated.request.origin.id,'INC-01')
 assert.equal(simulated.reproduction.target.platformId,'web')
 assert.ok(simulated.reproduction.steps.length)
 const model=modelFor({type:'Bug fix',discovery:{reproduction:{expected:'Resume once.',steps:['Open the player','token=private-value']}}})
 const d=read(model,{change:'work',offline:true})
 assert.deepEqual(d.reproduction.steps,['Open the player'])
 assert.equal(d.reproduction.observed,null)
 assert.equal(d.canPreview,false)
 assert.equal(d.canExecute,false)
 assert.equal(read(modelFor({type:'Documentation'}),{change:'work'}).reproduction,null)
})

test('D04 uses verified local Operations identifiers, accepts only a single matching request and retains missing context',()=>{
 const m=originModel(),workspace=workspaceData(m)
 for(const [kind,id,section] of [['incident','incident','Investigation'],['control','PR','Privacy'],['control','ACL','Access control']]){
  const options=operationDiscovery(m,{kind,id,workspace})
  assert.deepEqual(options,{originKind:kind,originId:id})
  const d=read(m,options)
  assert.equal(d.request.area,'Operations')
  assert.equal(d.request.original,null)
  assert.equal(d.request.summary,null)
  assert.equal(d.work,null)
  assert.equal(d.badge,'Source only')
  assert.equal(d.actions.back.params.section,section)
  assert.equal(d.actions.back.params.item,id)
 }
 const options={originKind:'incident',originId:'incident'}
 const input={id:'capture',intent:'investigation',summary:'Review playback.',origin:{area:'Operations',
  ref:{kind:'incident',id:'incident'},target:{platformId:'desktop',build:'42'}}}
 m.content.development.requests.push(input)
 assert.equal(read(m,options).request.id,'capture')
 m.content.development.requests.push({...input,id:'another'})
 const ambiguous=read(m,options)
 assert.equal(ambiguous.request.id,null)
 assert.equal(ambiguous.request.summary,null)
 assert.equal(ambiguous.issues[0].code,'source-ambiguity')
 assert.equal(read(m,{...options,change:'work'}).request,null)
})

test('D04 rejects missing, private, mixed, duplicated and cross-project Operations sources',()=>{
 const m=originModel(),options={kind:'control',id:'PR'}
 assert.equal(operationDiscovery(m,{...options,kind:'incident'}),null)
 assert.equal(operationDiscovery(m,{...options,id:'unknown'}),null)
 assert.equal(operationDiscovery(m,{...options,workspace:workspaceData({...m,id:'another'})}),null)
 m.controls[0].private=true
 assert.equal(operationDiscovery(m,options),null)
 delete m.controls[0].private
 m.incidents.push({id:'PR'})
 assert.equal(operationDiscovery(m,options),null)
 assert.equal(read(m,{originKind:'control',originId:'PR'}).request,null)
})

test('D04 no default request, cross-scope fallbacks, or silent work creation from a candidate',()=>{
 assert.equal(demo({}).request,null)
 assert.equal(demo({requestId:'missing'}).request,null)
 assert.equal(demo({requestId:'new',withdrawn:true}).request,null)
 assert.equal(demo({requestId:'new',baseRevision:'outdated'}).request,null)
 assert.equal(demo({requestId:'new',change:'CHG-001'}).work,null)
 const revised=demo({requestId:'new',corrected:true})
 assert.deepEqual(revised.scope.included,['Lesson player','Online sessions only'])
 assert.equal(revised.next.params.change,undefined)
 const follow=demo({requestId:'follow-up',change:'CHG-001'})
 assert.equal(follow.active.taskId,'T07')
 assert.equal(follow.next.params.change,'CHG-001')
 const candidate=demo({requestId:'ambiguous'})
 assert.equal(candidate.matches.length,2)
 assert.equal(candidate.work,null)
 assert.equal(candidate.next,null)
 assert.equal(demo({requestId:'discussion'}).next,null)
})

test('D04 evidence follows the explicit reproduction case and target, not another platform or request',()=>{
 const m=developmentDemo()
 const g=m.content.changePages.items[0]
 g.discovery={reproduction:{caseId:'TC-1',platformId:'web',observed:'Resumed on Web.'},
  evidence:{title:'Related test',caseId:'TC-1',evidenceIds:['WEB-PROOF']}}
 const page=read(m,{change:'CHG-001',offline:true})
 assert.equal(page.reproduction.proofs[0].ref.id,'WEB-PROOF')
 assert.equal(page.evidence.proofs[0].target.platformId,'web')
 g.discovery.reproduction.platformId='mobile'
 assert.deepEqual(read(m,{change:'CHG-001'}).reproduction.proofs,[])
 g.discovery.canReadEvidence=false
 const denied=read(m,{change:'CHG-001'})
 assert.equal(denied.evidence,null)
 assert.equal(denied.actions.evidence,null)
})

test('D04 protects quotes, shareable fields and case-specific previews',()=>{
 const model=modelFor({summary:'Request summary',discovery:{original:'Only quote this by permission.',
  questions:[{id:'question',text:'What is the target?'}]}})
 const record=model.content.changePages.items[0].discovery
 assert.equal(read(model,{change:'work'}).request.original,null)
 record.quoteAllowed=true
 const page=read(model,{change:'work'})
 assert.equal(page.request.original,record.original)
 assert.equal(selectDiscovery(page,{questionId:'question',action:'preview',answer:'Mobile'}).preview,null)
 record.original='Contact person@example.org'
 record.interpretation={problem:'token=private-value',goal:'Do not share /home/user/private.txt'}
 assert.doesNotMatch(JSON.stringify(read(model,{change:'work'})),/person@example.org|private-value|private.txt/)
 record.revision='old'
 assert.equal(read(model,{change:'work'}).request,null)
})

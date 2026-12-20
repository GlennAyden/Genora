import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'

function model(){
 const match={platformId:'portal',environment:'pilot',revision:'code-r2'}
 return {
  id:'project',title:'Record viewer',projectVersion:'1.0.2',capabilities:['web','api'],
  targets:[{id:'portal',platform:'web',name:'Portal'},{id:'phone',platform:'ios',name:'Phone'}],
  environments:[{id:'test',name:'pilot',platformId:'portal',keys:['REGION']}],
  features:[{id:'browse',name:'Browse'}],
  requirements:[{id:'r',featureId:'browse',text:'Open record'}],
  criteria:[{id:'a',requirementId:'r',text:'Body is displayed'}],
  screens:[{id:'detail',featureIds:['browse'],platformId:'portal',name:'Record'}],
  services:[{id:'svc',name:'Query'}],
  cases:[{id:'open',kind:'e2e',targetId:'detail',criterionIds:['a']}],
  runs:[{...match,id:'run',caseId:'open',at:'2025-03-18',runtime:'browser',
   runtimeName:'Local',result:'passed',evidenceIds:['run-proof']}],
  releases:[{...match,id:'deploy',name:'Viewer',build:'b8',status:'Deployed',at:'2025-03-18',
   distribution:'Preview',artifact:'viewer.zip',evidenceIds:['ship-proof']}],
  incidents:[{id:'outage',serviceId:'svc',environmentId:'test',state:'Investigating',
   name:'Connection delayed',at:'2025-03-19',relatedIds:['deploy','open']}],
  evidence:[{...match,id:'run-proof',kind:'e2e',targetId:'detail',ref:'assets/evidence/run.txt',url:'assets/run.txt'},
   {...match,id:'ship-proof',kind:'deployment',targetId:'deploy',ref:'assets/evidence/ship.txt',url:'assets/ship.txt'}],
  content:{revision:'doc-r2',testing:{caseInfo:{open:{featureIds:['browse'],status:'Lulus'}}},
   technical:[{point:32,items:[{id:'run',level:'verified'}]}],
   environmentResults:[{...match,caseId:'open',runId:'run',result:'passed',required:true},
    {platformId:'phone',caseId:'open',environment:'pilot',result:'failed',required:true}],
   evidenceState:{'run-proof':'Valid','ship-proof':'Valid'}}
 }
}

test('Workspace connects all ten projections using the same assessed targets and evidence',()=>{
 const input=model(),before=structuredClone(input)
 const data=workspaceData(input)
 const {project,overview,product,features,design,architecture,quality,releases,operations,knowledge,settings}=data
 assert.equal(project.revision,'doc-r2')
 assert.equal(settings.general.revision,project.revision)
 assert.equal(settings.general.projectId,project.id)
 assert.equal(knowledge.availability.registry,'unavailable')
 assert.equal(overview.snapshot.tests,quality.summary.total)
 assert.equal(features.items[0].id,product.requirements[0].featureId)
 assert.equal(features.items[0].screenIds[0],design.screens[0].id)
 assert.equal(quality.cases[0].targetId,design.screens[0].id)
 assert.equal(quality.cases[0].criterionIds[0],product.criteria[0].id)
 assert.equal(architecture.services[0].id,operations.incidents[0].serviceId)
 assert.strictEqual(overview.release,releases.readiness)
 assert.strictEqual(quality.platforms,releases.readiness.platforms)
 assert.deepEqual(quality.platforms.map(t=>t.state),['Evidence verified','Blocked'])
 assert.equal(releases.readiness.state,'Blocked')
 assert.equal(releases.distribution[0].verified,true)
 assert.equal(releases.items[0].environmentId,operations.environments[0].id)
 assert.strictEqual(operations.latestVerified,releases.latestVerified)
 assert.equal(operations.latestVerified[0].id,'deploy')
 assert.deepEqual(operations.incidents[0].releaseIds,['deploy'])
 assert.deepEqual(operations.incidents[0].caseIds,['open'])
 assert.equal(quality.evidence.find(row=>row.id==='ship-proof').url,'assets/ship.txt')
 assert.deepEqual(input,before)
})

test('Product and Quality count the same unique criteria, independently of feature and test-type gaps',()=>{
 const input=model()
 input.criteria.push(...['b','c','d'].map(id=>({id,requirementId:'r'})))
 input.cases.push({id:'second',kind:'unit',criterionIds:['a']})
 input.content.testing.matrix=[
  {featureId:'browse',kind:'criteria',required:true,status:'Pemetaan belum lengkap',gaps:['Grouped criteria']},
  {featureId:'browse',kind:'api',required:true,status:'Belum dibuat'}]
 const before=structuredClone(input)
 const {product,quality}=workspaceData(input)
 assert.equal(quality.summary.gaps,2)
 assert.equal(quality.summary.unmappedCriteria,3)
 assert.equal(product.unmappedCriteria,3)
 assert.deepEqual(product.unmappedCriteriaIds,['b','c','d'])
 assert.strictEqual(quality.coverage.unmappedCriteriaIds,product.unmappedCriteriaIds)
 assert.equal(quality.availability.acceptance,'ready')
 assert.deepEqual(input,before)
 input.cases[1].criterionIds=['a','b','c','d']
 const complete=workspaceData(input)
 assert.equal(complete.quality.summary.unmappedCriteria,0)
 assert.deepEqual(complete.product.unmappedCriteriaIds,[])
 assert.deepEqual(product.unmappedCriteriaIds,['b','c','d'])
})

test('Acceptance distinguishes missing, deferred, ambiguous and explicitly empty inventories',()=>{
 const criteria=[{id:'a'}]
 for(const [source,status,count] of [
  [{},'unavailable',null],
  [{criteria},'unavailable',null],
  [{criteria,studioDetails:{testing:'later'}},'pending',null],
  [{criteria:[],cases:[]},'empty',0],
  [{criteria,cases:[]},'ready',1],
  [{criteria:[...criteria,...criteria],cases:[]},'partial',null],
  [{criteria,cases:[{id:'t'},{id:'t'}]},'partial',null],
  [{criteria,cases:[{id:'t',criterionIds:'a'}]},'partial',null]
 ]){
  const {product,quality}=workspaceData(source)
  assert.equal(product.availability.acceptance,status)
  assert.equal(quality.availability.acceptance,status)
  assert.equal(product.unmappedCriteria,count)
  assert.equal(quality.summary.unmappedCriteria,count)
  assert.deepEqual(quality.coverage.unmappedCriteriaIds,count===1?['a']:[])
 }
})

test('Refreshing the same model does not carry runtime or distribution proof across scopes',()=>{
 const m=model()
 for(const patch of [
  x=>{x.runs[0].runtime='contract'},
  x=>{x.runs[0].revision='old'},
  x=>{x.runs[0].caseId='other'},
  x=>{x.evidence[0].targetId='different-screen'},
  x=>{x.cases.push({...x.cases[0]})},
  x=>{x.cases=[];x.content.testing.caseInfo={};x.evidence[0].targetId='open'},
  x=>{x.content.testing.runIssues={run:['Evidence is not current']}},
  x=>{x.content.environmentResults[0].conflictIds=['previous-run']},
  x=>{x.content.environmentResults[0].ambiguousRevisionIds=['other-revision']},
  x=>{x.content.staleEvidence=['run-proof']},
  x=>{x.evidence.push({...x.evidence[0]})},
  x=>{x.runs=[]}
 ]){
  const input=structuredClone(m)
  const first=workspaceData(input)
  patch(input)
  const second=workspaceData(input)
  assert.equal(first.quality.platforms[0].state,'Evidence verified')
  assert.notEqual(second.quality.platforms[0].state,'Evidence verified')
  assert.notEqual(second.quality.runtimes[0].level,'verified')
  assert.equal(second.releases.distribution[0].verified,true)
  assert.equal(second.quality.platforms[1].state,'Blocked')
 }
 m.content.staleEvidence=['ship-proof']
 const data=workspaceData(m)
 assert.equal(data.quality.evidence[1].url,null)
 assert.equal(data.operations.latestVerified.length,0)
 assert.equal(data.releases.distribution[0].verified,false)
 assert.equal(data.quality.platforms[0].state,'Evidence verified')
})

test('Only explicit environment identities join records across Releases and Operations',()=>{
 const m=model()
 m.environments.push({...m.environments[0],id:'other'})
 delete m.incidents[0].relatedIds
 const {releases,operations}=workspaceData(m)
 assert.equal(releases.items[0].environmentId,null)
 assert.deepEqual(operations.incidents[0].releaseIds,[])
 assert.deepEqual(operations.incidents[0].caseIds,[])
})

test('Stale registry links cannot override the current incident, release or integrity record',()=>{
 const m=model()
 m.incidents[0].relatedIds=['open']
 const index=m.content.registry={revision:'doc-r1',previous:'doc-r0',integrity:{state:'Valid'},
  entries:[{id:'outage',type:'incidents'},{id:'deploy',type:'releases'}],
  links:[{from:'deploy',to:'outage',field:'relatedIds'}]}
 const before=structuredClone(m)
 const stale=workspaceData(m)
 assert.equal(stale.architecture.availability.registry,'partial')
 assert.equal(stale.knowledge.registry.stale,true)
 assert.deepEqual(stale.knowledge.registry.links,[])
 assert.deepEqual(stale.operations.incidents[0].releaseIds,[])
 assert.deepEqual(stale.operations.incidents[0].caseIds,['open'])
 assert.equal(stale.quality.integrity.revision,'doc-r1')
 assert.equal(stale.quality.integrity.state,'Stale')
 assert.equal(stale.quality.integrity.links,null)
 assert.equal(stale.quality.availability.integrity,'partial')
 assert.deepEqual(m,before)
 index.revision=m.content.revision
 const current=workspaceData(m)
 assert.deepEqual(current.operations.incidents[0].releaseIds,['deploy'])
 assert.equal(current.knowledge.registry.stale,false)
 assert.equal(current.quality.integrity.state,'Valid')
 assert.deepEqual(stale.operations.incidents[0].releaseIds,[])
 delete index.revision
 assert.deepEqual(workspaceData(m).operations.incidents[0].releaseIds,['deploy'])
})

test('Workspace exposes only safe evidence metadata and does not load external details',()=>{
 const m=model()
 m.evidence[0].name='local token=confidential-value'
 m.evidence[0].url='https://outside.invalid/file.txt'
 m.evidence[0].ref='C:/Users/local/private.txt'
 m.evidence[1].url='assets/../internal.txt'
 m.evidence[1].body='hidden payload'
 const {quality}=workspaceData(m)
 assert.ok(quality.evidence.every(x=>x.url==null))
 assert.doesNotMatch(JSON.stringify(quality.evidence),/confidential-value|outside\.invalid|private\.txt|hidden payload/)
 const shared=model()
 shared.sharing={mode:'public'}
 assert.ok(workspaceData(shared).quality.evidence.every(row=>row.url==null))
})

test('A computed distribution gate cannot silently satisfy pending technical detail',()=>{
 const input=model()
 const technical=input.content.technical
 delete input.content.technical
 input.studioDetails={technical:'deferred'}
 const waiting=workspaceData(input)
 assert.equal(waiting.quality.availability.runtimes,'pending')
 assert.equal(waiting.releases.availability.readiness,'pending')
 assert.equal(waiting.operations.availability.technical,'pending')
 assert.deepEqual(waiting.operations.latestVerified,[])
 assert.equal(waiting.overview.release.platforms[0].evidence[0].level,'review')
 input.content.technical=technical
 const ready=workspaceData(input)
 assert.equal(ready.operations.latestVerified[0].id,'deploy')
 assert.equal(ready.overview.release.platforms[0].evidence[0].level,'verified')
 assert.deepEqual(waiting.operations.latestVerified,[])
})

test('Knowledge and Settings share document identity without copying the search corpus',()=>{
 const doc=Object.freeze({id:'guide',title:'Panduan',url:'guide.html',path:'product.md',lang:'id',hash:'c'.repeat(64)})
 const source=Object.freeze({name:doc.path,docId:doc.id,domain:'Product',tokens:0})
 const input=Object.freeze({id:'reader',content:Object.freeze({revision:'current'}),docs:Object.freeze([doc]),
  usage:Object.freeze({mode:'local',sources:Object.freeze([source]),tasks:[]})})
 const section=Object.freeze({anchor:'goals',heading:'Tujuan',text:'private full text for search only'})
 const item=Object.freeze({id:doc.id,url:doc.url,path:doc.path,revision:doc.hash.slice(0,12),domain:source.domain,
  sections:Object.freeze([section])})
 const catalog=Object.freeze({projectId:input.id,revision:input.content.revision,items:Object.freeze([item])})
 const before=workspaceData(input)
 const {knowledge,settings}=workspaceData(input,{documentIndex:catalog})
 assert.equal(knowledge.availability.index,'ready')
 const [record]=knowledge.documents
 assert.equal(record.url,doc.url)
 assert.deepEqual(record.sections,[{anchor:'goals',heading:'Tujuan'}])
 assert.equal(settings.usage.sources[0].docId,record.id)
 assert.equal(settings.usage.sources[0].url,record.url)
 assert.equal(settings.usage.total,0)
 assert.equal(JSON.stringify({knowledge,settings}).includes(section.text),false)
 assert.deepEqual(before.knowledge.documents[0].sections,[])
 assert.deepEqual(workspaceData(input),before)
})

test('Catalog scope is checked before resolving otherwise matching document hashes',()=>{
 const input={id:'main',content:{revision:'current'},docs:[{id:'doc',url:'notes.html',hash:'f'.repeat(64)}]}
 const items=[{id:'doc',revision:'f'.repeat(12),sections:[{heading:'Other snapshot',anchor:'section'}]}]
 for(const scope of [{projectId:'other'},{revision:'previous'}]){
  const foreign={...scope,items}
  for(const {knowledge} of [workspaceData(input,{documentIndex:foreign}),workspaceData({...input,documentIndex:foreign}),
    workspaceData({...input,content:{...input.content,documentIndex:foreign}})]){
   assert.equal(knowledge.availability.index,'partial')
   assert.equal(knowledge.documents[0].url,'notes.html')
   assert.deepEqual(knowledge.documents[0].sections,[])
  }
 }
})

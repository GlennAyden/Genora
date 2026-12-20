import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'

function project(){
 const scope={platformId:'desk',environment:'pilot',revision:'rev-8'}
 return {targets:[{id:'desk',platform:'linux'},{id:'app',platform:'android'}],
  environments:[{id:'env',name:'pilot',platformId:'desk'}],
  releases:[{...scope,id:'first',name:'Bundle',version:'8',status:'Deployed',at:'2025-02-12',
   artifact:'result.zip',build:'job-1',distribution:'Offline',evidenceIds:['proof']}],
  evidence:[{...scope,id:'proof',kind:'deployment',targetId:'first',ref:'assets/evidence/desk/output.txt',
   at:'2025-02-12T11:30:00Z'}],content:{evidenceState:{proof:'Valid'}}}
}

test('Releases distinguishes absent, deferred, empty and legacy delivery records',()=>{
 assert.equal(workspaceData(null).releases.state,'unavailable')
 assert.equal(workspaceData({studioDetails:{releases:'later'}}).releases.availability.items,'pending')
 assert.equal(workspaceData({capabilities:['docs'],releases:[]}).releases.state,'empty')
 const {releases}=workspaceData({history:['Legacy note'],release:{distribution:'Manual'},
  releases:[{id:'archive',name:'Package 1.2.3',status:'Deployed'}]})
 assert.equal(releases.items[0].version,null)
 assert.equal(releases.items[0].distribution,null)
 assert.deepEqual(releases.notes,['Legacy note'])
 assert.equal(releases.distribution[0].verified,false)
 assert.equal(releases.state,'partial')
 assert.deepEqual(releases.latestVerified,[])
})

test('one version retains two targets, blocked quality results and independently verified distribution',()=>{
 const m=project()
 m.releases.push({...m.releases[0],id:'second',build:'job-2',platformId:'app',status:'Failed',rollback:'Restore backup'})
 m.content.environmentResults=[{platformId:'app',caseId:'C',required:true,result:'failed'}]
 const original=JSON.stringify(m)
 const data=workspaceData(Object.freeze(m))
 const {releases:r}=data
 assert.equal(JSON.stringify(m),original)
 assert.strictEqual(r.targets,data.project.targets)
 assert.strictEqual(r.readiness,data.overview.release)
 assert.equal(r.readiness.state,'Blocked')
 assert.deepEqual(r.items.map(x=>x.level),['verified','issue'])
 assert.deepEqual(r.distribution[0].matchingEvidence,['proof'])
 assert.deepEqual(r.distribution[1].rejected[0].reasons,['release ID','platform'])
 assert.equal(r.items[0].environmentId,'env')
 assert.equal(r.items[1].environmentId,null)
 assert.deepEqual(r.latestVerified.map(x=>x.id),['first'])
 assert.ok(r.attention.some(x=>x.id==='second'))
 assert.deepEqual(r.decisions,[])
})

test('point 33 cannot bypass mismatched, stale, absent or nonlocal delivery proof',()=>{
 for(const [patch,reason] of [
  [{targetId:'other'},'release ID'],[{kind:'manual'},'evidence type'],[{platformId:'app'},'platform'],
  [{revision:'old'},'revision'],[{environment:'prod'},'environment'],[{build:'job-2'},'build'],
  [{artifact:'other.zip'},'artifact'],[{ref:'https://example.invalid/run'},'local file'],
  [{ref:'../archive.log'},'local file'],[{ref:'/home/private.txt'},'local file'],[{ref:'C:/temp/log.txt'},'local file']
 ]){
  const m=project()
  m.content.technical=[{point:33,items:[{id:'first',level:'verified'}]}]
  Object.assign(m.evidence[0],patch)
  const {releases:r}=workspaceData(m)
  assert.equal(r.distribution[0].verified,false)
  assert.ok(r.distribution[0].rejected[0].reasons.includes(reason))
  assert.notEqual(r.readiness.platforms[0].evidence[0].level,'verified')
  assert.deepEqual(r.latestVerified,[])
 }
 for(const mutate of [
  m=>{m.content.staleEvidence=['proof']},m=>{m.content.evidenceState.proof='Missing'},
  m=>{m.evidence=[]},m=>m.evidence.push({...m.evidence[0]}),m=>m.targets.push({...m.targets[0]}),
  m=>m.releases.push({...m.releases[0]}),m=>{m.releases[0].status='Planned'},
  m=>{m.releases[0].artifact=''},m=>{m.releases[0].build=null},m=>{m.releases[0].distribution=null},
  m=>{m.content.technical=[{point:33,items:[{id:'first',level:'issue'}]}]}
 ]){
  const m=project()
  mutate(m)
  const {releases:r}=workspaceData(m)
  assert.ok(r.distribution.every(row=>!row.verified))
  assert.deepEqual(r.latestVerified,[])
 }
})

test('release scope retains mapped tasks, decisions, events and changes without inferring approval',()=>{
 const m=project()
 m.releases[0].taskIds=['known','unknown','known']
 m.tasks=[{id:'known',status:'Done'}]
 m.events=[{id:'event',affectedIds:['first']}]
 m.content.changePages={items:[{id:'change',scope:{releases:['first']}}]}
 m.decisions=[{id:'D',affectedIds:['first'],status:'Proposed',rationale:'Wait for feedback'},
  {id:'other',affectedIds:['known'],status:'Accepted'}]
 const {releases:r}=workspaceData(m)
 assert.deepEqual(r.items[0].changeIds,['change'])
 assert.deepEqual(r.items[0].eventIds,['event'])
 assert.deepEqual(r.items[0].taskIds,['known','unknown'])
 assert.equal(r.items[0].progress.done,1)
 assert.equal(r.items[0].progress.unmapped,1)
 assert.equal(r.items[0].progress.percent,null)
 assert.deepEqual(r.decisions.map(d=>d.status),['Proposed'])
 assert.deepEqual(r.decisions[0].releaseIds,['first'])
})

test('the latest verified delivery requires a unique valid date in its own environment',()=>{
 const m=project()
 for(const [id,environment,at] of [
  ['earlier','pilot','2025-01-01'],['tied','pilot','2025-02-12'],['bad','pilot','2025-02-30'],
  ['live','production','2025-02-13'],['missing','production',null]
 ]){
  const key='proof-'+id
  m.releases.push({...m.releases[0],id,at,environment,evidenceIds:[key]})
  m.evidence.push({...m.evidence[0],id:key,targetId:id,environment,kind:'production'})
  m.content.evidenceState[key]='Valid'
 }
 const {releases:r}=workspaceData(m)
 assert.deepEqual(r.history.map(x=>x.id),['live','first','tied','earlier','bad','missing'])
 assert.deepEqual(r.latestVerified.map(x=>x.id),['live'])
 assert.equal(r.availability.latestVerified,'partial')
})

test('version comparison can exclude ambiguous IDs while history keeps each original record',()=>{
 const m=project()
 m.releases.push({...m.releases[0],version:'9',build:'job-2',status:'Rolled Back',at:'2025-02-14'})
 const {releases:r}=workspaceData(m)
 assert.ok(r.items.every(x=>x.identityIssue))
 assert.deepEqual(r.history.map(x=>x.status),['Rolled Back','Deployed'])
 assert.equal(r.history[0].level,'issue')
 assert.deepEqual(r.latestVerified,[])
 const duplicateTarget=project()
 duplicateTarget.targets.push({...duplicateTarget.targets[0]})
 const projected=workspaceData(duplicateTarget).releases
 assert.ok(projected.items[0].identityIssue)
 assert.equal(projected.availability.targets,'partial')
})

test('current required failures remain actionable when the only release was already verified',()=>{
 const m=project()
 m.content.environmentResults=[{platformId:'desk',caseId:'export',required:true,result:'failed'}]
 const r=workspaceData(m).releases
 const validation=r.readiness.gates.find(g=>g.label==='Validation')
 assert.equal(r.latestVerified[0].id,'first')
 assert.equal(validation.status,'Blocked')
 assert.ok(r.attention.some(x=>x.href===validation.href&&x.detail===validation.reason))
 m.content.environmentResults[0].result='passed'
 m.content.environmentResults[0].runId='device-run'
 m.content.technical=[{point:32,items:[{id:'device-run',level:'issue'}]}]
 const runtime=workspaceData(m).releases
 assert.equal(runtime.readiness.state,'Blocked')
 assert.ok(runtime.attention.some(x=>x.id==='desk'&&x.href.includes('target=desk')))
 assert.equal(runtime.items[0].verified,true)
})

test('deferred technical checks leave a recorded delivery visible without claiming an empty verified history',()=>{
 const m=project()
 m.studioDetails={technical:'later',decisions:'later'}
 const r=workspaceData(m).releases
 assert.equal(r.history[0].status,'Deployed')
 assert.equal(r.history[0].verified,false)
 assert.equal(r.availability.history,'ready')
 for(const key of ['readiness','distribution','latestVerified','decisions'])assert.equal(r.availability[key],'pending')
 m.content.technical=[{point:33,items:[{id:'first',level:'verified'}]}]
 assert.equal(workspaceData(m).releases.availability.latestVerified,'ready')
})

test('a project blocker and another platform runtime issue both survive a verified delivery',()=>{
 const m=project()
 m.tasks=[{id:'prepare',status:'Blocked'}]
 m.content.environmentResults=[{platformId:'app',caseId:'C',required:true,result:'passed',runId:'mobile-run'}]
 m.content.technical=[{point:32,items:[{id:'mobile-run',level:'issue'}]}]
 const r=workspaceData(m).releases
 assert.equal(r.readiness.state,'Blocked')
 assert.ok(r.attention.some(x=>x.id==='prepare'))
 assert.ok(r.attention.some(x=>x.id==='app'&&x.href.includes('target=app')))
 assert.deepEqual(r.latestVerified.map(x=>x.platformId),['desk'])
})

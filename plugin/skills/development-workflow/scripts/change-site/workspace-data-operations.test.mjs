import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'
import {technical} from './technical.mjs'

const at='2024-02-02T12:00:00Z'
const service={id:'queue',name:'Queue'}
const environment={id:'lab',name:'Lab',platformId:'desktop',keys:['REGION','LIMIT']}
const incident={id:'delay',name:'Delayed job',serviceId:service.id,environmentId:'lab',at,state:'Open'}
const monitor={id:'lag',name:'Job delay',serviceId:service.id,environmentId:'lab',at,health:'Degraded',runbook:'Inspect queue'}
const proof={id:'report',at,kind:'manual',targetId:incident.id,ref:'proof.txt',environment:'Lab',platformId:'desktop',revision:'r3'}
function evaluated(data){
 const m={...data,content:{...data.content}}
 m.content.technical=technical(m)
 return m
}

test('Operations distinguishes absent, deferred, empty and incomplete records without inventing live data',()=>{
 const absent=workspaceData(null).operations
 assert.equal(absent.state,'unavailable')
 assert.equal(absent.metrics.openIncidents,null)
 assert.equal(absent.telemetry,null)
 assert.equal(absent.polling,false)
 assert.equal(workspaceData({studioDetails:{technical:true}}).operations.state,'pending')
 const empty=workspaceData({capabilities:['cli'],services:[],monitors:[],incidents:[]}).operations
 assert.equal(empty.state,'empty')
 assert.deepEqual(empty.metrics,{services:0,monitors:0,degraded:0,openIncidents:0,recoveryPending:0,liveAlerts:null})
 const legacy=workspaceData({services:[service],recovery:{runbook:'Read operator manual'},monitors:[{id:'tick',serviceId:'queue'}]}).operations
 assert.equal(legacy.state,'partial')
 assert.equal(legacy.monitors[0].status,'Unknown')
 assert.equal(legacy.monitors[0].at,null)
 assert.deepEqual(legacy.activity,[])
 assert.equal(legacy.recovery.guidance.runbook,'Read operator manual')
 assert.equal(legacy.metrics.openIncidents,null)
})

test('Operations groups services, keeps scoped runbooks, and exposes only direct handoff links',()=>{
 const data=evaluated({services:[service,{id:'idle'}],environments:[environment,{id:'field',name:'Field',keys:[]}],
  monitors:[monitor,{...monitor,id:'other',environmentId:'field',health:'Healthy'}],
  incidents:[{...incident,monitorId:'lag'},{...incident,id:'retry',state:'Investigating',environmentId:'field',monitorId:'lag',at:'2024-02-04'}],
  cases:[{id:'verify',targetId:'delay'}],tasks:[{id:'fix',relatedIds:['delay'],status:'Done'}],
  releases:[{id:'package',environment:'Lab'},{id:'another',environment:'Lab'}],
  content:{registry:{links:[{from:'package',to:'delay',field:'relatedIds'}]},findings:[{id:'bug',targetId:'delay'}]}})
 const before=JSON.stringify(data)
 const {operations:ops,releases}=workspaceData(data)
 assert.equal(ops.latestVerified,releases.latestVerified)
 assert.equal(ops.metrics.services,2)
 assert.equal(ops.metrics.monitors,2)
 assert.equal(ops.metrics.degraded,1)
 assert.equal(ops.metrics.openIncidents,2)
 assert.deepEqual(ops.services[0].environmentIds,['lab','field'])
 assert.deepEqual(ops.services[1].monitorIds,[])
 const [first,second]=ops.incidents
 assert.equal(first.inherited,true)
 assert.equal(first.runbook,monitor.runbook)
 assert.equal(second.inherited,false)
 assert.equal(second.runbook,null)
 assert.deepEqual(first.releaseIds,['package'])
 assert.deepEqual(first.caseIds,['verify'])
 assert.deepEqual(first.findingIds,['bug'])
 assert.deepEqual(first.taskIds,['fix'])
 assert.deepEqual(second.releaseIds,[])
 assert.equal(ops.activity[0].id,'retry')
 assert.equal(ops.attention[0].href,'?view=Operations&op_record=delay')
 assert.equal(JSON.stringify(data),before)
})

test('Operations compares authorized key names in the requested direction and removes private source fields',()=>{
 const prod={id:'prod',name:'Production',compareTo:'lab',keys:['LIMIT','TIMEOUT'],values:{LIMIT:'hidden-value'}}
 const m=evaluated({environments:[environment,prod,{id:'unknown',keys:['LIMIT=hidden-value']},
  {id:'no-baseline',keys:[],compareTo:'absent'}],recovery:{runbook:'https://example.invalid/hidden-value'},
  controls:[{id:'policy',name:'Policy',area:'access',result:'exempt',reason:'No account system',affectedIds:['queue'],notes:'hidden-value'}]})
 const ops=workspaceData(m).operations
 assert.equal(ops.environments[0].comparison,null)
 assert.deepEqual(ops.environments[1].comparison,{baseline:'lab',same:['LIMIT'],missing:['REGION'],extra:['TIMEOUT']})
 assert.equal(ops.environments[1].level,'review')
 assert.deepEqual(ops.environments[2].keys,[])
 assert.equal(ops.environments[2].keysAvailable,false)
 assert.equal(ops.environments[3].comparison,null)
 assert.equal(ops.controls[0].reason,'No account system')
 assert.equal(ops.controls[0].verified,false)
 assert.doesNotMatch(JSON.stringify(ops),/hidden-value/)
 m.environments[0]={...environment,keys:[]}
 assert.equal(workspaceData(m).operations.environments[1].comparison,null)
})

test('Operations keeps a recovered declaration separate from technical proof in the current scope',()=>{
 const recovered={...incident,state:'Recovered',recovery:'Restored worker',evidenceIds:['report']}
 const m=evaluated({services:[service],targets:[{id:'desktop',platform:'linux'}],environments:[environment],
  evidence:[proof],incidents:[recovered],content:{evidenceState:{report:'Valid'}}})
 const valid=workspaceData(m).operations
 assert.equal(valid.recovery.items[0],valid.incidents[0])
 assert.equal(valid.incidents[0].verified,true)
 assert.deepEqual(valid.incidents[0].matchingEvidence,['report'])
 assert.equal(valid.metrics.recoveryPending,0)
 for(const variant of [{at:'2024-02-01'},{targetId:'other'},{platformId:'phone'},{environment:'Field'}]){
  const ops=workspaceData({...m,evidence:[{...proof,...variant}]}).operations
  assert.equal(ops.incidents[0].status,'Recovered')
  assert.equal(ops.incidents[0].verified,false)
  assert.deepEqual(ops.incidents[0].matchingEvidence,[])
  assert.equal(ops.metrics.recoveryPending,1)
 }
 for(const patch of [{evidence:[]},{evidence:[proof,proof]},{incidents:[{...recovered,recovery:null}]},
  {content:{...m.content,staleEvidence:['report']}},{content:{}}])
  assert.equal(workspaceData({...m,...patch}).operations.incidents[0].verified,false)
})

test('Operations reports control proof independently from other observations and rejects ambiguous references',()=>{
 const control={id:'review',name:'Access review',area:'access',result:'pass',at,affectedIds:[service.id],evidenceIds:['report']}
 const m=evaluated({controls:[control],evidence:[{...proof,targetId:'review'}],content:{evidenceState:{report:'Valid'}},
  monitors:[monitor,{...monitor,runbook:'Other'}],incidents:[{...incident,monitorId:'lag'}]})
 const ops=workspaceData(m).operations
 assert.deepEqual(ops.controls[0].matchingEvidence,['report'])
 assert.equal(ops.controls[0].verified,true)
 assert.equal(ops.incidents[0].runbook,null)
 assert.equal(ops.availability.monitors,'partial')
 assert.equal(workspaceData({...m,evidence:[proof]}).operations.controls[0].verified,false)
})

test('Incident handoff keeps visible reverse release and Quality metadata links without promoting suggestions',()=>{
 const m={incidents:[incident],cases:[{id:'declared'},{id:'duplicate'},{id:'duplicate'}],
  releases:[{id:'same-time',at},{id:'linked',relatedIds:['delay']},{id:'uncertain'}],
  content:{registry:{links:[{from:'delay',to:'uncertain',confidence:'candidate'}]},testing:{caseInfo:{
   declared:{relatedIds:['delay']},metadata:{relatedIds:['delay']},duplicate:{relatedIds:['delay']}
  }}}}
 const {operations,quality,releases}=workspaceData(m)
 const row=operations.incidents[0]
 assert.deepEqual(row.releaseIds,['linked'])
 assert.deepEqual(row.caseIds,['declared','metadata'])
 assert.ok(row.caseIds.every(id=>quality.cases.some(x=>x.id===id)))
 assert.ok(row.releaseIds.every(id=>releases.items.some(x=>x.id===id)))
})

test('Prior recovery proof cannot certify an ambiguous target, changed file or different proof kind',()=>{
 const target={id:'desktop',platform:'linux'}
 const m=evaluated({targets:[target],services:[service],environments:[environment],monitors:[monitor],
  incidents:[{...incident,monitorId:'lag',state:'Recovered',recovery:'Worker restarted',evidenceIds:['report']}],
  evidence:[proof],content:{evidenceState:{report:'Valid'}}})
 assert.equal(workspaceData(m).operations.incidents[0].verified,true)
 const invalid=[{targets:[target,target]},{targets:[]},{environments:[environment,{...environment,id:'other'}]},
  ...[{ref:''},{ref:'https://example.invalid/proof'},{kind:'deployment'},{at:'2999-01-01'}].map(change=>({evidence:[{...proof,...change}]}))]
 for(const patch of invalid){
  const ops=workspaceData({...m,...patch}).operations
  assert.equal(ops.incidents[0].verified,false)
  assert.deepEqual(ops.incidents[0].matchingEvidence,[])
  assert.equal(ops.metrics.recoveryPending,1)
 }
 const different=workspaceData({...m,monitors:[{...monitor,platformId:'phone'}]}).operations
 assert.equal(different.incidents[0].inherited,false)
 assert.equal(different.incidents[0].runbook,null)
 assert.equal(different.availability.incidents,'partial')
})

test('Control observations retain their service and environment and cannot reuse proof from another platform',()=>{
 const control={id:'audit',area:'access',affectedIds:['queue'],serviceId:'queue',platformId:'desktop',
  environmentId:'lab',result:'pass',at,evidenceIds:['report']}
 const m=evaluated({services:[service],environments:[environment],targets:[{id:'desktop'},{id:'phone'}],
  controls:[control],evidence:[{...proof,targetId:'audit'}],content:{evidenceState:{report:'Valid'}}})
 const data=workspaceData(m).operations
 assert.equal(data.controls[0].verified,true)
 assert.equal(data.activity[0].serviceId,'queue')
 assert.equal(data.activity[0].environmentId,'lab')
 const moved=workspaceData({...m,controls:[{...control,platformId:'phone'}]}).operations
 assert.equal(moved.controls[0].verified,false)
 assert.deepEqual(moved.controls[0].matchingEvidence,[])
})

test('Incident history and handoff retain reported severity and build separately from release and snapshot metadata',()=>{
 const record={...incident,state:'Recovered',severity:'High',recovery:'Restarted',revision:'r3',build:'b17',
  monitorId:monitor.id,relatedIds:['package'],evidenceIds:[proof.id]}
 const m=evaluated({services:[service],monitors:[monitor],incidents:[record],environments:[environment],
  targets:[{id:'desktop',platform:'linux'}],evidence:[{...proof,build:'b17'}],
  releases:[{id:'package',platformId:'desktop',environment:'Lab',build:'b16',revision:'r2'}],
  content:{revision:'documentation',evidenceState:{report:'Valid'}}})
 const row=workspaceData(m).operations.incidents[0]
 assert.equal(row.severity,'High')
 assert.equal(row.revision,'r3')
 assert.equal(row.build,'b17')
 assert.deepEqual(row.releaseIds,['package'])
 assert.equal(row.runbook,monitor.runbook)
 assert.equal(row.verified,true)
 for(const change of [{revision:'other'},{build:'b16'}]){
  const next=workspaceData({...m,evidence:[{...proof,...change}]}).operations.incidents[0]
  assert.equal(next.verified,false)
  assert.deepEqual(next.matchingEvidence,[])
 }
 const legacy=workspaceData({...m,incidents:[incident]}).operations.incidents[0]
 assert.equal(legacy.severity,null)
 assert.equal(legacy.revision,null)
 assert.equal(legacy.build,null)
})

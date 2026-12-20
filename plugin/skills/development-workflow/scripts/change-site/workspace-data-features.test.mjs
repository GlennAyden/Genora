import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'

test('Features joins test metadata, matrix and criteria once per feature across targets',()=>{
 const m={features:[{id:'sync',name:'Copy',lifecycle:'Planning',evidenceIds:['design']},{id:'other',name:'Copy'}],
  targets:[{id:'phone',platform:'Android'},{id:'host',platform:'Linux'}],
  implementations:[{id:'native',featureId:'sync',platformId:'phone',screenIds:['local']},
   {id:'cli',featureId:'sync',platformId:'host',endpointIds:['job']}],
  screens:[{id:'local',platformId:'phone'}],endpoints:[{id:'job',trigger:'timer'}],
  requirements:[{id:'R',featureId:'sync'}],criteria:[{id:'C',requirementId:'R'}],
  cases:[{id:'shared',targetId:'job',criterionIds:['C'],targets:[{targetId:'host'}]},
   {id:'matrix',targetId:'local',criterionIds:[]}],
  runs:[{id:'first',caseId:'shared',platformId:'host',result:'passed',evidenceIds:['host-proof']},
   {id:'second',caseId:'shared',platformId:'phone',result:'failed',evidenceIds:['phone-proof']}],
  evidence:[{id:'design',targetId:'sync'},{id:'host-proof',targetId:'job',platformId:'host'},
   {id:'phone-proof',targetId:'local',platformId:'phone'},{id:'unrelated',targetId:'other',platformId:'host'}],
  content:{testing:{caseInfo:{shared:{featureIds:['sync'],status:'Gagal'},meta:{featureIds:['sync']}},
   matrix:[{featureId:'sync',kind:'api',caseIds:['matrix','shared']}]},
   assets:[{id:'icon',featureIds:['sync']}],staleEvidence:['host-proof'],
   passports:{sync:{scope:{cases:['shared'],evidence:['design'],code:['src/sync','C:/private/test']}}}}}
 const before=structuredClone(m)
 const {features,quality}=workspaceData(m)
 const [sync,other]=features.items
 assert.deepEqual(sync.caseIds,['shared','meta','matrix'])
 assert.deepEqual(sync.runIds,['first','second'])
 assert.deepEqual(sync.evidenceIds,['design','host-proof','phone-proof'])
 assert.equal(quality.evidence.find(x=>x.id==='host-proof').stale,true)
 assert.deepEqual(sync.implementationIds,['native','cli'])
 assert.deepEqual(sync.screenIds,['local'])
 assert.deepEqual(sync.endpointIds,['job'])
 assert.deepEqual(sync.assetIds,['icon'])
 assert.deepEqual(sync.code,['src/sync'])
 assert.deepEqual(sync.targetIds,['phone','host'])
 assert.equal(sync.stage,'Planning')
 assert.equal(sync.verification,null)
 assert.deepEqual(other.caseIds,[])
 assert.deepEqual(other.evidenceIds,['unrelated'])
 assert.equal(features.availability.passports,'partial')
 assert.deepEqual(m,before)
})

test('Features leaves duplicate and missing IDs unresolved and never chooses a conflicting owner',()=>{
 const {features}=workspaceData({features:[{id:'d',name:'One'},{id:'kept',dependsOn:['d','lost'],screens:['s'],taskIds:['missing']},
   {id:'d',name:'Two'}],tasks:[{id:'t',featureIds:['kept'],status:'Done'},{id:'t',featureIds:['kept'],status:'Blocked'},
   {id:'known',featureIds:['kept'],status:'Done'}],screens:[{id:'s',platformId:'a'},{id:'s',platformId:'b'}],
  cases:[{id:'c',featureIds:['kept']},{id:'c',featureIds:['d']}],
  content:{passports:{d:{scope:{code:['private']}}},testing:{caseInfo:{c:{featureIds:['kept']}}}}})
 assert.equal(features.availability.items,'partial')
 assert.deepEqual(features.items.map(x=>x.id),['d','kept'])
 const [d,kept]=features.items
 assert.equal(d.ambiguous,true)
 assert.equal(d.name,'d')
 assert.equal(d.verification,null)
 assert.deepEqual(d.code,[])
 assert.deepEqual(kept.dependsOn,[])
 assert.deepEqual(kept.targetIds,[])
 assert.deepEqual(kept.taskIds,['known'])
 assert.deepEqual(kept.caseIds,[])
 assert.equal(kept.progress.percent,null)
 assert.ok(features.unresolved.some(x=>x.id==='lost'&&x.reason==='missing'&&x.featureId==='kept'))
 for(const id of ['s','d','t','c'])assert.ok(features.unresolved.some(x=>x.id===id&&x.reason==='ambiguous'))
})

test('Features reprojects a partial passport on the same input and follows direct dependencies in both directions',()=>{
 const m={features:[{id:'a'},{id:'b',dependsOn:['a']},{id:'c'}],studioDetails:{passports:'later'},content:{}}
 const initial=workspaceData(m).features
 assert.equal(initial.availability.passports,'pending')
 assert.deepEqual(initial.items[0].consumers,['b'])
 m.content.passports={a:{dependsOn:['b'],consumers:['b','c'],events:['updated']},b:{},c:{}}
 m.events=[{id:'updated',affectedIds:['a'],fromStage:'Planned',toStage:'Active'}]
 const after=workspaceData(m).features
 assert.equal(after.availability.passports,'ready')
 assert.deepEqual(after.items[0].consumers,['b','c'])
 assert.deepEqual(after.items[0].dependsOn,['b'])
 assert.deepEqual(after.items[1].consumers,['a'])
 assert.deepEqual(after.items[2].dependsOn,['a'])
 assert.deepEqual(after.items[0].eventIds,['updated'])
 assert.equal(after.events[0].toStage,'Active')
 assert.deepEqual(initial.items[0].dependsOn,[])
})

test('Features supports legacy nonvisual projects and excludes suggestions from ownership',()=>{
 const m={capabilities:['cli'],features:[{id:'job',name:'Arsip',stage:'Aktif'}],
  tasks:[{id:'save',featureIds:['job','job'],status:'Selesai'}],
  requirements:[{id:'req',featureId:'job'}],criteria:[{id:'crit',requirementId:'req'}],
  cases:[{id:'validate',criterionIds:['crit']}],content:{hasUI:false,
   featureCandidates:[{key:'proposal',screens:['future'],operations:['unmapped'],requirements:['new']}]}}
 const data=workspaceData(m).features
 assert.equal(data.availability.passports,'unavailable')
 assert.equal(data.items.length,1)
 const [job]=data.items
 assert.deepEqual(job.screenIds,[])
 assert.deepEqual(job.endpointIds,[])
 assert.deepEqual(job.caseIds,['validate'])
 assert.deepEqual(job.requirementIds,['req'])
 assert.equal(job.progress.percent,100)
 assert.equal(job.verification,null)
 assert.equal(job.stage,'Aktif')
 assert.equal(data.suggestions[0].key,'proposal')
 assert.deepEqual(data.suggestions[0].screens,['future'])
})

test('Features retains source order and bounded direct links across a large cyclic catalog',()=>{
 const n=1500
 const features=Array.from({length:n},(_,i)=>({id:'f'+i,dependsOn:['f'+((i+1)%n)]}))
 const matrix=features.map(f=>({featureId:f.id,caseIds:['t'+f.id],kind:'unit'}))
 const cases=features.map(f=>({id:'t'+f.id,kind:'unit'}))
 const result=workspaceData({features,cases,content:{testing:{matrix}}}).features
 assert.deepEqual(result.items.map(x=>x.id),features.map(x=>x.id))
 assert.deepEqual(result.items[0].consumers,['f1499'])
 assert.deepEqual(result.items[0].dependsOn,['f1'])
 assert.deepEqual(result.items[1499].caseIds,['tf1499'])
 assert.deepEqual(result.unresolved,[])
})

test('Features keeps direct and shared links without adopting a dependency’s owners from a broad passport',()=>{
 const m={features:[{id:'a'},{id:'b'}],targets:[{id:'phone'},{id:'desktop'}],
  implementations:[{id:'native',featureId:'a',platformId:'phone',endpointIds:['used']},
   {id:'foreign',featureId:'b',platformId:'desktop',screenIds:['unrelated']}],
  screens:[{id:'unrelated',featureIds:['b']},{id:'both',featureIds:['a','b']},{id:'legacy'}],
  endpoints:[{id:'used',featureIds:['b']},{id:'unused',featureIds:['b']}],
  tasks:[{id:'other-task',featureIds:['b'],status:'Blocked'},{id:'joint',featureIds:['a','b'],status:'Done'}],
  requirements:[{id:'ra',featureId:'a'},{id:'rb',featureId:'b'}],
  criteria:[{id:'ca',requirementId:'ra'},{id:'cb',requirementId:'rb'}],
  cases:[{id:'joint-test',featureIds:['b'],criterionIds:['ca','cb']},{id:'other-test',featureIds:['b']},
   {id:'metadata'},{id:'older'}],
  evidence:[{id:'other-proof',targetId:'b',platformId:'desktop'}],
  content:{testing:{caseInfo:{metadata:{featureIds:['b']}}},
   passports:{a:{scope:{implementations:['foreign'],screens:['unrelated','both','legacy'],endpoints:['used','unused'],
    tasks:['other-task','joint'],cases:['other-test','joint-test','metadata','older'],evidence:['other-proof']}}}}}
 const {features,quality}=workspaceData(m)
 const [a,b]=features.items
 assert.deepEqual(a.implementationIds,['native'])
 assert.deepEqual(a.targetIds,['phone'])
 assert.deepEqual(a.screenIds,['both','legacy'])
 assert.deepEqual(a.endpointIds,['used'])
 assert.deepEqual(a.taskIds,['joint'])
 assert.equal(a.progress.percent,100)
 assert.deepEqual(a.evidenceIds,[])
 assert.deepEqual([...a.caseIds].sort(),['joint-test','older'])
 assert.ok(b.caseIds.includes('joint-test'))
 for(const f of [a,b])assert.deepEqual(quality.cases.filter(t=>t.featureIds.includes(f.id)).map(t=>t.id).sort(),[...f.caseIds].sort())
})

test('Features reports missing case and proof IDs without counting them in Passport filters',()=>{
 const {features,quality}=workspaceData({features:[{id:'a',evidenceIds:['lost']}],cases:[],evidence:[],
  content:{passports:{a:{scope:{cases:['gone']}}},testing:{matrix:[{featureId:'a',kind:'unit',caseIds:['gone']}]}}})
 assert.equal(features.availability.items,'partial')
 assert.deepEqual(features.items[0].caseIds,[])
 assert.deepEqual(features.items[0].evidenceIds,[])
 assert.deepEqual(quality.cases,[])
 assert.deepEqual(features.unresolved.map(x=>[x.field,x.id,x.reason]),[['caseIds','gone','missing'],['evidenceIds','lost','missing']])
})

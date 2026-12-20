import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'

function freeze(value){
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.freeze(value)
  for(const child of Object.values(value))freeze(child)
 }
 return value
}
const settings=input=>workspaceData(freeze(input)).settings
const checkedAt='2026-02-20T10:30:00Z'
function local(){
 return {id:'editor',title:'Portable editor',contentLanguage:'id',projectVersion:'2.0.1',
  content:{revision:'snapshot-3'},targets:[{id:'terminal',platform:'cli'},{id:'tablet',platform:'android'}],
  sharing:{mode:'read-only',supply:{total:2,direct:1,integrity:1,
   packages:[{id:'@suite/core@1.0.0',direct:true},{id:'widget@0.8.0',missingIntegrity:true,license:'MIT'}],
   advisory:{status:'reported',checkedAt,findings:{critical:0,high:0,moderate:1,low:0}}}},
  runtimeHealth:{version:'4.4.0',platform:'linux',arch:'arm64',libc:'musl',node:'22.18.0',
   nodeSupported:true,npm:null,storage:{writable:true,freeBytes:0},offlineReady:true,checkedAt,
   runtime:{state:'ready',source:'managed',target:'linux-arm64-musl-127',verified:true,issues:[]}},
  review:{id:'review-a',revision:'r3',domains:['Product'],groups:[['check-a','check-b']],
   saved:{project:'review-a',schema:1,revision:'r3',checks:{
    'check-a':{state:'Lulus',note:'Reviewed',revision:'r2'},
    'check-b':{state:'Sedang ditinjau',note:''}}}}}
}

test('Settings separates the host report, project metadata, declared packages and saved review entries',()=>{
 const input=local(),before=structuredClone(input)
 const {settings:s,quality,project}=workspaceData(freeze(input))
 assert.deepEqual(s.general,{projectId:'editor',title:'Portable editor',language:'id',projectVersion:'2.0.1',
  revision:'snapshot-3',mode:'read-only',readOnly:true})
 assert.deepEqual(project.targets.map(t=>t.platform),['cli','android'])
 assert.equal(s.diagnostics.platform,'linux')
 assert.equal(s.diagnostics.version,'4.4.0')
 assert.equal(s.diagnostics.checkedAt,checkedAt)
 assert.equal(s.diagnostics.offlineReady,true)
 assert.equal(s.diagnostics.npm,null)
 assert.equal(s.availability.diagnostics,'ready')
 assert.equal(s.availability.dependencies,'ready')
 assert.deepEqual(s.dependencies.packages,[
  {id:'@suite/core@1.0.0',name:'@suite/core',version:'1.0.0',direct:true,license:null},
  {id:'widget@0.8.0',name:'widget',version:'0.8.0',direct:false,license:'MIT'}])
 assert.equal(s.dependencies.advisory.findings.critical,0)
 assert.equal(s.dependencies.integrity,1)
 assert.deepEqual(s.storage,{writable:true,freeBytes:0,draftCount:2,staleDrafts:1})
 assert.equal(s.storage.staleDrafts,quality.review.stale)
 assert.deepEqual(s.connection,{status:null,checkedAt:null,live:null})
 assert.deepEqual(input,before)
})

test('Settings handles unreported, pending, empty and failed checks independently of runtime success',()=>{
 const absent=settings({})
 assert.equal(absent.state,'unavailable')
 assert.equal(absent.general.readOnly,null)
 assert.equal(absent.diagnostics.offlineReady,null)
 assert.equal(absent.storage.draftCount,null)
 assert.equal(absent.usage.total,null)
 const input={version:'legacy',studioDetails:{runtimeHealth:'later',supply:'later',usage:'later'}}
 const initial=workspaceData(input).settings
 assert.equal(initial.general.projectVersion,'legacy')
 for(const key of ['diagnostics','storage','dependencies','usage','sources','tasks'])assert.equal(initial.availability[key],'pending')
 input.runtimeHealth={...local().runtimeHealth,offlineReady:false,
  runtime:{state:'missing',source:'none',target:'linux-arm64-musl-127',verified:false,issues:['Runtime not prepared']}}
 input.sharing={mode:'interactive',supply:{total:0,direct:0,integrity:0,packages:[],advisory:{status:'missing'}}}
 input.usage={mode:'local',sources:[],tasks:[]}
 const current=settings(input)
 assert.equal(current.general.readOnly,false)
 assert.equal(current.availability.diagnostics,'ready')
 assert.equal(current.diagnostics.offlineReady,false)
 assert.deepEqual(current.diagnostics.runtime.issues,['Runtime not prepared'])
 for(const key of ['dependencies','usage','sources','tasks'])assert.equal(current.availability[key],'empty')
 assert.equal(current.dependencies.total,0)
 assert.equal(current.usage.total,null)
 assert.equal(initial.availability.usage,'pending')
})

test('Partial snapshots keep safe counts and never promote a failed runtime, unknown draft or missing inventory',()=>{
 const input=local()
 input.runtimeHealth.runtime.verified=false
 input.runtimeHealth.runtime.issues=['Lockfile mismatch','Location C:/Users/operator/private','token=hidden-value']
 input.runtimeHealth.runtime.path='/home/operator/runtime'
 input.runtimeHealth.logs=['private output']
 input.sharing.supply.packages[1]={id:'file:/local/private'}
 input.sharing.supply.advisory={status:'stale',checkedAt,reason:'Lockfile changed',logs:['private output']}
 input.review.saved.project='different'
 const s=settings(input)
 assert.equal(s.availability.diagnostics,'partial')
 assert.notEqual(s.diagnostics.offlineReady,true)
 assert.deepEqual(s.diagnostics.runtime.issues,['Lockfile mismatch'])
 assert.equal(s.availability.dependencies,'partial')
 assert.equal(s.dependencies.total,2)
 assert.equal(s.dependencies.packages.length,1)
 assert.equal(s.dependencies.advisory.reason,'Lockfile changed')
 assert.equal(s.storage.draftCount,null)
 assert.doesNotMatch(JSON.stringify(s),/private|operator|hidden-value/)
 const unavailable=settings({sharing:{supply:{unavailable:true,advisory:{status:'unverified'}}}})
 assert.equal(unavailable.availability.dependencies,'unavailable')
 assert.equal(unavailable.dependencies.total,null)
})

test('Usage joins Knowledge by unique ID or exact relative path, never by basename, ambiguous path or broken ID',()=>{
 const docs=[{id:'a',path:'product/a.md',title:'Same',url:'alpha.html'},
  {id:'b',path:'old/a.md',title:'Same',url:'beta.html'},{id:'c',path:'old/a.md',title:'Same',url:'gamma.html'}]
 const names=['product/a.md','old/a.md','old/a.md','product/a.md','a.md']
 const sources=names.map((name,i)=>({name,tokens:i,domain:i<3?'Product':null}))
 sources[2].docId='c'
 sources[3].docId='gone'
 const {settings:s,knowledge}=workspaceData(freeze({docs,usage:{sources,mode:'local',tasks:[]}}))
 assert.deepEqual(s.usage.sources.map(v=>v.docId),['a',null,'c',null,null])
 assert.equal(s.usage.sources[2].url,knowledge.documents.find(d=>d.id==='c').url)
 assert.equal(s.usage.sources[0].url,'alpha.html')
 assert.equal(s.usage.total,10)
 assert.deepEqual(s.usage.domains,[{name:'Product',count:3,total:3},{name:null,count:2,total:7}])
 assert.equal(s.availability.sources,'partial')
 const duplicated=settings({docs:[docs[0],{...docs[0],path:'different.md'}],usage:{sources:[{...sources[0],docId:'a'}]}})
 assert.equal(duplicated.usage.sources[0].docId,null)
 assert.equal(duplicated.usage.sources[0].url,null)
 assert.equal(duplicated.usage.total,0)
})

test('Reference estimates keep safe published headings that are not file paths',()=>{
 const title='Adapter: 100% local?'
 const docs=[{id:'ref',title,path:'reference.md',url:'referensi-1.html'}]
 const source={docId:'ref',name:title,domain:'Referensi',tokens:37}
 const {usage}=settings({docs,usage:{sources:[source],mode:'excluded'}})
 assert.deepEqual(usage.sources,[{...source,url:'referensi-1.html'}])
 assert.equal(usage.total,37)
 const hidden=settings({docs,usage:{sources:[{...source,name:'/home/private/reference.md'},{...source,docId:'missing'}]}})
 assert.deepEqual(hidden.usage.sources,[])
 assert.equal(hidden.usage.total,null)
})

test('An ambiguous Knowledge identity stays unlinked even if only one published page has that ID',()=>{
 const document={id:'manual',path:'guide.md',url:'manual.html',title:'Guide'}
 const source={name:document.path,docId:document.id,domain:'Product',tokens:24}
 const {settings:s,knowledge}=workspaceData(freeze({docs:[document],content:{documents:[document,{...document}]},
  usage:{mode:'local',sources:[source],tasks:[{task:'Read',key:'read',date:checkedAt,files:[{name:source.name}]}]}}))
 assert.equal(knowledge.documents.length,1)
 assert.equal(knowledge.documents[0].ambiguous,true)
 for(const row of [s.usage.sources[0],s.usage.tasks[0].files[0]]){
  assert.equal(row.docId,null)
  assert.equal(row.url,null)
 }
})

test('Usage retains domain totals and task history across large inventories and incomplete counts',()=>{
 const sources=Array.from({length:1100},(_,i)=>({name:'docs/'+i+'.md',domain:i%2?'Product':'Delivery',tokens:2}))
 const tasks=sources.map(({name},i)=>({key:'id-'+i,task:'read-'+i,date:checkedAt,files:[{name}],total:2,selected:0}))
 const model={usage:{mode:'local',sources,tasks}}
 const prior=workspaceData(model).settings
 assert.equal(prior.usage.total,2200)
 assert.deepEqual(prior.usage.domains.map(row=>row.total),[1100,1100])
 assert.equal(prior.usage.tasks.length,1100)
 assert.equal(prior.usage.tasks.at(-1).reduction,100)
 sources[1].tokens=-1
 const latest=settings(model)
 assert.equal(latest.usage.total,null)
 assert.equal(latest.availability.sources,'partial')
 assert.deepEqual(latest.usage.domains.map(row=>row.total),[1100,null])
 assert.equal(prior.usage.sources[1].tokens,2)
})

test('Imported counters count cache once, exclude other contexts and never replace text estimates',()=>{
 const actual={contextId:'v2',input:40,cached:12,output:9,quota:{start:10},log:'private output'}
 const prepared={total:100,selected:25,contextId:'v2',actual}
 const tasks=[prepared,{...prepared,contextId:'v3'},{...prepared,contextId:null},{actual},
  {...prepared,actual:{...actual,cached:41}},{total:0,selected:0},
  {...prepared,actual:{contextId:'v2',input:0,cached:0,output:0}}]
  .map((row,i)=>({...row,key:'task-'+i,task:'Read '+i,date:checkedAt,
   files:[{name:'guide.md',total:27,selected:12,stale:i===1,used:true}]}))
 const data=settings({docs:[{id:'manual',path:'guide.md',url:'manual.html'}],usage:{mode:'included',
  tasks,sources:[{name:'guide.md',domain:'Delivery',tokens:27}]}})
 const {usage}=data
 assert.equal(usage.total,27)
 assert.deepEqual(usage.tasks.map(t=>t.status),['linked','previous','unlinked','standalone','invalid','missing','linked'])
 assert.equal(usage.tasks[0].reduction,75)
 assert.equal(usage.tasks[5].reduction,null)
 assert.deepEqual(usage.tasks[0].actual,{input:40,cached:12,output:9,total:49})
 assert.equal(usage.tasks.at(-1).actual.total,0)
 assert.ok(usage.tasks.slice(1,-1).every(t=>t.actual===null))
 assert.equal(usage.tasks[1].files[0].stale,true)
 assert.equal(usage.tasks[0].files[0].docId,'manual')
 assert.equal(data.availability.tasks,'partial')
 assert.doesNotMatch(JSON.stringify(usage),/quota|private output|contextId/)
})

test('Public or excluded snapshots do not recover hidden diagnostics or history from extra fields',()=>{
 const input=local()
 input.usage={mode:'excluded',sources:[{name:'/private/internal.md',tokens:8},{name:'shown.md',tokens:4}],
  tasks:[{task:'internal-only',files:[]}]}
 const s=settings({...input,sharing:{mode:'internal'}})
 assert.equal(s.usage.total,null)
 assert.deepEqual(s.usage.sources.map(row=>row.name),['shown.md'])
 assert.equal(s.availability.tasks,'unavailable')
 assert.deepEqual(s.usage.tasks,[])
 const restricted=settings({...input,sharing:{...input.sharing,mode:'public'}})
 assert.equal(restricted.general.readOnly,true)
 assert.equal(restricted.storage.draftCount,null)
 assert.equal(restricted.diagnostics.platform,null)
 assert.deepEqual(restricted.dependencies.packages,[])
 assert.doesNotMatch(JSON.stringify(restricted),/internal-only|internal\.md|shown\.md|suite/)
})

test('Developer Tools describes isolated demo capabilities without commands, selected settings or reset actions',()=>{
 const input={developerTools:{scope:'project',isolated:false,tools:[{id:'reset-demo',command:'erase'}]},
  config:{selected:'privileged'},demo:{profile:'private-demo'},session:{mode:'live'}}
 const before=structuredClone(input)
 const {developerTools,state}=settings(input)
 assert.equal(state,'unavailable')
 assert.deepEqual(developerTools,{scope:'demo',isolated:true,tools:[
  {id:'viewport',label:'Viewport',requiresConfirmation:false},
  {id:'page-state',label:'Page state',requiresConfirmation:false},
  {id:'project-profile',label:'Project profile',requiresConfirmation:false},
  {id:'demo-access',label:'Access mode',requiresConfirmation:false},
  {id:'reset-demo',label:'Reset demo',requiresConfirmation:true}
 ]})
 assert.deepEqual(input,before)
 assert.deepEqual(settings({}).developerTools,developerTools)
})

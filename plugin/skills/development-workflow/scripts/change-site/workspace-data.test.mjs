import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'
import {loadProject} from './project-workflow.mjs'
import {planFixture,bytes} from './goal-fixture.mjs'
import {attachCode} from './code-view.mjs'

function freeze(value){
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.freeze(value)
  for(const child of Object.values(value))freeze(child)
 }
 return value
}

test('Workspace reads the actual loader projection without writing a project or changing frozen input',t=>{
 const {room}=planFixture(t)
 const before=bytes(room)
 const {m}=loadProject(room)
 const input=freeze(JSON.parse(JSON.stringify(m)))
 const data=workspaceData(input)
 assert.equal(data.project.id,m.id)
 assert.equal(data.overview.snapshot.features,m.content.features.length)
 assert.equal(data.overview.snapshot.screens,m.screens.length)
 assert.deepEqual(data.features.items[0].criterionIds,m.content.features[0].criteria)
 assert.equal(data.product.requirements[0].featureId,data.features.items[0].id)
 assert.deepEqual(data.features.items[0].screenIds,[data.design.screens[0].id])
 assert.deepEqual(data.features.items[0].taskIds,m.tasks.map(t=>t.id))
 assert.equal(data.overview.nextTask.id,m.tasks[0].id)
 assert.ok(data.architecture.nodes.some(x=>x.id===m.features[0].id))
 assert.ok(Array.isArray(data.knowledge.documents))
 assert.equal(data.settings.general.projectId,data.project.id)
 assert.equal(data.settings.general.revision,data.project.revision)
 assert.deepEqual(JSON.parse(JSON.stringify(workspaceData(input))),JSON.parse(JSON.stringify(data)))
 assert.deepEqual(bytes(room),before)
})

test('missing sources, empty data and a UI-free project are distinct',()=>{
 const absent=workspaceData(null)
 for(const key of ['overview','product','features','design','architecture'])assert.equal(absent[key].state,'unavailable')
 assert.deepEqual(absent.overview.snapshot,{features:null,screens:null,activeWork:null,openIssues:null,tests:null})
 assert.equal(absent.overview.progress.percent,null)
 assert.equal(absent.overview.completedScreens,null)
 assert.equal(absent.overview.verifiedFeatures,null)
 const incomplete=workspaceData({cases:[{id:'T'}],content:{testing:{caseInfo:{}},health:{groups:[
  {name:'Architecture',items:[{id:'f',level:'issue',message:'Missing mapping'},{id:'g',level:'review'}]}
 ]}}}).overview
 assert.equal(incomplete.passedTests,null)
 assert.equal(incomplete.availability.tests,'partial')
 assert.equal(incomplete.snapshot.openIssues,1)
 assert.equal(incomplete.findings[0].name,'Missing mapping')
 const m={schemaVersion:1,title:'Jobs',features:[],screens:[],tasks:[],cases:[],findings:[],
  capabilities:['cli'],content:{hasUI:false},endpoints:[{id:'OP',kind:'job',trigger:'Timer'}]}
 const data=workspaceData(freeze(m))
 assert.equal(data.design.state,'empty')
 assert.equal(data.design.hasUI,false)
 assert.deepEqual(data.overview.snapshot,{features:0,screens:0,activeWork:0,openIssues:0,tests:0})
 assert.equal(data.architecture.endpoints[0].trigger,'Timer')
 assert.equal(data.architecture.endpoints[0].method,undefined)
 assert.equal(data.project.version,null)
 assert.deepEqual(data.overview.release.platforms,[])
})

test('legacy data keeps its labels, IDs, version and language without implying test coverage',()=>{
 const data=workspaceData(freeze({title:'Pencatatan',version:'v7',contentLanguage:'id',description:'Riwayat transaksi',
  roles:['Operator'],features:[{id:'DOC',name:'Tinjau'}],requirements:[{id:'R',text:'Buka catatan',featureId:'DOC'}],
  criteria:[{id:'A',requirementId:'R',text:'Isi utuh'}],goals:[{id:'G',target:0,current:0}],
  tasks:[{id:'T',featureIds:['DOC'],status:'Selesai'}],screens:[{id:'S',name:'Buka',featureIds:['DOC']}]}))
 assert.equal(data.project.version,'v7')
 assert.equal(data.project.language,'id')
 assert.equal(data.product.description,'Riwayat transaksi')
 assert.equal(data.product.goals[0].current,0)
 assert.equal(data.product.roles[0].name,'Operator')
 assert.equal(data.product.criteria[0].verified,null)
 assert.equal(data.features.items[0].verification,null)
 assert.equal(data.features.items[0].progress.percent,100)
 assert.deepEqual(data.features.items[0].screenIds,['S'])
 assert.deepEqual(data.features.items[0].criterionIds,['A'])
 assert.equal(data.design.screens[0].designPhase,null)
 assert.equal(data.design.screens[0].route,null)
})

test('next tasks follow prerequisites and scope, unknown states are never treated as complete',()=>{
 const tasks=[{id:'b',depends:['a'],milestone:'Later',status:'Planned'},
  {id:'a',milestone:'First',status:'In Progress'},{id:'c',status:'Cancelled'}]
 const changes=[{id:'CH',title:'Update',total:2,done:0,status:'In progress',scope:{tasks:['a','b']}}]
 const m={tasks,content:{changePages:{items:changes}}}
 const {overview}=workspaceData(m)
 assert.equal(overview.focus[0].nextTask.id,'a')
 assert.equal(overview.nextTask.id,'a')
 assert.equal(overview.snapshot.activeWork,1)
 assert.deepEqual(overview.milestones.map(x=>x.name),['First','Later'])
 assert.equal(overview.progress.cancelled,1)
 assert.equal(overview.progress.total,2)
 tasks[1].status='Done'
 const after=workspaceData(m).overview
 assert.equal(after.progress.percent,50)
 assert.equal(after.focus[0].progress.percent,50)
 assert.equal(after.nextTask.id,'b')
 tasks[1].status='Legacy state'
 assert.equal(workspaceData(m).overview.progress.percent,null)
 tasks[1].depends=['b']
 tasks[1].status='Planned'
 const cycle=workspaceData(m).overview
 assert.equal(cycle.nextTask,null)
 assert.equal(cycle.availability.tasks,'partial')
})

test('review groups, activity, blocking tests and release evidence retain platform boundaries',()=>{
 const m={review:{id:'r',revision:'cur',domains:['Product','Operations'],groups:[['a'],['b']],
   saved:{schema:1,project:'r',revision:'cur',checks:{a:{state:'Lulus',note:'Reviewed',revision:'cur'}}}},
  targets:[{id:'cpu',platform:'Linux'},{id:'phone',platform:'iOS'}],
  events:[{id:'e',at:'2025-01-01',name:'Initial'},{id:'f',at:'2025-01-02',name:'Second'}],
  runs:[{id:'R',caseId:'T',platformId:'cpu',runtime:'device',runtimeName:'Lab',revision:'one',environment:'test',result:'passed',evidenceIds:['E']}],
  evidence:[{id:'E',targetId:'T',platformId:'cpu',kind:'manual',ref:'assets/evidence/runtime.txt',revision:'one',environment:'test'}],
  content:{evidenceState:{E:'Valid'},environmentResults:[{caseId:'T',platformId:'cpu',result:'passed',runId:'R'},{caseId:'T',platformId:'phone',result:'failed'}],
   findings:[{id:'F',state:'Open',severity:'Critical',platformId:'phone',blocking:true}],
   technical:[{point:32,items:[{id:'R',level:'verified'}]}],testing:{caseInfo:{T:{status:'Gagal'}}}}}
 const {overview}=workspaceData(freeze(m))
 assert.deepEqual(overview.release.platforms.map(t=>t.state),['Evidence verified','Blocked'])
 assert.equal(overview.release.state,'Blocked')
 assert.equal(overview.attention[0].id,'F')
 assert.equal(overview.snapshot.openIssues,1)
 assert.equal(overview.snapshot.tests,1)
 assert.equal(overview.passedTests,0)
 assert.equal(overview.domains[0].passed,1)
 assert.deepEqual(overview.recent.map(x=>x.id),['f','e'])
})

test('feature identity survives duplicate titles, shared tasks, orphan requirements and suggestions',()=>{
 const data=workspaceData({features:[{id:'x',name:'Same',lifecycle:'Planning',dependsOn:['y']},{id:'y',name:'Same'}],
  tasks:[{id:'t',featureIds:['x','y','x'],status:'Blocked'}],screens:[{id:'s',route:'/items'}],
  requirements:[{id:'r',featureId:'x'},{id:'other',featureId:'unknown'}],
  criteria:[{id:'a',requirementId:'r'},{id:'lost',requirementId:'missing'}],
  content:{verifiedCriteria:['a']}})
 const [x,y]=data.features.items
 assert.equal(data.overview.snapshot.features,2)
 assert.equal(data.overview.progress.total,1)
 assert.deepEqual(x.taskIds,['t'])
 assert.equal(x.status,'Blocked')
 assert.equal(x.stage,'Planning')
 assert.equal(x.verification,'Verified')
 assert.deepEqual(y.consumers,['x'])
 assert.deepEqual(x.screenIds,[])
 assert.equal(data.features.suggestions[0].screens[0],'s')
 assert.equal(data.product.state,'partial')
 assert.equal(data.product.criteria[1].linked,false)
 assert.equal(data.product.requirements[1].linked,false)
})

test('screens retain design and capture variants, exports, navigation and missing destinations separately',()=>{
 const m={screens:[{id:'one',name:'Entry',platformId:'ios',designPhase:'Approved',
  actions:[{to:'two',label:'Open'},{to:'missing',label:'Help'}],operations:[{label:'Reset',kind:'local'}],
  views:[{id:'v1',device:'phone',theme:'dark',state:'Idle',design:'assets/a.png',actual:'assets/b.webp',comparison:{verified:false,state:'stale'}},
   {id:'v2',device:'tablet',theme:'light',state:'Error',actual:'https://outside.invalid/photo.png',design:'../x.png'}],
  options:[{id:'direction',image:'assets/c.png'}]},{id:'two',actions:[{label:'Back',to:'one'}]}],
  content:{assets:[{id:'a',media:'assets/d.png'},{id:'b',missing:true}]}}
 const design=workspaceData(freeze(m)).design
 const s=design.screens[0]
 assert.equal(s.preview,'assets/a.png')
 assert.equal(s.views[0].actual,'assets/b.webp')
 assert.equal(s.views[0].comparison.verified,false)
 assert.equal(s.views[1].actual,null)
 assert.equal(s.views[1].design,null)
 assert.equal(s.options[0].image,'assets/c.png')
 assert.deepEqual(s.devices,['phone','tablet'])
 assert.deepEqual(s.missingTargets,['missing'])
 assert.equal(s.operations.length,1)
 assert.equal(design.assets[0].preview,'assets/d.png')
 assert.equal(design.state,'partial')
 assert.equal(design.screens[1].actions[0].to,'one')
})

test('late registry, code graph and passport data replace pending state on the same model',()=>{
 const m={features:[{id:'f'}],content:{},studioDetails:{flow:'later',registry:'later',passports:'later'}}
 const initial=workspaceData(m)
 assert.equal(initial.features.availability.passports,'pending')
 assert.equal(initial.architecture.availability.flow,'pending')
 assert.equal(initial.architecture.availability.registry,'pending')
 const nodes=[{id:'op',kind:'api',label:'Submit'},{id:'db',kind:'table',label:'Events'}]
 m.content.flow=attachCode({nodes,edges:[{from:'op',to:'db',kind:'write',confidence:'candidate'}]},
  {nodes:[...nodes,{id:'fn',kind:'function',label:'Save'}],edges:[{from:'fn',to:'op',kind:'call',origin:'code'}],revision:'r2',limits:[]})
 m.content.registry={entries:[{id:'f',name:'Feature',type:'features'}],links:[{from:'op',to:'f',field:'featureIds'}],revision:'r1',previous:'r0'}
 m.content.passports={f:{scope:{targets:['t']},events:['event']}}
 m.targets=[{id:'t'}]
 const {architecture,features}=workspaceData(freeze(m))
 assert.equal(architecture.availability.flow,'ready')
 assert.equal(architecture.previousRevision,'r0')
 assert.equal(architecture.codeRevision,'r2')
 assert.deepEqual(features.items[0].targetIds,['t'])
 assert.deepEqual(architecture.edges.map(e=>[e.from,e.to]),[['fn','op'],['op','db'],['op','f']])
 assert.deepEqual(architecture.nodes.map(n=>n.id),['op','db','fn','f','t'])
 assert.equal(architecture.edges[1].confidence,'candidate')
})

test('partial and large graphs preserve every connected object and separate dangling references',()=>{
 const nodes=Array.from({length:2300},(_,i)=>({id:'u'+i,kind:'function',label:'function '+i}))
 const edges=nodes.map((n,i)=>({from:n.id,to:'u'+(i+1),kind:'call'}))
 const {architecture}=workspaceData({content:{flow:{nodes,edges,limits:['Partial inventory']}}})
 assert.equal(architecture.nodes.length,nodes.length)
 assert.equal(architecture.edges.length,nodes.length-1)
 assert.equal(architecture.unresolved[0].to,'u2300')
 assert.equal(architecture.state,'partial')
 assert.equal(architecture.checks,null)
 assert.equal(architecture.previousRevision,null)
})

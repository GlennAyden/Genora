import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'
import {attachCode} from './code-view.mjs'
import {graphIndex,neighborhood} from './workspace-architecture-graph.mjs'

const architecture=m=>workspaceData(m).architecture
const pair=e=>[e.from,e.to]

test('Architecture separates missing detail, deferred graphs, empty inventories and documented objects',()=>{
 assert.equal(architecture(null).availability.graph,'unavailable')
 const model={content:{},studioDetails:{flow:'later',registry:'later'}}
 assert.equal(architecture(model).availability.graph,'pending')
 model.content.flow={nodes:[],edges:[]}
 model.content.registry={entries:[],links:[]}
 assert.equal(architecture(model).availability.graph,'empty')
 model.docs=[{id:'guide',name:'Manual'}]
 const a=architecture(model)
 assert.deepEqual(a.nodes.map(n=>n.id),['guide'])
 assert.equal(a.availability.graph,'ready')
 assert.equal(a.checks,null)
 assert.equal(a.coverage,null)
 assert.equal(a.previousRevision,null)
 assert.equal(a.delta,null)
})

test('Architecture follows explicit legacy references for a shared non-HTTP operation without assuming a screen',()=>{
 const model={capabilities:['cli','job'],targets:[{id:'desktop',platform:'Linux'},{id:'terminal',platform:'Windows'}],
  features:[{id:'sync',name:'Sync'}],services:[{id:'worker',source:'lib/worker.py'}],
  implementations:['desktop','terminal'].map(platformId=>({id:'impl-'+platformId,platformId,featureId:'sync',
   serviceIds:['worker'],endpointIds:['batch']})),
  endpoints:[{id:'batch',kind:'job',trigger:'Timer',serviceId:'worker',executionPath:[
   {kind:'service',serviceId:'worker'},{kind:'query',entityId:'event'}]}],
  entities:[{id:'event',columns:[{name:'owner',type:'text',references:'accounts.id'}]},{id:'accounts'}],
  cases:[{id:'retry',targetId:'batch',targets:[{targetId:'terminal'}]}]}
 const original=JSON.stringify(model)
 const a=architecture(model)
 assert.equal(JSON.stringify(model),original)
 assert.equal(a.endpoints[0].trigger,'Timer')
 assert.equal(a.endpoints[0].method,undefined)
 assert.deepEqual(a.nodes.filter(n=>n.kind==='target').map(n=>n.id),['desktop','terminal'])
 assert.deepEqual(a.edges.filter(e=>e.from==='batch').map(pair),[['batch','worker'],['batch','event']])
 assert.deepEqual(a.edges.filter(e=>e.to==='worker').map(e=>e.from),['batch','impl-desktop','impl-terminal'])
 assert.deepEqual(a.edges.filter(e=>e.from==='retry').map(pair),[['retry','batch'],['retry','terminal']])
 assert.ok(a.edges.some(e=>e.from==='event'&&e.to==='accounts'&&e.kind==='foreignKey'))
 assert.ok(!a.edges.some(e=>e.from==='impl-desktop'&&e.to==='impl-terminal'))
 assert.deepEqual(a.unresolved,[])
})

test('Architecture keeps the flow outside the compact code scope and exposes its limits and directions',()=>{
 const nodes=Array.from({length:1600},(_,i)=>({id:'fn-'+i,kind:'function',label:'Handler '+i}))
 const edges=nodes.map((n,i)=>({from:n.id,to:'fn-'+(i+1),kind:'call',confidence:'candidate'}))
 edges[0].directed=false
 const flow=attachCode({nodes,edges,truncation:{nodes:{kept:1600,omittedAtLeast:3}},limits:['Scope reduced']},
  {nodes:nodes.slice(0,2),edges:[],revision:'code-2',limits:['Parser unavailable'],
   unresolved:[{from:'fn-0',reason:'dynamic call',candidateIds:['fn-1']}]})
 const a=architecture({content:{flow}})
 assert.equal(a.state,'partial')
 assert.equal(a.nodes.length,1600)
 assert.equal(a.edges.length,1599)
 assert.equal(a.edges.find(e=>e.from==='fn-0').directed,false)
 assert.deepEqual(a.unresolved.map(pair),[['fn-1599','fn-1600']])
 assert.deepEqual(a.unresolvedCode[0].candidateIds,['fn-1'])
 assert.equal(a.truncation.nodes.omittedAtLeast,3)
 assert.deepEqual(a.limits,['Scope reduced','Parser unavailable'])
 assert.equal(a.codeRevision,'code-2')
 assert.equal(a.revision,null)
})

test('Architecture excludes ambiguous owners even when a different projection has one row with that ID',()=>{
 const model={features:[{id:'F',name:'First'},{id:'F',name:'Second'}],
  content:{flow:{nodes:[{id:'D',kind:'service'}],edges:[]},
   registry:{entries:[{id:'F',type:'features'},{id:'D',type:'services'},{id:'D',type:'services'},{id:'op',type:'endpoints'}],
    links:['F','D','gone'].map(to=>({from:'op',to,field:'relatedIds'}))}}}
 const a=architecture(model)
 assert.equal(a.availability.registry,'partial')
 assert.deepEqual(a.nodes.map(n=>n.id),['op'])
 assert.deepEqual(a.edges,[])
 assert.deepEqual(a.duplicateIds.sort(),['D','F'])
 assert.deepEqual(a.unresolved.map(e=>e.reason),['ambiguous','ambiguous','missing'])
})

test('Architecture reports actual file scope and syntax coverage independently of the graph',()=>{
 const content={architecture:{importsChecked:0,entries:[{path:'missing.rs',found:false},{path:'worker.dart'}],
  skipped:['missing.rs','worker.dart'],languages:[{language:'Dart',skipped:1}]},
  syntaxCoverage:{eligible:1,inspected:1,unsupported:1,languages:[{name:'Dart',parser:'unavailable',parsed:0}]}}
 const a=architecture({content})
 assert.equal(a.checks.label,'Not assessed')
 assert.equal(a.checks.missing,1)
 assert.equal(a.checks.skipped,1)
 assert.equal(a.availability.checks,'partial')
 assert.equal(a.availability.coverage,'partial')
 assert.equal(a.coverage.languages[0].parser,'unavailable')
 content.architecture={importsChecked:1,issues:[{kind:'dependency',targetId:'module'}]}
 const b=architecture({content})
 assert.equal(b.availability.checks,'ready')
 assert.equal(b.checks.label,'Findings')
 assert.equal(b.issues[0].targetId,'module')
})

test('Architecture keeps only public metadata, compares known revisions and never substitutes a stale registry',()=>{
 const secret='private-marker'
 const model={services:[{id:'S',name:'Worker',source:'/checkout/'+secret}],
  entities:[{id:'E',columns:[{name:'id',type:'string',nullable:false,default:secret}]}],
  endpoints:[{id:'op',kind:'cli',operation:'run',executionPath:[{kind:'service',label:'Worker',raw:secret}]}],
  content:{revision:'now',flow:{nodes:[{id:'op',source:'src/main.kt'}],edges:[],
   paths:[{nodes:['op'],sites:[{ownerId:'op',line:1,log:secret}],raw:secret}]},
   registry:{revision:'now',previous:'old',entries:[{id:'op',type:'endpoints'}],links:[],
    delta:{changed:['op'],semantic:[{id:'op',field:'source',before:secret,after:'src/main.kt'}]}}}}
 const a=architecture(model)
 assert.ok(!JSON.stringify(a).includes(secret))
 assert.equal(a.previousRevision,'old')
 assert.deepEqual(a.delta.semantic,[{id:'op',field:'source'}])
 assert.equal(a.paths[0].sites[0].line,1)
 assert.equal(a.entities[0].columns[0].nullable,false)
 model.content.revision='later'
 model.content.registry.entries.push({id:'stale',type:'features'})
 const later=architecture(model)
 assert.equal(later.availability.registry,'partial')
 assert.equal(later.previousRevision,null)
 assert.equal(later.delta,null)
 assert.ok(!later.nodes.some(n=>n.id==='stale'))
})

test('Architecture restores explicit action and binding references missing from a legacy index once',()=>{
 const model={screens:[{id:'entry',actions:[{id:'submit',endpointId:'queue'}]}],
  bindings:[{id:'binding',screenId:'entry',actionId:'submit',endpointIds:['queue','unknown'],source:'src/send.kt'}],
  endpoints:[{id:'queue',kind:'event',trigger:'message',actionIds:['submit'],
   executionPath:[{kind:'service',label:'Store',serviceId:'store'}]}],
  services:[{id:'store'}],
  content:{registry:{entries:[{id:'binding',type:'bindings',source:'engineering.md',code:'src/send.kt'}],
   links:[{from:'entry',to:'submit',field:'actions'},{from:'binding',to:'submit',field:'actionId'},
    {from:'queue',to:'submit',field:'actionIds'}]}}}
 const before=structuredClone(model)
 const a=architecture(model)
 assert.deepEqual(model,before)
 assert.deepEqual(a.edges.filter(e=>e.to==='submit').map(pair),[['entry','submit'],['binding','submit'],['queue','submit']])
 assert.deepEqual(a.edges.filter(e=>e.to==='queue').map(pair),[['submit','queue'],['binding','queue']])
 assert.deepEqual(a.unresolved.map(pair),[['binding','unknown']])
 const binding=a.nodes.find(n=>n.id==='binding')
 assert.equal(binding.source,'engineering.md')
 assert.equal(binding.code,'src/send.kt')
 assert.equal(a.paths.length,1)
 assert.equal(a.paths[0].origin,'document')
 assert.equal(a.paths[0].executionPath,a.endpoints[0].executionPath)
 assert.equal(a.paths[0].nodes,undefined)
 assert.equal(a.availability.flow,'unavailable')
})

test('Architecture omits broken static paths rather than joining nonadjacent objects',()=>{
 const model={content:{flow:{nodes:[{id:'from'},{id:'to'}],edges:[],
  paths:[{nodes:['from','missing','to']},{nodes:['from','ambiguous','to']},{nodes:['from','to'],confidence:'candidate'}]},
  registry:{entries:[{id:'ambiguous'},{id:'ambiguous'}],links:[]}}}
 const a=architecture(model)
 assert.equal(a.availability.flow,'partial')
 assert.deepEqual(a.paths.map(p=>p.nodes),[['from','to']])
 assert.equal(a.paths[0].confidence,'candidate')
 assert.ok(a.limits.some(x=>x.endsWith('omitted: 2')))
 assert.equal(a.edges.length,0)
})

test('An API-only contract reaches its recorded table on the map without a screen or a platform',()=>{
 const endpoint={id:'API-list',name:'List items',kind:'api',path:'/items',method:'GET',
  serviceId:'SVC-list',entityIds:['TABLE-items'],featureIds:['FEAT-list'],
  request:'Optional page number',response:'List of visible items',errors:'400 for invalid pages',
  access:'Reader role',authentication:'Signed session',contract:'Paged result',version:'v2',
  executionPath:[{kind:'query',label:'Read visible items',entityId:'TABLE-items',action:'read'}]}
 const model={schemaVersion:1,id:'PRJ-list',capabilities:['api','database'],screens:[],
  features:[{id:'FEAT-list',name:'List items'}],endpoints:[endpoint],services:[{id:'SVC-list',name:'Catalog'}],
  entities:[{id:'TABLE-items',name:'Items'}],cases:[{id:'TC-list',name:'List items',kind:'api',
   criterionIds:[],targetId:endpoint.id,expected:'Only visible items',environments:['Fixture']}]}
 const data=workspaceData(model),index=graphIndex(data),node=index.nodes.get(endpoint.id)
 const view=neighborhood(index,node)
 assert.deepEqual(data.architecture.targets,[])
 assert.deepEqual(data.design.screens,[])
 assert.deepEqual(view.links.filter(e=>e.to==='TABLE-items').map(pair),[['API-list','TABLE-items']])
 assert.ok(view.links.some(e=>e.from==='TC-list'&&e.to===endpoint.id))
 assert.equal(data.architecture.paths[0].id,endpoint.id)
 assert.equal(data.architecture.paths[0].executionPath[0].entityId,'TABLE-items')
 for(const key of ['access','authentication','request','response','errors','contract','version'])
  assert.equal(node.record[key],endpoint[key])
 const privateFields={request:{body:'private-marker'},response:'{"value":"private-marker"}',
  authentication:'Authorization: private-marker',errors:'token=private-marker'}
 assert.ok(!JSON.stringify(architecture({...model,endpoints:[{...endpoint,...privateFields}]})).includes('private-marker'))
})

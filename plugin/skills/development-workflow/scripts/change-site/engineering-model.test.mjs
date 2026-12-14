import test from 'node:test'
import assert from 'node:assert/strict'
import {architectureStatus,engineeringModel} from './engineering-model.mjs'

const ids=items=>items.map(x=>x.id).sort()
function project(){
 const features=[{id:'loan',name:'Pinjam buku'},{id:'return',name:'Kembali'}]
 return {
  features,targets:[{id:'web'},{id:'android'}],
  screens:[
   {id:'catalog',platformId:'web',featureIds:['loan'],actions:[{id:'click',label:'Submit loan'}]},
   {id:'scan',platformId:'android',featureIds:['loan']},
   {id:'other',platformId:'web',featureIds:['return']}
  ],
  implementations:[
   {id:'W',featureId:'loan',platformId:'web',screenIds:['catalog'],endpointIds:['A'],serviceIds:['S']},
   {id:'M',featureId:'loan',platformId:'android',screenIds:['scan'],endpointIds:['A'],source:'Loans.kt'},
   {id:'O',featureId:'return',platformId:'web',screenIds:['other'],endpointIds:['B'],serviceIds:['S']}
  ],
  bindings:[{id:'bind',screenId:'catalog',actionId:'click'}],
  endpoints:[
   {id:'A',kind:'api',actionIds:['click'],featureIds:['loan'],serviceId:'S',entityIds:['D'],method:'POST',path:'/loans',errors:'409 Conflict',state:'Planned'},
   {id:'B',kind:'api',featureIds:['return'],serviceId:'S',entityIds:['D'],state:'Verified'},
   {id:'JOB-001',kind:'job',featureIds:['loan'],trigger:'Nightly'}
  ],
  services:[{id:'S',name:'Loan processor'}],entities:[{id:'D',name:'Transactions'}],
  content:{features,passports:{loan:{scope:{screens:['catalog','scan'],endpoints:['A','JOB-001']}}}}
 }
}

test('architecture with no checked files cannot imply a clean scan, even with other diagnostics',()=>{
 assert.deepEqual(architectureStatus(),{label:'Not assessed',checked:0,skipped:0,missing:0,issues:0})
 const a={entries:[{path:'a',found:false},{path:'a',found:false}],importsChecked:0,issues:[{kind:'missing'}]}
 assert.deepEqual(architectureStatus(a),{label:'Not assessed',checked:0,skipped:0,missing:1,issues:1})
})
test('architecture counts unique paths, including exclusions that only appear in language summaries',()=>{
 const data={entries:[{path:'a'},{path:'a'},{path:'b'},{path:'c',found:false}],importsChecked:1,languages:[{skipped:2}]}
 assert.deepEqual(architectureStatus(data),{label:'Partial',checked:1,skipped:1,missing:1,issues:0})
 assert.equal(architectureStatus({importsChecked:1,issues:[{kind:'boundary'}]}).label,'Findings')
 assert.equal(architectureStatus({importsChecked:1}).label,'No findings in checked files')
})
test('declared consumers, screen bindings and reverse data links remain distinct',()=>{
 const m=project(),before=structuredClone(m),model=engineeringModel(m)
 assert.equal(model.implementations[1],m.implementations[1])
 assert.deepEqual(ids(model.related('A').implementations),['M','W'])
 assert.deepEqual(ids(model.related('A').screens),['catalog'])
 assert.deepEqual(ids(model.related('A').bindings),['bind'])
 assert.deepEqual(ids(model.related('A').targets),['android','web'])
 assert.deepEqual(ids(model.related('scan').implementations),['M'])
 assert.deepEqual(model.related('scan').bindings,[])
 assert.deepEqual(ids(model.related('D').services),['S'])
 assert.deepEqual(ids(model.related('S').entities),['D'])
 assert.deepEqual(ids(model.related('D').endpoints),['A','B'])
 assert.deepEqual(m,before)
})
test('target, screen and feature filters cannot leak via a shared service or a shared endpoint',()=>{
 const m=project(),scope=engineeringModel(m,{feature:'loan',target:'android'})
 assert.deepEqual(ids(scope.implementations),['M'])
 assert.deepEqual(ids(scope.endpoints),['A'])
 assert.deepEqual(ids(scope.screens),['scan'])
 assert.deepEqual(scope.related('A').bindings,[])
 assert.deepEqual(ids(scope.related('S').endpoints),['A'])
 assert.deepEqual(ids(engineeringModel(m,{screen:'scan'}).services),['S'])
 for(const filters of [{feature:'unknown'},{screen:'unknown'},{target:'unknown'},{screen:'scan',target:'web'}]){
  assert.deepEqual(engineeringModel(m,filters).endpoints,[])
 }
})
test('operation search keeps feature, service, action, error, name and method matches, without sibling screens',()=>{
 const m=project(),select=q=>engineeringModel(m,{q})
 for(const q of ['409','post /loans','Submit loan'])assert.deepEqual(ids(select(q).endpoints),['A'])
 assert.deepEqual(ids(select('loan processor').endpoints),['A','B'])
 assert.deepEqual(ids(select('PINJAM BUKU').endpoints),['A','JOB-001'])
 assert.deepEqual(ids(select('JOB-001').endpoints),['JOB-001'])
 assert.deepEqual(select('JOB-001').screens,[])
 assert.deepEqual(select('JOB-001').services,[])
 assert.deepEqual(select('no matches').entities,[])
 const data=engineeringModel(m,{kind:'api',status:'Verified'})
 assert.deepEqual(ids(data.endpoints),['B'])
 assert.deepEqual(data.availableKinds,['api','job'])
 assert.deepEqual(data.availableStatuses,['Planned','Verified'])
})
test('legacy screens stay available without schema, generated registry, or inferred API mappings',()=>{
 const m={screens:[{id:'legacy',actions:[{to:'detail'}]},{id:'detail'}]}
 const before=structuredClone(m)
 assert.deepEqual(ids(engineeringModel(m,{screen:'legacy'}).screens),['legacy'])
 assert.deepEqual(engineeringModel(m).endpoints,[])
 assert.deepEqual(m,before)
})

test('a broad dependency passport does not replace declared implementation owners',()=>{
 const m=project()
 const scope=m.content.passports.loan.scope
 Object.assign(scope,{implementations:['W','M','O'],screens:[...scope.screens,'other'],endpoints:[...scope.endpoints,'B']})
 const model=engineeringModel(m,{feature:'loan'})
 assert.deepEqual(ids(model.implementations),['M','W'])
 assert.deepEqual(ids(model.screens),['catalog','scan'])
 assert.deepEqual(ids(model.endpoints),['A','JOB-001'])
 assert.deepEqual(ids(model.related('S').implementations),['W'])
 // Explicit references to a shared operation remain reachable.
 m.implementations[1].endpointIds.push('B')
 assert.deepEqual(ids(engineeringModel(m,{feature:'loan',target:'android'}).endpoints),['A','B'])
})
test('contract search indexes nested values, never schema keys',()=>{
 const m=project()
 m.endpoints[0].request={payload:['session number']}
 assert.deepEqual(ids(engineeringModel(m,{q:'session number'}).endpoints),['A'])
 for(const q of ['payload','featureIds','actionIds'])assert.deepEqual(engineeringModel(m,{q}).endpoints,[])
})

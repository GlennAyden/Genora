import test from 'node:test'
import assert from 'node:assert/strict'
import {impactDelta} from './scan-invalidation.mjs'

const entry='api/books.js',mid='services/books.js',leaf='store/books.js'
const apiTest='tests/api.test.js',helper='tests/helper.js',browser='web/books.spec.js',other='web/rooms.spec.js'
function fixture(){
 const hashes=Object.fromEntries([entry,mid,leaf,apiTest,helper,browser,other].map(p=>[p,'same']))
 const current={hashes,edges:[[entry,mid],[mid,leaf],[leaf,mid],[helper,entry],[apiTest,helper]]}
 const previous=structuredClone(current)
 const scan={features:[{id:'F',endpointIds:['E']},{id:'G',sources:['api/rooms.js']}],
  callGraph:{entries:[{id:'E',entry:entry+'#GET',reachable:[entry+'#GET',mid+'#fetch']}]},
  tests:[{path:apiTest},{path:browser,browserResponses:[{operationId:'E'}]},{path:other,featureIds:['G']}],
  cases:[{id:'TC1',targetId:'E',path:apiTest}],testMapping:[{featureId:'F',files:[browser],status:'recorded'}]}
 return {previous,current,scan}
}

test('same-size source edits traverse a cycle once, select consumers and recover test reasons',()=>{
 const data=fixture()
 data.current.hashes[leaf]='edit'
 const saved=structuredClone(data),r=impactDelta(data)
 assert.deepEqual(data,saved)
 assert.deepEqual(r.changed,[leaf])
 assert.deepEqual(r.affected,[entry,mid,leaf,helper,apiTest].sort())
 assert.deepEqual(r.operations,['E'])
 assert.deepEqual(r.features,['F'])
 assert.deepEqual(r.unmapped,[])
 assert.deepEqual(r.paths.find(p=>p.path===entry),{path:entry,via:mid,depth:2})
 assert.deepEqual(r.tests.map(p=>p.path),[apiTest,browser])
 assert.ok(r.tests[1].reasons.includes('Response for E'))
 assert.ok(r.tests[0].reasons.includes('Recorded target E'))
 assert.equal(r.execution,'not run')
})
test('deleted targets use previous edges, new dependencies use current edges and unknown owners remain visible',()=>{
 const data=fixture()
 delete data.current.hashes[leaf]
 data.current.hashes['new.js']='1'
 data.current.hashes['unmapped.js']='2'
 data.current.edges=[[entry,mid],[mid,'new.js']]
 const r=impactDelta(data)
 assert.deepEqual(r.added,['new.js','unmapped.js'])
 assert.deepEqual(r.removed,[leaf])
 assert.deepEqual(r.unmapped,['unmapped.js'])
 assert.ok(r.limits.length)
 assert.deepEqual(r.features,['F'])
 assert.ok(r.affected.includes(apiTest))
})
test('an unlinked file is not evidence that testing can be skipped, and private paths stay excluded',()=>{
 const r=impactDelta({previous:null,current:{hashes:{'old.js':'unknown','.env':'sensitive','credentials/db.js':'redact'},edges:[]}})
 assert.deepEqual(r.added,['old.js'])
 assert.deepEqual(r.unmapped,['old.js'])
 assert.deepEqual(r.tests,[])
 assert.ok(r.limits.some(l=>l.includes('Coverage remains unknown')))
 assert.doesNotMatch(JSON.stringify(r),/sensitive|redact|credentials|\.env/)
})
test('attribute exact call graph effects and source checks independently of import detection',()=>{
 const data=fixture()
 data.previous.edges=data.current.edges=[]
 data.current.hashes[mid]='new'
 data.scan.tests[0].sourceChecks=[{source:mid}]
 data.scan.relationships=[{kind:'endpoint',id:'E',confirmedFeatureIds:['H']}]
 const r=impactDelta(data)
 assert.deepEqual(r.affected,[mid])
 assert.deepEqual(r.operations,['E'])
 assert.deepEqual(r.features,['F','H'])
 assert.ok(r.tests[0].reasons.includes('References '+mid))
 assert.equal(r.tests.length,2)
})
test('unchanged inventories do not manufacture activity or claim execution',()=>{
 const r=impactDelta(fixture())
 for(const name of ['changed','added','removed','operations','features','tests','paths','affected'])assert.deepEqual(r[name],[])
 assert.equal(r.execution,'not run')
})

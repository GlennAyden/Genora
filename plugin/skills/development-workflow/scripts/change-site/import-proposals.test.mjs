import assert from 'node:assert/strict'
import test from 'node:test'
import {completeMetadata} from './import-proposals.mjs'
const setup=()=>({
 next:{features:[{id:'F'},{id:'G',docId:'manual'}],requirements:[{id:'R',featureId:'F'}],criteria:[{id:'C',requirementId:'R'}],
  bindings:[{id:'B',screenId:'S',source:'app/list.js'}],
  screens:[{id:'S',requirementIds:['R']},{id:'T',route:'/detail'}],
  endpoints:[{id:'E',criterionIds:['C']},{id:'A',featureIds:['G']}]},
 scan:{screens:[{route:'/detail',source:'app/details.js'}],relationships:[],operationConflicts:[],
  entityInventory:{components:[{id:'Button',screenIds:['S']}],entities:[{id:'Account',endpointIds:['E']}]},
  declarations:[{id:'E',status:'matched',source:'api/items.ts'}]}
})

test('stage unique recorded references and keep inferred entities out of the model',()=>{
 const {next,scan}=setup(),original=structuredClone(scan)
 const report=completeMetadata(next,scan,[{id:'F',docId:'doc',basis:'unique mention'}])
 assert.deepEqual(scan,original)
 assert.equal(next.features[0].docId,'doc')
 assert.equal(next.features[1].docId,'manual')
 assert.deepEqual(next.screens[0].featureIds,['F'])
 assert.equal(next.screens[0].source,'app/list.js')
 assert.deepEqual(next.endpoints[0].featureIds,['F'])
 assert.equal(next.endpoints[0].source,'api/items.ts')
 assert.equal(next.screens[1].source,undefined)
 assert.equal(next.screens[0].componentIds,undefined)
 assert.equal(next.endpoints[0].entityIds,undefined)
 assert.deepEqual(report.suggestions.filter(x=>x.disposition==='review').map(x=>x.field),['componentIds','source','entityIds'])
 const stable=structuredClone(next)
 completeMetadata(next,scan,[{id:'F',docId:'doc',basis:'unique mention'}])
 assert.deepEqual(next,stable)
})
test('a reverse action link can identify a screen, conflicting references or APIs cannot replace a decision',()=>{
 const {next,scan}=setup()
 next.screens[1].actions=[{id:'act'}]
 next.endpoints[1].actionIds=['act']
 next.screens[0].featureIds=['G']
 const a=completeMetadata(next,scan,[])
 assert.deepEqual(next.screens[1].featureIds,['G'])
 assert.deepEqual(next.screens[0].featureIds,['G'])
 assert.deepEqual(a.conflicts.map(c=>c.id),['S'])
 scan.operationConflicts.push({endpointId:'A'})
 delete next.screens[1].featureIds
 completeMetadata(next,scan,[])
 assert.equal(next.screens[1].featureIds,undefined)
})
test('duplicate route origins and stale review candidates never become authoritative',()=>{
 const {next,scan}=setup()
 scan.screens.push({route:'/detail',source:'other/details.js'})
 scan.relationships.push({kind:'endpoint',id:'E',featureIds:['G'],basis:'action'})
 scan.declarations[0].status='ambiguous'
 const report=completeMetadata(next,scan,[{id:'F',basis:'ambiguous',candidates:['a','b']}])
 assert.equal(next.endpoints[0].featureIds,undefined)
 assert.equal(next.endpoints[0].source,undefined)
 assert.equal(next.features[0].docId,undefined)
 assert.equal(next.screens[1].source,undefined)
 assert.ok(report.suggestions.some(p=>p.basis==='multiple sources'&&p.confidence==='low'))
 assert.ok(report.conflicts.some(p=>p.id==='E'))
})

test('references to shared operations and criteria are not conflicting assignments',()=>{
 const {next,scan}=setup()
 const [s,t]=next.screens
 s.featureIds=['F']
 s.actions=[{endpointId:'A'}]
 t.actions=[{endpointId:'A'},{endpointId:'E'}]
 next.endpoints[0].featureIds=['F','G']
 next.endpoints[1].criterionIds=['C']
 for(const row of [s,...next.endpoints])scan.relationships.push({id:row.id,featureIds:row.featureIds,basis:'recorded'})
 const report=completeMetadata(next,scan,[])
 assert.deepEqual(report.conflicts,[])
 assert.deepEqual(s.featureIds,['F'])
 assert.deepEqual(next.endpoints[1].featureIds,['G'])
 assert.equal(t.featureIds,undefined)
 assert.ok(report.suggestions.some(x=>x.field==='featureIds'&&x.id==='T'&&x.disposition==='review'))
})

test('recorded feature owners outrank legacy requirement labels and criteria, while competing decisions are retained',()=>{
 const {next,scan}=setup()
 const s=next.screens[0],e=next.endpoints[0]
 delete s.requirementIds
 s.requirement='R'
 for(const item of [s,e]){
  item.featureIds=['G']
  scan.relationships.push({id:item.id,featureIds:['G'],basis:'recorded'})
 }
 assert.deepEqual(completeMetadata(next,scan,[]).conflicts,[])
 scan.relationships[1].confirmedFeatureIds=['F']
 const {conflicts}=completeMetadata(next,scan,[])
 assert.deepEqual(conflicts,[{id:'E',field:'featureIds',basis:'competing decisions',alternatives:['F','G']}])
 assert.deepEqual(e.featureIds,['G'])
 assert.deepEqual(s.featureIds,['G'])
})

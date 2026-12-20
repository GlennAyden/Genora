import test from 'node:test'
import assert from 'node:assert/strict'
import {assetPolicy,splitDetails,neededDetails} from './performance-data.mjs'
test('keep the source intact and preserve small legacy exports',()=>{
 const old={content:{registry:{entries:[]}}}
 assert.equal(splitDetails(old),old)
 const model={content:{...old.content,passports:{a:'b'.repeat(50000)}}}
 const initial=splitDetails(model,()=> 'payload')
 assert.equal(initial.content.passports,undefined)
 assert.equal(model.content.passports.a.length,50000)
 assert.deepEqual(neededDetails('Overview'),[])
 for(const view of ['Sitemap','User flow','Wireflow'])assert.deepEqual(neededDetails(view),[])
 assert.deepEqual(neededDetails('search'),['registry'])
 assert.deepEqual(neededDetails('Kesehatan'),['registry'])
 assert.deepEqual(neededDetails('Validasi'),['registry','passports'])
})
test('only versioned code gets immutable caching',()=>{
 for(const path of ['studio.html','assets/documents.js','assets/detail-abc.json','assets/abc.png','assets/review.js'])assert.equal(assetPolicy(path),'no-store')
 assert.match(assetPolicy('assets/canvas-ACBX24JD.js'),/immutable/)
 assert.match(assetPolicy('assets/studio.css'),/no-cache/)
})

import {registerSnapshot,neighbors} from './snapshot-index.mjs'
import {directResult} from './navigation.mjs'
import {registryModel} from './registry-model.mjs'
test('indexes follow loaded snapshots and preserve first matching ID',()=>{
 const registry={entries:[{id:'A',type:'screens'},{id:'a',type:'screens'}],links:[{from:'a',to:'A'}],revision:1}
 const m={content:{registry}}
 assert.notEqual(neighbors(m),neighbors(m))
 registerSnapshot(m)
 assert.equal(registryModel(m).incoming,neighbors(m).incoming)
 assert.equal(neighbors(m).incoming.get('A').length,1)
 assert.match(directResult(m,'a').href,/screen=a$/)
 const first=neighbors(m)
 registry.revision++;registry.entries.pop()
 assert.notEqual(first,neighbors(m))
 assert.match(directResult(m,'a').href,/screen=A$/)
 registry.entries=[]
 assert.equal(directResult(m,'a'),null)
})

import {graphLayout} from './graph-layout.mjs'
import {budget} from './performance-budget.mjs'
test('keep graph order, dimensions, isolated nodes and cyclic links',()=>{
 const ids=['A','B','C']
 const edges=[{from:'A',to:'B'},{from:'B',to:'A'}]
 const settings={width:210,height:84,nodesep:22}
 const positions=graphLayout(ids,edges,settings)
 assert.deepEqual([...positions.keys()],ids)
 assert.deepEqual(positions,graphLayout(ids,edges.map(x=>({source:x.from,target:x.to})),settings))
 for(const {x,y} of positions.values())assert.ok(Number.isFinite(x+y))
 assert.ok(positions.get('B').x>positions.get('A').x)
})
test('budgets warn only after two comparable median regressions over twenty percent',()=>{
 const batch=(n,profile='desktop')=>({profile,samples:{time:[n,600,n-1]}})
 const status=(a,b)=>budget(batch(100),a,b)[0].status
 assert.equal(status(batch(121),batch(122)),'warning')
 assert.equal(status(batch(120),batch(121)),'watch')
 assert.equal(status(batch(130),batch(120)),'ok')
 assert.equal(status(batch(150,'mobile'),batch(150)),'insufficient')
 assert.equal(status(batch(150),{profile:'desktop',samples:{time:[151]}}),'insufficient')
})

test('partial registries retain both links without manufacturing records',()=>{
 const m=registerSnapshot({content:{registry:{links:[{from:'file',to:'feat'},{from:'feat',to:'service'}]}}})
 const rows=neighbors(m)
 assert.equal(rows.incoming.get('feat')[0].from,'file')
 assert.equal(rows.outgoing.get('feat')[0].to,'service')
 assert.equal(rows.index.size,0)
 const registry=registryModel(m)
 assert.equal(registry.issues.length,2)
 assert.equal(registry.available,false)
})

import {readDetail} from './performance-data.mjs'
import {createHash} from 'node:crypto'
test('lazy Studio details must match the content hash of the loaded generation',async()=>{
 const text='{"id":"one"}',path='assets/detail-'+createHash('sha256').update(text).digest('hex')+'.json'
 assert.deepEqual(await readDetail(path,new Response(text)),{id:'one'})
 await assert.rejects(()=>readDetail(path,new Response('{"id":"two"}')),/revision mismatch/)
})

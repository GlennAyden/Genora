import assert from 'node:assert/strict'
import test from 'node:test'
import {accessFields,selectedOperation,serviceMap} from './workspace-architecture-service.mjs'

test('Architecture selects a scoped operation without silently borrowing access from a sibling',()=>{
 const read={id:'read',access:'Readers',authentication:'Service account'}
 const write={id:'save',executionPath:[{kind:'middleware',label:'Validate payload'}]}
 assert.equal(selectedOperation([read,write],'service'),null)
 assert.equal(selectedOperation([read,write],'save'),write)
 assert.equal(selectedOperation([read,read],'read'),null)
 assert.equal(selectedOperation([{...read,ambiguous:true}],'read'),null)
 assert.equal(selectedOperation([{...read,ambiguous:true},write],'read'),null)
 assert.deepEqual(accessFields(write),{})
 assert.deepEqual(accessFields(read),{access:'Readers',authentication:'Service account'})
 assert.deepEqual(accessFields({...read,ambiguous:true}),{})
})
test('Architecture service map links only recorded roles and keeps access metadata separate from project objects',()=>{
 const api={id:'stock',method:'GET',path:'/stock',access:'Readers'}
 const service={id:'service',title:'Catalog'},table={id:'table',title:'Inventory'}
 const nodes=new Map([['stock',api],['access:stock',{}]])
 const view=serviceMap(api,{nodes},[],service,[table])
 assert.deepEqual(view.objects.map(t=>t.slot),[0,2,3,4])
 assert.equal(view.objects[1].annotation,true)
 assert.equal(nodes.has(view.objects[1].id),false)
 assert.equal(view.links.length,3)
 assert.equal(nodes.size,2)
 assert.equal(serviceMap(null,{nodes},[],null,[]),null)
})

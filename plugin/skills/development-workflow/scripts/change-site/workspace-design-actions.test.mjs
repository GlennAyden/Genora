import test from 'node:test'
import assert from 'node:assert/strict'
import {assetsFirst,requirementLink} from './workspace-design-model.mjs'
import {readRoute} from './workspace-route.mjs'

test('Design recognizes an API without a gallery while keeping mixed and unresolved projects distinct',()=>{
 const assets=(capabilities,screens=[],hasUI=null)=>assetsFirst({project:{capabilities},design:{screens,hasUI}})
 assert.equal(assets(['api','database']),true)
 assert.equal(assets(['api','web']),false)
 assert.equal(assets(['api'],[{id:'home'}]),false)
 assert.equal(assets([],[],false),true)
 assert.equal(assets([]),false)
})

test('Design routes an unassigned screen only to one unambiguous requirement',()=>{
 const choose=(ids,ambiguous=false)=>readRoute(requirementLink({requirementIds:ids},{
  criteria:[],requirements:[{id:'R1',ambiguous},{id:'R2'}]
 })).item
 assert.equal(choose(['R1']),'R1')
 assert.equal(choose(['R1'],true),null)
 assert.equal(choose(['R1','R2']),null)
 assert.equal(choose(['missing']),null)
})

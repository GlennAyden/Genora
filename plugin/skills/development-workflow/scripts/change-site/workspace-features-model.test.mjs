import test from 'node:test'
import assert from 'node:assert/strict'
import {featureList,filters,initial,readFilters,route} from './workspace-features-model.mjs'

test('Features keeps all list dimensions across nested Passport navigation and rejects invalid offsets',()=>{
 const query={...initial,role:'role + 1',q:'C++',stage:'Planned',platform:'CLI',sort:'requirements',group:'stage',filter:'No tests',offset:25}
 const params=new URLSearchParams(route(query,'Passport','feat#1','Engineering'))
 assert.equal(params.get('section'),'Engineering')
 assert.equal(params.get('item'),'feat#1')
 assert.deepEqual(readFilters(params),query)
 assert.equal(readFilters(new URLSearchParams('ft_offset=Infinity')).offset,0)
})
test('Features ranks linked requirements inside a role, preserves the source and keeps blocked status separate',()=>{
 const f={id:'F1',roleIds:['reader'],requirementIds:[],targetIds:['app'],status:'Blocked',verification:'Verified'}
 const g={...f,id:'F2',requirementIds:['R1','R2']}
 const other={...f,id:'F3',roleIds:['other']}
 const items=Object.freeze([f,other,g])
 assert.deepEqual(featureList(items,{...initial,role:'reader',sort:'requirements'}),[g,f])
 assert.equal(filters.Verified(f),false)
 assert.deepEqual(items,[f,other,g])
})

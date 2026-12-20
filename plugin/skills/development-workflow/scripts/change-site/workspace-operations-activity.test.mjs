import test from 'node:test'
import assert from 'node:assert/strict'
import {index,operationHref,recoveryScope} from './workspace-operations-scope.mjs'

test('Activity opens the recorded environment rather than a stale service filter',()=>{
 const issue={id:'i',incident:true,environmentId:'device'}
 const ctx={path:(tab,section,id,scope)=>({tab,section,id,scope}),state:{},records:index([issue,{id:'audit'}])}
 const route=operationHref(ctx,issue)
 assert.equal(route.scope.op_env,'device')
 assert.equal(route.tab,'Incidents')
 assert.equal(operationHref(ctx,{id:'audit',kind:'control'}).tab,'Security')
 assert.equal(operationHref(ctx,{id:'unavailable'}),null)
})

test('Operations never silently links an incident to a mismatched build or revision',()=>{
 const env={id:'staging',name:'Staging',platformId:'web'}
 const release={id:'rel',environment:'Staging',platformId:'web',build:'web-2',revision:'rev2'}
 const ctx={env:index([env]),d:{environments:[env]},data:{releases:{items:[release]}},state:{}}
 const incident={environmentId:env.id,releaseIds:[release.id],revision:'rev2',build:'web-2'}
 assert.equal(recoveryScope(ctx,incident).selected,release)
 for(const conflicting of [{build:'web-1'},{revision:'rev1'}]){
  const resolution=recoveryScope(ctx,{...incident,...conflicting})
  assert.equal(resolution.selected,null)
  assert.deepEqual(resolution.linked,[])
 }
})

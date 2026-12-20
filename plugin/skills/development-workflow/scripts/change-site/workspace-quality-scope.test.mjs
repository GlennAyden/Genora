import test from 'node:test'
import assert from 'node:assert/strict'
import {caseContext} from './workspace-quality-scope.mjs'

const desktop={caseId:'save',platformId:'web',environment:'test',device:'Desktop',revision:'rev-2'}
const mobile={...desktop,device:'Phone'}
const webRun={...desktop,id:'browser',result:'passed',evidenceIds:['shot']}
const runtime={...desktop,runId:webRun.id,evidenceIds:['shot','log']}
const missing={...mobile,result:'untested',runId:null,evidenceIds:[]}
const q={cases:[{id:'save',evidenceIds:['shot']}],runs:[webRun],results:[runtime,missing]}

test('Quality does not carry evidence across targets with missing or conflicting runs',()=>{
 for(const extra of [{},{conflictingRunId:'browser',missingRun:true},{runId:'browser',evidenceIds:['shot']}]){
  const selected={...missing,...extra}
  const ctx=caseContext({...q,results:[runtime,selected]},'save',{},selected)
  assert.deepEqual(ctx.evidenceIds,[])
  assert.deepEqual(ctx.history,[])
 }
 assert.deepEqual(caseContext(q,'save',{device:'Phone'}).evidenceIds,[])
 assert.deepEqual(caseContext(q,'save',{env:'other'}).evidenceIds,[])
 assert.deepEqual(caseContext(q,'save',{revision:'rev-1'}).evidenceIds,[])
})
test('Quality keeps exact result evidence and explicit history separate from case totals',()=>{
 assert.deepEqual(caseContext(q,'save',{},runtime).evidenceIds,['shot','log'])
 assert.deepEqual(caseContext(q,'save',{},null,'browser').evidenceIds,['shot'])
 assert.deepEqual(caseContext(q,'save').evidenceIds,[])
 assert.deepEqual(caseContext(q,'save',{},null,'older').evidenceIds,[])
})

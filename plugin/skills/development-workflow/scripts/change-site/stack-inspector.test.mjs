import test from 'node:test'
import assert from 'node:assert/strict'
import {columnUse,inspectStep} from './stack-inspector.mjs'

const entity={id:'DB',name:'orders'}
const query={kind:'query',action:'read',entityId:'DB'}
const op={id:'API',executionPath:[query,{kind:'transform',to:'orders.user_id'}]}
const model={endpoints:[op],related:()=>({endpoints:[op]})}

test('step evidence is scoped by operation, query target and action, or HTTP direction',()=>{
 const base={operationId:'API',action:'read',entityId:'DB',columns:['id'],confidence:'observed',path:'query.sql',line:7}
 const contracts={
  storage:[base,{...base,entityId:'OTHER'},{...base,operationId:'HIDDEN'},{...base,action:'delete'},{...base,confidence:'recorded'}],
  http:[{role:'client',operationId:'API',path:'form.ts'},{role:'handler',operationId:'API',path:'route.ts'}],
  findings:[{ids:['API'],code:'conflict'},{ids:['HIDDEN'],code:'unrelated'}]
 }
 const result=inspectStep(op,query,contracts)
 assert.deepEqual(result.observed.map(x=>x.source),['query.sql:7'])
 assert.equal(result.findings.length,1)
 assert.deepEqual(inspectStep(op,{kind:'request'},contracts).observed.map(x=>x.source),['form.ts'])
 assert.deepEqual(inspectStep(op,{kind:'handler'},contracts).observed.map(x=>x.source),['route.ts'])
 assert.deepEqual(inspectStep(op,{kind:'middleware'},contracts).observed,[])
})
test('a table relationship alone cannot prove an operation uses a specific column',()=>{
 const usage=field=>columnUse(model,entity,field).uses[0]
 assert.equal(usage('id').status,'Column use unconfirmed')
 assert.equal(usage('id').step,1)
 assert.equal(usage('user_id').status,'Documented mapping')
 assert.equal(usage('user_id').step,2)
 const observed={entityId:'DB',operationId:'API',columns:['id'],confidence:'observed'}
 const sampled=columnUse(model,entity,'id',{storage:[observed,{...observed,operationId:'HIDDEN'}]})
 assert.equal(sampled.uses.length,1)
 assert.equal(sampled.uses[0].status,'Observed in source')
 assert.equal(columnUse(model,entity,'id',{storage:[{...observed,confidence:'candidate'}]}).uses[0].status,'Candidate in source')
 assert.equal(columnUse(model,entity,'key',{storage:[observed]}).uses[0].status,'Column use unconfirmed')
})

test('a document-relative request retains candidate confidence in the operation inspector',()=>{
 const result=inspectStep(op,{kind:'request'},{http:[{operationId:op.id,role:'client',path:'src/app.ts',confidence:'candidate'}]})
 assert.equal(result.observed[0].confidence,'candidate')
})

test('a response candidate preserves the call and helper locations without promoting its status',()=>{
 const http=[{operationId:'API',role:'handler',path:'route.ts',line:8,status:201,confidence:'candidate',
  helperPath:'reply.ts',helperLine:3,outcome:'success response'}]
 const {observed:[row]}=inspectStep(op,{kind:'response'},{http})
 assert.equal(row.confidence,'candidate')
 assert.equal(row.source,'route.ts:8')
 assert.equal(row.helper,'reply.ts:3')
 assert.match(row.label,/HTTP 201/)
})

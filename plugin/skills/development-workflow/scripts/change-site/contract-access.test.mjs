import test from 'node:test'
import assert from 'node:assert/strict'
import {syntaxProgram} from './syntax-program.mjs'
import {contractObservations} from './contract-observations.mjs'
import {policyContracts} from './contract-policies.mjs'

const source='snapshot/src/app/api/items/[sku]/route.ts'
const operation=(id,method,access,path='/api/items/[sku]')=>({id,method,access,path,source,kind:'api',handler:'businessOperation'})
function inspect(code,endpoints,extra={}){
 const context=syntaxProgram(new Map(Object.entries({[source]:code,...extra})))
 const findings=[],limits=[]
 const observations=contractObservations(context)
 const {access}=policyContracts({model:{endpoints},scan:{},context,observations,
  emit:r=>findings.push(r),limit:s=>limits.push(s)})
 return {access,findings,limits}
}

test('generic guarded route callbacks carry method-scoped policy hints for each documented action',()=>{
 const result=inspect([
  "import {withApiGuard as wrap} from './guard'",
  'export const GET=wrap<{sku:string}>(async ({params})=>list(params),{',
  " requireAuth:true,requireAdmin:true, rateLimit:{namespace:'DO_NOT_EXPOSE'}",
  '})',
  'export const PATCH=wrap<{sku:string}>(async ({params})=>edit(params),{',
  ' requireSuperAdmin:true',
  '})'
 ].join('\n'),[
  operation('LIST','GET','Admin'),
  operation('EDIT','PATCH','Super Admin','/api/items/{sku}'),
  operation('MOVE','PATCH','super_admin','/api/items/:sku')
 ])
 assert.deepEqual(result.access.map(r=>[r.ids[0],r.expected,r.observed,r.line,r.confidence]),[
  ['LIST','authorization','authorization',3,'candidate'],
  ['EDIT','authorization','authorization',6,'candidate'],
  ['MOVE','authorization','authorization',6,'candidate']
 ])
 assert.deepEqual(result.access[0].hints.map(h=>h.category),['authentication','authorization'])
 assert.equal(result.access[2].hints[0].role,'super-admin')
 assert.equal(result.findings.length,0)
 assert.doesNotMatch(JSON.stringify(result),/DO_NOT_EXPOSE|rateLimit|businessOperation|requireAdmin|verified/i)
})

test('false, nested and ambiguous flags cannot confer a role on sibling handlers',()=>{
 const result=inspect([
  "import {withApiGuard} from './guard'",
  'export const GET=withApiGuard(async()=>ok(),{requireAdmin:false})',
  'export const PUT=withApiGuard(async()=>ok(),{options:{requireAdmin:true}})',
  'export const PATCH=withApiGuard(async()=>ok(),{requireAdmin:true,...opts})',
  'export const DELETE=withApiGuard(async()=>ok(),{requireAdmin:flag})',
  'export const POST=withApiGuard(async()=>ok(),{requireAdmin:true,requireAdmin:false})'
 ].join('\n'),['GET','PUT','PATCH','DELETE','POST'].map(method=>operation(method,method,'Admin')))
 assert.deepEqual(result.access.map(x=>x.observed),['not observed','not observed','unresolved','unresolved','unresolved'])
 assert.ok(result.access.every(x=>x.hints.length===0))
 assert.equal(result.findings.length,5)
})

test('role mismatch, wrong route and source conflicts remain reviewable without granting authorization',()=>{
 const result=inspect([
  "import {withApiGuard} from './guard'",
  'function businessOperation(){requireSuperAdmin()}',
  'export const GET=withApiGuard(async()=>ok(),{requireAdmin:true})'
 ].join('\n'),[
  operation('READ','GET','Super Admin'),
  operation('WRONG','GET','Admin','/api/items/export'),
  {...operation('MISSING','GET','Admin'),source:'backup/src/app/api/items/[sku]/route.ts'},
  operation('POST','POST','Admin')
 ])
 assert.equal(result.access[0].observed,'authorization')
 assert.deepEqual(result.findings.map(x=>[x.expected,x.observed]),[
  ['super-admin','admin'],['authorization','unresolved'],['authorization','unresolved'],['authorization','unresolved']
 ])
 assert.ok(result.findings.every(x=>x.level==='review'))
})

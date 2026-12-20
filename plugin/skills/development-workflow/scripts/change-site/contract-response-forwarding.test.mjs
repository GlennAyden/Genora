import test from 'node:test'
import assert from 'node:assert/strict'
import {syntaxProgram} from './syntax-program.mjs'
import {contracts} from './contract-checks.mjs'

const helpers=[
 "import { NextResponse as Reply } from 'next/server'",
 'export function save<T>(data:T, init?:ResponseInit){',
 ' return Reply.json({success:true,data},{status:201,...init})',
 '}',
 'export function result<T>(data:T, init?:ResponseInit){',
 ' return Reply.json({success:true,data},init)',
 '}',
 'export function issue(message:string){return Reply.json({error:message},{status:400})}',
 "export function created(data:unknown){return {success:true,data}}",
 'export function branched(data:unknown){if(active)return Reply.json({data}); return Reply.json({error:true},{status:404})}'
].join('\n')
const path='app/api/items/route.ts',helperPath='lib/http.ts'
const preamble=[
 "import {withApiGuard as guard} from './middleware'",
 "import {save as forward,result,issue,created,branched} from '@lib/http'"
]
function inspect(lines,{source=helpers,methods=['POST'],endpoints}={}){
 const files=new Map([[path,[...preamble,...lines].join('\n')]])
 if(source)files.set(helperPath,source)
 const context=syntaxProgram(files,(from,specifier)=>specifier==='@lib/http'?helperPath:undefined)
 const model={endpoints:endpoints||methods.map(method=>({id:method,method,path:'/api/items',kind:'api',source:path,
  access:'admin',response:'success:string, other:number'}))}
 const result=contracts({model,scan:{},context})
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_VALUE|PRIVATE_MESSAGE/)
 return result
}

test('guarded callbacks return distinct helper candidates with call and definition locations',()=>{
 const result=inspect([
  'export const POST=guard(async (input)=>{',
  ' if(!input.valid) throw Error("PRIVATE_MESSAGE")',
  ' return forward(await store(input))',
  '},{requireAdmin:true})',
  'export const PUT=guard<{id:string}>(async (input)=>result(await update(input)),{requireAdmin:true})'
 ],{methods:['POST','PUT']})
 assert.deepEqual(result.http.map(h=>[h.operationId,h.status,h.path,h.line,h.helperPath,h.helperLine]),[
  ['POST',201,path,5,helperPath,3],['PUT',200,path,7,helperPath,6]
 ])
 assert.ok(result.http.every(h=>h.confidence==='candidate'&&h.outcome==='success response'&&h.responseShape))
 assert.deepEqual(result.http[0].responseFields,{success:'boolean',data:'unknown'})
 assert.equal(result.counts.successShapes,0)
 assert.equal(result.counts.candidateShapes,2)
 assert.ok(result.access.every(h=>h.observed==='authorization'))
 assert.deepEqual(result.findings,[])
})

test('forwarded init spreads honor explicit overrides, unknown status and separate error returns',()=>{
 const result=inspect([
  'export const POST=guard(async (input)=>{',
  ' if(!input.valid) return issue("PRIVATE_MESSAGE")',
  ' return forward("PRIVATE_VALUE",{status:202})',
  '},{requireAdmin:true})',
  'export const PUT=guard(async (input)=>forward(input,options),{requireAdmin:true})',
  'export const PATCH=guard(async (input)=>result(input,{status:403}),{requireAdmin:true})'
 ],{methods:['POST','PUT','PATCH']})
 assert.deepEqual(result.http.map(h=>[h.status,h.outcome]),[
  [400,'error response'],[202,'success response'],[undefined,'unknown status'],[403,'error response']
 ])
 assert.deepEqual(result.http[1].responseFields,{success:'boolean',data:'string'})
 assert.equal(result.counts.successShapes,0)
 assert.equal(result.counts.candidateShapes,1)
 assert.equal(result.counts.conflicts,0)
})

test('discarded, shadowed, unresolved, non-JSON and multi-return helpers cannot supply response evidence',()=>{
 const methods=['POST','GET','PUT','DELETE','PATCH']
 const result=inspect([
  'export const POST=guard(async x=>{forward(x)},{requireAdmin:true})',
  'export const GET=guard(async x=>queue(()=>result(x)),{requireAdmin:true})',
  'export const PUT=guard(async forward=>forward(3),{requireAdmin:true})',
  'export const DELETE=guard(async x=>created(x),{requireAdmin:true})',
  'export const PATCH=guard(async x=>branched(x),{requireAdmin:true})'
 ],{methods})
 assert.deepEqual(result.http,[])
 assert.equal(result.counts.candidateShapes,0)
 assert.equal(inspect(['export const POST=guard(async x=>forward(x),{requireAdmin:true})'],{source:null}).http.length,0)
})

test('ambiguous action selectors do not inherit a candidate from their shared handler',()=>{
 const endpoints=['FIRST','SECOND'].map(id=>({id,kind:'api',method:'POST',source:path,path:'/api/items'}))
 const result=inspect(['export const POST=guard(async x=>forward(x),{requireAdmin:true})'],{endpoints})
 assert.equal(result.counts.candidateShapes,0)
 assert.equal(result.http.length,0)
 assert.ok(result.limits.some(x=>x.includes('no unique matching operation')))
})

test('same-line branches retain coordinates, status, fields and an explicit unknown for dynamic JSON',()=>{
 const source=[
  "export function POST(req){",
  " if(req.invalid)return Response.json({error:'PRIVATE_DENIAL'},{status:400})",
  " return req.ok?Response.json({saved:true}):Response.json(runtime(),{status:500})",
  "}"
 ].join('\n')
 const context=syntaxProgram(new Map([[path,source]]))
 const report=contracts({context,scan:{},model:{endpoints:[{id:'POST',source:path,method:'POST',path:'/api/items'}]}})
 const rows=report.http.filter(h=>h.role==='handler')
 assert.deepEqual(rows.map(h=>[h.status,h.line,h.conditions.at(-1).arm]),[[400,2,'then'],[200,3,'then'],[500,3,'else']])
 assert.deepEqual(rows[1].responseFields,{saved:'boolean'})
 assert.equal(rows[1].statusBasis,'default')
 assert.ok(rows[2].shapeUnknown&&!rows[2].responseFields&&rows[2].column>rows[1].column)
 assert.doesNotMatch(JSON.stringify(rows),/PRIVATE_DENIAL/)
})

test('ternary helper outputs keep both branches without promoting a JSON predicate',()=>{
 const result=inspect(["export function POST(req){return Response.json({ignored:true})?forward(req):issue('x')}"])
 const replies=result.http.filter(h=>h.responseShape)
 assert.deepEqual(replies.map(r=>[r.status,r.conditions.at(-1).arm,r.confidence]),[[201,'then','candidate'],[400,'else','candidate']])
 assert.ok(replies[0].column<replies[1].column)
 assert.ok(!JSON.stringify(result.http).includes('ignored'))
})

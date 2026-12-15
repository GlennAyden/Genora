import test from 'node:test'
import assert from 'node:assert/strict'
import {syntaxProgram} from './syntax-program.mjs'
import {contractObservations} from './contract-observations.mjs'

const inspect=files=>contractObservations(syntaxProgram(new Map(Object.entries(files))))

test('request shapes, typed JSON usage and environment keys stay scoped to their actual call',()=>{
 const report=inspect({'client.ts':`export async function order(){
 const resource='/api/orders'
 const response=await fetch(resource+'?key=PRIVATE_QUERY#PRIVATE_FRAGMENT',{method:'post',
  body:JSON.stringify({count:1,note:'PRIVATE_VALUE',visible:true,flags:[],meta:{},owner:null})})
 const data:{accepted:boolean}=await response.json()
 if(data.accepted) return process.env.ORDER_MODE
}
export async function summary(){
 const {total:n}=await (await fetch('/api/summary#PRIVATE_FRAGMENT')).json()
 return [n,import.meta.env.PUBLIC_MODE]
}`})
 assert.deepEqual(report.requests.map(x=>[x.route,x.method]),[['/api/orders','POST'],['/api/summary','GET']])
 assert.deepEqual(report.requests[0].fields,{count:'number',note:'string',visible:'boolean',flags:'array',meta:'object',owner:'null'})
 assert.deepEqual(report.requests[0].reads,{accepted:'boolean'})
 assert.deepEqual(report.requests[1].reads,{total:'unknown'})
 assert.deepEqual(report.environment.map(x=>[x.key,x.origin]),[['ORDER_MODE','process.env'],['PUBLIC_MODE','import.meta.env']])
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|JSON.stringify/)
})

test('different Express responses retain their own statuses and registration coordinates',()=>{
 const code=`function create(req,res){
 const {name}=req.body
 if(!name)return res.status(400).json({error:'PRIVATE_DETAIL'})
 return res.status(201).json({ok:true})
}
router.post('/api/items',auth,create)
app.get('/api/items',(req,res)=>res.json({items:[]}))`
 const {handlers}=inspect({'routes.js':code})
 const created=handlers.filter(x=>x.method==='POST')
 assert.equal(created.length,2)
 assert.deepEqual(created.map(x=>[x.status,x.response]),[[400,{error:'string'}],[201,{ok:'boolean'}]])
 assert.deepEqual(created[0].request,{name:'unknown'})
 assert.equal(created[0].handlerStart,0)
 assert.equal(created[0].registerStart,code.indexOf('router.post'))
 assert.equal(created[0].line,6)
 assert.equal(created[0].responseLine,3)
 assert.deepEqual(handlers.find(x=>x.method==='GET').response,{items:'array'})
 assert.doesNotMatch(JSON.stringify(handlers),/PRIVATE_DETAIL/)
})

test('Next route functions distinguish returned JSON, read fields and dynamic segments',()=>{
 const {handlers}=inspect({'src/app/api/items/[id]/route.ts':`import {NextResponse as Reply} from 'next/server'
export async function PATCH(req:Request){
 const input:{count:number}=await req.json()
 Response.json({unused:true})
 if(input.count<1)return Reply.json({error:true},{status:422})
 return Response.json({count:input.count})
}
export const GET=()=>Response.json({success:true})`})
 assert.equal(handlers.length,3)
 assert.ok(handlers.every(h=>h.route==='/api/items/:id'))
 const patch=handlers.filter(h=>h.method==='PATCH')
 assert.equal(patch[0].status,422)
 assert.deepEqual(patch[1].response,{count:'number'})
 assert.deepEqual(patch[1].request,{count:'number'})
 assert.deepEqual(handlers.find(h=>h.method==='GET').response,{success:'boolean'})
})

test('numeric path segments are comparable without retaining the identifier or query',()=>{
 const report=inspect({'page.ts':"fetch('/api/orders/987654321?account=PRIVATE_ID')"})
 assert.equal(report.requests[0].route,'/api/orders/:id')
 assert.doesNotMatch(JSON.stringify(report),/987654321|PRIVATE_ID/)
})

test('unknown methods, dynamic fields, shadowed APIs and non-local origins cannot prove a contract',()=>{
 const report=inspect({'api.ts':`export function demo(fetch,process){
 fetch('/api/shadowed');return process.env.SHADOWED
}
fetch('https://PRIVATE_HOST/test')
fetch('//PRIVATE_HOST/test')
fetch('/api/users/'+id)
fetch('/api/uncertain',{method:flag?'POST':'PUT'})
fetch('/api/payload',{method:'POST',body:JSON.stringify({...dynamic,ok:true})})
process.env[dynamic]
router.post(path, (req,res)=>res.json({privateField:'PRIVATE_VALUE'}))`})
 assert.deepEqual(report.environment,[])
 assert.equal(report.requests.length,1)
 assert.equal(report.requests[0].route,'/api/payload')
 assert.equal(report.requests[0].fields,undefined)
 assert.deepEqual(report.handlers,[])
 assert.ok(report.limits.length)
 assert.doesNotMatch(JSON.stringify(report),/SHADOWED|PRIVATE_HOST|PRIVATE_VALUE|privateField/)
})

test('dynamic statuses, option aliases, and a previous response status never imply default success',()=>{
 const result=inspect({'app/a/route.ts':`
 export function GET(req){
  const options={status:403}
  if(req.closed)return Response.json({closed:true},options)
  if(req.denied)return Response.json({closed:true},{status:req.invalid?400:403})
  const status=401
  if(!req.session)return Response.json({closed:true},{status})
  return Response.json({ok:true})
 }`,
 'routes.ts':`
 router.post('/save',(req,res)=>{
  if(req.choice) return res.status(req.status).json({error:'DO_NOT_ECHO'})
  res.status(422)
  return res.json({invalid:true})
 })`})
 const get=result.handlers.filter(h=>h.method==='GET'),post=result.handlers.filter(h=>h.method==='POST')
 assert.equal(get.length,4)
 assert.deepEqual(get.map(h=>h.statusKnown),[false,false,undefined,undefined])
 assert.equal(get[2].status,401)
 assert.equal(get[3].status,undefined)
 assert.deepEqual(post.map(h=>h.statusKnown),[false,false])
 assert.ok(result.limits.some(x=>x.includes('statuses')))
 assert.doesNotMatch(JSON.stringify(result),/DO_NOT_ECHO/)
})

test('base-relative and constant-joined local paths stay candidates without exposing query or user data',()=>{
 const result=inspect({'src/form.js':[
  "const base='./api',resource='forms'",
  "fetch(`${base}/${resource}?key=DO_NOT_ECHO`)",
  "fetch('./api/plain',{method:'POST'})",
  "fetch(`./api/${dynamic}`)",
  "fetch('../api/unverified')"
 ].join('\n')})
 assert.deepEqual(result.requests.map(x=>[x.method,x.route,x.baseRelative,x.confidence]),[
  ['GET','/api/forms',true,'candidate'],['POST','/api/plain',true,'candidate']
 ])
 assert.doesNotMatch(JSON.stringify(result),/DO_NOT_ECHO/)
})

test('a generic exported route wrapper locates the policy callback without promoting it to an HTTP response',()=>{
 const code="import {withApiGuard as guard} from './auth'\nexport const GET=guard<Env>(async (req)=>Response.json({ok:true}),{requireAdmin:true})"
 const result=inspect({'app/api/orders/route.ts':code})
 const h=result.handlers[0]
 assert.equal(h.policyOnly,true)
 assert.equal(h.confidence,'candidate')
 assert.equal(h.handlerStart,code.indexOf('async'))
 assert.equal(h.registerStart,code.indexOf('guard<'))
 assert.equal(h.route,'/api/orders')
 assert.equal(h.response,undefined)
})

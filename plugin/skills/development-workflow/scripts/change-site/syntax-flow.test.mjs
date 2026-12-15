import test from 'node:test'
import assert from 'node:assert/strict'
import {syntaxFlow} from './syntax-flow.mjs'
import {contractObservations} from './contract-observations.mjs'
import {syntaxSymbols} from './syntax-symbols.mjs'
import {syntaxProgram} from './syntax-program.mjs'

function inspect(files,adjust){
 const ctx=syntaxProgram(new Map(Object.entries(files))),nodes=new Map()
 assert.equal(ctx.files.size,Object.keys(files).length,JSON.stringify(ctx.limits))
 const graph=syntaxSymbols({...ctx,onSymbol(row,n){nodes.set(row.id,n)},onResolver(resolve){ctx.resolveExpression=resolve}})
 ctx.ignoredRequests=new WeakSet()
 const observations=contractObservations(ctx)
 adjust?.(observations)
 const flow=syntaxFlow(ctx,graph,nodes,observations)
 const id=name=>graph.symbols.find(s=>s.name===name)?.id
 const role=name=>flow.roles.find(r=>r.id===id(name))?.role
 assert.doesNotMatch(JSON.stringify(flow),/PRIVATE_|https?:|\"text\"|\"message\"/)
 return {...flow,graph,id,role}
}

test('a single Next page separates rendering, the form handler and both model operations',()=>{
 const x=inspect({
  'app/orders/page.tsx':[
   "import {db} from '../../db'",
   'async function loadOrders(){return db.order.findMany({select:{id:true,total:true,ignored:false}})}',
   'export default async function OrdersPage(){',
   ' const rows=await loadOrders()',
   ' async function addOrder(){',
   "  'use server'",
   '  await db.order.create({data:{total:20,note:"PRIVATE_NOTE"}})',
   ' }',
   ' return <main><form action={addOrder}><button>Add</button></form>{rows.map(o=><p>{o.total}</p>)}</main>',
   '}'
  ].join('\n')
 })
 assert.deepEqual(x.roles.find(r=>r.entry),{id:x.id('OrdersPage'),role:'server-component',entry:true})
 assert.equal(x.role('addOrder'),'server-action')
 assert.deepEqual(x.events.map(r=>[r.element,r.event,r.from,r.to,r.confidence]),[
  ['form','action',x.id('OrdersPage'),x.id('addOrder'),'observed']
 ])
 assert.ok(x.graph.calls.some(c=>c.from===x.id('OrdersPage')&&c.to===x.id('loadOrders')))
 assert.ok(!x.graph.calls.some(c=>c.to===x.id('addOrder')))
 assert.deepEqual(x.queries.map(q=>[q.from,q.entity,q.operation,q.columns,q.line,q.confidence]),[
  [x.id('loadOrders'),'order','findMany',['id','total'],2,'observed'],
  [x.id('addOrder'),'order','create',['total','note'],7,'observed']
 ])
 assert.deepEqual(x.branches,[])
})

test('module actions, client components, inline callbacks and aliases retain lexical identity',()=>{
 const x=inspect({
  'actions.ts':"'use server'; async function helper(){} export async function send(){await helper()}",
  'src/app/page.tsx':[
   "'use client'",
   "import {send as choose} from '../../actions'",
   'const sendNow=choose',
   'export default ()=> <form onSubmit={sendNow}>',
   ' <button formAction={choose.bind(null,1)}>Save</button>',
   ' <button onClick={()=>choose()}>Call</button></form>'
  ].join('\n')
 })
 const entry=x.roles.find(r=>r.entry)
 assert.equal(entry.role,'client-component')
 assert.equal(x.role('send'),'server-action')
 assert.notEqual(x.role('helper'),'server-action')
 assert.deepEqual(x.events.map(e=>[e.event,e.confidence,e.from]),[
  ['onSubmit','observed',entry.id],['formAction','candidate',entry.id],['onClick','observed',entry.id]
 ])
 assert.equal(x.events[0].to,x.id('send'))
 assert.equal(x.events[1].to,x.id('send'))
 assert.notEqual(x.events[2].to,x.id('send'))
 assert.ok(x.graph.calls.some(c=>c.from===x.events[2].to&&c.to===x.id('send')))
})

test('a shadowed prop, computed callback, or handler factory cannot resolve by spelling',()=>{
 const x=inspect({'app/page.tsx':[
  'async function submit(){}',
  'export default function Page({submit,options}){',
  " const banner='use server'",
  ' const local=()=>1',
  ' return <><button onClick={submit}/><form action={options[key]}/>',
  ' <button onClick={local()}/><button onClick={local} {...options}/></>',
  '}'
 ].join('\n')})
 assert.deepEqual(x.events.map(r=>r.confidence),['unmapped','unmapped','unmapped','candidate'])
 assert.ok(x.events.slice(0,3).every(e=>!e.to))
 assert.equal(x.events[3].to,x.id('local'))
 assert.equal(x.role('Page'),'server-component')
})

test('nested branches retain exact arms, separate actions and sanitized outcomes',()=>{
 const x=inspect({'actions.ts':[
  "'use server'",
  "import {prisma as db} from './store'",
  'function preflight(){}',
  'export async function act(input){',
  ' if(!input)throw new Error("PRIVATE_ERR")',
  ' try {',
  '  if(input.update){preflight();await db.item.update({data:{price:2}})}else await db.item.create({data:{price:3}})',
  '  return {success:true}',
  ' }catch(e){return {success:false,error:"PRIVATE_DETAIL"}}',
  '}'
 ].join('\n')})
 const arms=r=>r.conditions.map(c=>c.arm)
 assert.deepEqual(x.queries.map(arms),[['else','try','then'],['else','try','else']])
 const action=x.id('act'),invoke=x.graph.calls.find(r=>r.to===x.id('preflight'))
 const evidence=x.conditions.find(r=>r.from===action&&r.line===invoke.line&&r.column===invoke.column)
 assert.deepEqual(arms(evidence),['else','try','then'])
 assert.deepEqual(arms(x.branches.find(r=>r.outcome==='success')),['else','try'])
 assert.deepEqual(arms(x.branches.find(r=>r.label==='Error result')),['else','catch'])
 assert.ok(x.branches.some(r=>r.outcome==='throw'&&r.conditions[0].arm==='then'))
 assert.ok(x.branches.every(r=>r.from===action&&r.line>=5&&r.column>0))
})

test('HTTP request sites preserve the actual wrapper caller and conditional response status',()=>{
 const x=inspect({
  'api.ts':"export function api(path,{method='GET',body}={}){return fetch(path,{method,body:JSON.stringify(body)})}",
  'app/page.tsx':"import {api} from '../api'; export default function Page(){return <button onClick={()=>api('/PRIVATE_PATH')}/>}",
  'app/api/cart/route.ts':'export function GET(){return valid?Response.json({ok:true},{status:200}):Response.json({},{status:403})}'
 })
 assert.equal(x.role('GET'),'handler')
 assert.deepEqual(x.branches.filter(r=>r.from===x.id('GET')&&r.outcome!=='condition').map(r=>[r.outcome,r.label,r.conditions[0].arm]),
  [['success','HTTP 200','then'],['error','HTTP 403','else']])
 assert.deepEqual(x.requests.map(r=>r.from),[x.events[0].to])
})

test('model access excludes UI method names and stays conservative without a client binding',()=>{
 const x=inspect({'lib.ts':[
  'function widget(){const db={}; db.order.create({}); model.item.update({}); cart.order.delete({})}',
  'function unknown(prisma){return prisma.account.count()}',
  'async function task(){return db.item.findMany({where:{id:x,OR:[{}]},select:{name:true,secret:false}})}'
 ].join('\n')})
 assert.deepEqual(x.queries.map(q=>[q.from,q.entity,q.operation,q.columns,q.confidence]),[
  [x.id('unknown'),'account','count',[],'candidate'],[x.id('task'),'item','findMany',['id','name'],'candidate']
 ])
})

test('large methods expose truncation and JSX labels never enter the report',()=>{
 const x=inspect({'app/page.tsx':'export default function Page(){'+'if(ready)work();'.repeat(90)+'return <div>PRIVATE_CAPTION</div>}'})
 assert.equal(x.branches.length,64)
 assert.ok(x.limits.some(s=>s.includes('branch')))
})

test('ordinary JSX default exports are available to recorded screens without inventing page entries',()=>{
 const x=inspect({
  'ui/landing.tsx':'export default function Landing(){return <section/>}',
  'ui/filter.tsx':" 'use client'; const filter=()=><input/>; export default filter",
  'ui/list.tsx':'export default ()=> <ul/>',
  'utility.ts':'export default function helper(){return 42}'
 })
 const rows=x.roles.filter(r=>r.defaultComponent)
 assert.equal(rows.length,3)
 assert.equal(x.role('filter'),'client-component')
 assert.equal(x.role('Landing'),'component')
 assert.equal(x.role('helper'),undefined)
 assert.ok(!rows.some(r=>r.entry))
})

test('a function that happens to fetch a URL stays one request even when called with an argument',()=>{
 const x=inspect({'app/page.tsx':[
  "function refresh(id){return fetch('/PRIVATE_ENDPOINT')}",
  "export default function Page(){return <button onClick={()=>refresh(2)}/>}"
 ].join('\n')})
 assert.deepEqual(x.requests.map(r=>r.from),[x.id('refresh')])
})

test('guard aliases and generic wrappers bind the exact anonymous callback without asserting runtime dispatch',()=>{
 const path='app/api/orders/[id]/route.ts'
 const flow=inspect({
  'guard.ts':'export function withApiGuard(callback,opts){return callback}',
  [path]:[
   "import {withApiGuard as guard} from '../../../../guard'",
   "import {db} from '../../../../db'",
   'export const POST=guard(async req=>db.order.create({data:{id:1}}),{requireAdmin:true}); '+
   'export const PUT=guard<{id:string}>(async ({params})=>db.order.update({where:{id:params.id}}),{requireAdmin:true})'
  ].join('\n')
 })
 assert.deepEqual(flow.handlers.map(r=>[r.method,r.path,r.line,r.route,r.confidence]),[
  ['POST',path,3,'/api/orders/:id','candidate'],['PUT',path,3,'/api/orders/:id','candidate']
 ])
 assert.notEqual(flow.handlers[0].id,flow.handlers[1].id)
 assert.deepEqual(flow.handlers.map(r=>flow.queries.find(q=>q.from===r.id)?.operation),['create','update'])
 assert.ok(flow.handlers.every(r=>flow.roles.some(s=>s.id===r.id&&s.role==='handler')))
 assert.ok(flow.handlers.every(r=>flow.graph.symbols.some(s=>s.id===r.id&&s.name==='<anonymous>')))
 assert.doesNotMatch(JSON.stringify(flow.handlers),/requireAdmin|params|registerStart|handlerStart/)
})

test('a registered imported handler preserves both locations and multiple responses resolve once',()=>{
 const flow=inspect({
  'routes.ts':"import {list as show} from './handlers';\nrouter.get('/api/items',show)",
  'handlers.ts':"export function list(req,res){if(req.invalid)return res.status(400).json({error:true});return res.json({ok:true})}"
 })
 assert.deepEqual(flow.handlers,[{id:flow.id('list'),path:'routes.ts',method:'GET',route:'/api/items',line:2,confidence:'observed'}])
 assert.equal(flow.role('list'),'handler')
})

test('ambiguous registrations, missing positions and unknown wrappers do not attach to a same-name function',()=>{
 const duplicate=inspect({'routes.ts':[
  "router.get('/api/items',(_req,res)=>res.json({ok:true}))",
  "router.get('/api/items',(_req,res)=>res.json({ok:false}))"
 ].join('\n')})
 assert.deepEqual(duplicate.handlers,[])
 assert.ok(duplicate.limits.some(s=>s.includes('Multiple HTTP registrations')))
 const path='app/api/items/route.ts'
 const missing=inspect({[path]:'export function GET(){return Response.json({ok:true})}'},report=>{
  report.handlers[0].handlerStart++
 })
 assert.deepEqual(missing.handlers,[])
 assert.ok(missing.limits.some(s=>s.includes('handler locations')))
 const unknown=inspect({[path]:'export const POST=unknownFactory(async()=>fetch("/api/items"))'})
 assert.deepEqual(unknown.handlers,[])
})

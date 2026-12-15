import test from 'node:test'
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {scanProject} from './scan-project.mjs'
import {mappedAnalysis} from './contract-checks.mjs'
import {sourceFlow} from './source-flow.mjs'
import {flowDestination} from './flow-export.mjs'
import {engineeringTabs,initialTab,integrationLink,readEngineering} from './engineering-route.mjs'
import {splitDetails,neededDetails} from './performance-data.mjs'

const page='app/orders/page.tsx'
const sources={
 [page]:[
  "import {db} from '../../db'",
  'async function loadOrders(){return db.order.findMany({select:{id:true,total:true}})}',
  'export default async function OrdersPage(){',
  ' const rows=await loadOrders()',
  ' async function addOrder(form:FormData){',
  '  "use server"',
  '  if(!form.has("PRIVATE_KEY"))return {success:false}',
  '  try {',
  '   await db.order.create({data:{total:5}})',
  '   return {success:true}',
  '  } catch {throw new Error("PRIVATE_MESSAGE")}',
  ' }',
  ' return <main><form action={addOrder}><button>PRIVATE_TEXT</button></form></main>',
  '}'
 ].join('\n'),
 'db.ts':"import {PrismaClient} from '@prisma/client';export const db=new PrismaClient()",
 'prisma/schema.prisma':'model Order {\n id Int @id\n total Int\n}'
}
function sample(t,files=sources){
 const root=mkdtempSync(join(tmpdir(),'genora-source-flow-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 for(const [name,text] of Object.entries(files)){
  const p=join(root,name)
  mkdirSync(dirname(p),{recursive:true})
  writeFileSync(p,text)
 }
 return root
}
const rows=(flow,kind)=>flow.nodes.filter(n=>n.kind===kind)
function has(flow,a,b){
 const source=flow.nodes.find(n=>n.label===a),target=flow.nodes.find(n=>n.label===b)
 return !!source&&!!target&&flow.edges.some(e=>e.from===source.id&&e.to===target.id)
}
const labels=(flow,p)=>p.nodes.map(id=>flow.nodes.find(n=>n.id===id).label)

test('render reads and action writes in the same file produce separate execution paths without fabricated HTTP',t=>{
 const root=sample(t)
 const {flow}=scanProject(root)
 assert.equal(rows(flow,'api').length,0)
 assert.ok(has(flow,'/orders','OrdersPage'))
 assert.ok(has(flow,'OrdersPage','loadOrders'))
 assert.ok(has(flow,'form · action','addOrder'))
 assert.ok(!has(flow,'OrdersPage','addOrder'))
 assert.ok(has(flow,'order.create','Order'))
 const render=flow.paths.find(p=>labels(flow,p).includes('order.findMany'))
 const write=flow.paths.find(p=>labels(flow,p).includes('order.create'))
 assert.deepEqual(labels(flow,render),['/orders','OrdersPage','loadOrders','order.findMany','Order'])
 assert.equal(render.executionPath.at(-1).action,'read')
 assert.equal(write.executionPath.at(-1).action,'create')
 assert.deepEqual(write.conditions.map(c=>c.arm),['else','try'])
 assert.ok(!labels(flow,write).includes('loadOrders'))
 assert.ok(flow.paths.some(p=>p.conditions?.some(c=>c.arm==='catch')&&p.executionPath.at(-1).kind==='error'))
 assert.ok(flow.paths.some(p=>p.executionPath.at(-1).kind==='response'))
 assert.ok(flow.paths.every(p=>!p.executionPath.some(s=>s.action==='create')||!p.executionPath.some(s=>s.action==='read')))
 assert.doesNotMatch(JSON.stringify(flow),/PRIVATE_|FormData|<button>/)
 assert.equal(readFileSync(join(root,page),'utf8'),sources[page])
})

test('mapped page keeps recorded IDs and separate proposals, and a server render is not an HTTP request',t=>{
 const root=sample(t)
 const model={id:'P',schemaVersion:1,screens:[{id:'S',name:'Sales',source:page,route:'/orders'}],
  entities:[{id:'T',name:'Order',source:'prisma/schema.prisma'}],
  endpoints:[{id:'OPEN',name:'Render',kind:'api',path:'/orders',source:page,method:'GET',entityIds:['T']}]}
 const before=structuredClone(model)
 const scan=scanProject(root,{model})
 const op=scan.backend.operations.find(x=>x.id==='OPEN')
 assert.equal(op.entryKind,'page')
 assert.ok(op.steps.some(s=>s.kind==='query'&&s.action==='read'))
 assert.ok(!op.steps.some(s=>s.kind==='request'||s.action==='create'))
 const {flow}=mappedAnalysis(model,{root:join(root,'.room'),entries:Object.keys(sources).map(source=>({type:'code',source}))})
 assert.ok(has(flow,'Sales','OrdersPage'))
 assert.equal(rows(flow,'table').length,1)
 assert.equal(rows(flow,'table')[0].id,'T')
 assert.ok(flow.paths.some(p=>p.from==='S'&&p.executionPath.some(s=>s.entityId==='T')))
 assert.deepEqual(model,before)
})

test('a button reaches a separate route and its table, while dynamically selected handlers and requests stay unresolved',t=>{
 const root=sample(t,{...sources,
  'app/shop/page.tsx':[
   "'use client'",
   "async function reload(){return fetch('/api/shop')}",
   "export default function Shop({cb}){return <><button onClick={reload}/><button onClick={cb}/></>}"
  ].join('\n'),
  'app/api/shop/route.ts':"import {db} from '../../../db';export async function GET(){return db.order.findMany()}",
  'app/missing/page.tsx':'export default function Missing(){function dynamic(){return fetch(runtimeUrl)}return <button onClick={dynamic}/>}'
 })
 const {flow}=scanProject(root)
 assert.ok(has(flow,'reload','GET /api/shop'))
 assert.ok(has(flow,'GET /api/shop','GET'))
 assert.ok(flow.paths.some(p=>labels(flow,p).join('>').includes('reload>GET /api/shop>GET>order.findMany>Order')))
 assert.ok(rows(flow,'unknown').length>=2)
 assert.ok(!has(flow,'dynamic','GET /api/shop'))
 assert.ok(flow.edges.some(e=>e.confidence==='unmapped'))
})

test('documented paths stay readable without any source and old models do not acquire a forced tab',()=>{
 const m={screens:[{id:'home',name:'Home',actions:[{id:'go',label:'Submit',endpointId:'op'}]}],
  entities:[{id:'orders',name:'Orders'}],endpoints:[{id:'op',name:'Save',executionPath:[{kind:'query',action:'create',entityId:'orders',label:'Insert'}]}]}
 const before=structuredClone(m)
 const flow=sourceFlow({model:m})
 assert.ok(has(flow,'Submit','Save')&&has(flow,'Save','Insert')&&has(flow,'Insert','Orders'))
 assert.ok(flow.nodes.every(n=>n.confidence==='recorded'))
 assert.deepEqual(m,before)
 assert.ok(!engineeringTabs(m).some(([k])=>k==='flow'))
 const detail=splitDetails({...m,content:{flow:{...flow,limits:['x'.repeat(50000)]}}},()=> 'assets/detail.json')
 assert.deepEqual(neededDetails('Overview'),[])
 assert.ok(neededDetails('Integrasi').includes('flow'))
 const state=readEngineering(integrationLink({tab:'flow',id:'go'}))
 assert.equal(initialTab(detail,state),'flow')
 assert.equal(state.id,'go')
})

test('unresolved or ambiguous table owners never link solely because their labels match',()=>{
 const file='ui/page.tsx'
 const scan={syntax:{symbols:[{id:'A',name:'load',path:file,kind:'function'}]},database:{entities:[
  {name:'Order',source:'a/schema.prisma'},{name:'Order',source:'b/schema.prisma'}]}}
 const facts={queries:[{from:'A',entity:'order',operation:'findMany',line:2,column:1,confidence:'observed'}]}
 const flow=sourceFlow({scan,facts})
 assert.ok(rows(flow,'unknown').length)
 assert.ok(!flow.edges.some(e=>rows(flow,'table').some(n=>n.id===e.to)))
})

test('offline scan destinations cannot overwrite a source, report or existing file',t=>{
 const root=sample(t),outside=sample(t,{})
 const a=join(outside,'out.html'),b=join(outside,'scan.json')
 assert.equal(flowDestination(root,a,b),a)
 assert.throws(()=>flowDestination(root,join(root,'index.html'),b))
 assert.throws(()=>flowDestination(root,a,a))
 writeFileSync(a,'preserve')
 assert.throws(()=>flowDestination(root,a,b))
 assert.equal(readFileSync(a,'utf8'),'preserve')
})

test('transaction queries can be traced without treating every local closure as executed',t=>{
 const root=sample(t,{...sources,[page]:[
  "import {db} from '../../db'",
  'export default async function Page(){',
  ' async function unused(){return db.order.delete({where:{id:42}})}',
  ' const result=await db.$transaction(async tx=>tx.order.findMany())',
  ' return <main/>',
  '}'
 ].join('\n')})
 const {flow}=scanProject(root)
 const via=flow.paths.filter(p=>labels(flow,p)[0]==='/orders')
 assert.ok(via.some(p=>labels(flow,p).includes('order.findMany')&&p.confidence==='candidate'))
 assert.ok(!via.some(p=>labels(flow,p).includes('order.delete')))
})

test('non-HTTP actions without a database still produce a path and template text stays private',t=>{
 const root=sample(t,{[page]:[
  'export default function OrdersPage(){',
  " async function send(){'use server'; await notify()}",
  ' return <form action={send}><button>PRIVATE_CAPTION</button></form>',
  '}'
 ].join('\n')})
 const {flow}=scanProject(root)
 assert.ok(flow.paths.some(p=>labels(flow,p).join('>')==='form · action>send'))
 assert.equal(rows(flow,'api').length,0)
 assert.equal(rows(flow,'table').length,0)
 assert.doesNotMatch(JSON.stringify(flow),/PRIVATE_CAPTION/)
})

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
 const names=new Map(flow.nodes.map(n=>[n.id,n.label]))
 return flow.edges.some(e=>names.get(e.from)===a&&names.get(e.to)===b)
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

test('two distinct clients reach a shared read, never an unused write in that same module',t=>{
 const {flow}=scanProject(sample(t,{...sources,
  'app/shop/page.tsx':"function refresh(){return fetch('/api/list')} export default function Shop(){return <button onClick={refresh}/>}",
  'app/history/page.tsx':"function recent(){return fetch('/api/list')} export default function History(){return <button onClick={recent}/>}",
  'app/api/list/route.ts':"import {list as read} from '../../../orders';export async function GET(){return read()}",
  'orders.ts':"import {db} from './db';export function list(){return db.order.findMany()} export function unused(){return db.order.deleteMany()}",
  'tests/list.test.ts':"test('example',()=>{const mock='/api/list';expect(mock).toBe('/api/list')})"
 }))
 const routes=flow.paths.map(p=>labels(flow,p).join('>')).filter(s=>s.includes('GET /api/list'))
 for(const who of ['recent','refresh'])assert.ok(routes.some(s=>s.includes(who+'>GET /api/list')&&s.includes('order.findMany')),JSON.stringify(routes.slice(0,15)))
 assert.ok(!routes.some(s=>/unused|deleteMany|mock/.test(s)))
})

import {loanExample} from './loan-fixture.mjs'
test('event reaches the correct HTTP method and real handler on a route with two verbs',t=>{
 const root=sample(t,{...loanExample,'app/api/loans/route.ts':loanExample['app/api/loans/route.ts']+'\nexport function GET(){return []}'})
 const {flow}=scanProject(root)
 const actions=flow.paths.map(p=>labels(flow,p)).filter(path=>path[0]==='button · onClick')
 assert.ok(actions.some(path=>path.join('/')==='button · onClick/borrow/POST /api/loans/POST/If/createLoan/loan.create/Loan'))
 assert.ok(!actions.flat().includes('GET'))
 assert.ok(!flow.nodes.some(n=>n.source?.includes('archive.ts')))
})
test('background timer registrations from module or page stay separate from initial render and actions',t=>{
 const {flow}=scanProject(sample(t,{
  'app/page.tsx':"function tick(){return 3} function clicked(){return 2} export default function Page(){setTimeout(tick,1);return <button onClick={clicked}/>}",
  'worker.ts':"function cleanup(){return 1} const job=setInterval(cleanup,1000); setTimeout(dynamicCallback,30)",
  'other.ts':"export {};function setInterval(x:any,n:number){} function hidden(){} setInterval(hidden,1)"
 }))
 assert.ok(has(flow,'Timer · setTimeout','tick'))
 assert.ok(has(flow,'Timer · setInterval','cleanup'))
 assert.ok(has(flow,'button · onClick','clicked'))
 assert.ok(!flow.nodes.some(n=>n.label==='hidden'))
 assert.ok(rows(flow,'unknown').some(n=>n.label==='Handler not mapped'))
 for(const p of flow.paths){
  const path=labels(flow,p)
  if(path.includes('tick')||path.includes('cleanup')){
   assert.match(path[0],/^Timer/)
   assert.equal(p.confidence,'candidate')
  }
 }
})

test('scheduled callbacks reject classes and retain guarded browser timers as candidates',t=>{
 const {flow}=scanProject(sample(t,{
  'worker.ts':"class Job {} setTimeout(Job,1); function go(){} if(active) window.setInterval(go,1000)"
 }))
 assert.ok(!has(flow,'Timer · setTimeout','Job'))
 assert.ok(has(flow,'Timer · setTimeout','Handler not mapped'))
 assert.ok(has(flow,'Timer · setInterval','go'))
})

test('early refusal is terminal and cannot cross the success arm to reach Prisma',t=>{
 const {flow}=scanProject(sample(t,loanExample))
 const routes=flow.paths.filter(p=>labels(flow,p)[0]==='button · onClick')
 const errors=routes.filter(p=>labels(flow,p).includes('HTTP 400'))
 const writes=routes.filter(p=>labels(flow,p).includes('loan.create'))
 assert.ok(errors.length&&writes.length)
 for(const p of errors){
  assert.equal(labels(flow,p).at(-1),'HTTP 400')
  assert.ok(!labels(flow,p).includes('loan.create'))
  for(const w of writes)assert.ok(w.conditions.some(c=>p.conditions.some(d=>c.at===d.at&&c.arm!==d.arm)))
 }
})

test('timer-heavy projects retain the primary data model and report the diagram limit',()=>{
 const symbols=[{id:'M',kind:'module',name:'<module>',path:'background.ts'}]
 const events=Array.from({length:1700},(_,i)=>({scheduled:true,from:'M',line:i+1,column:1,element:'Timer',event:'setTimeout',confidence:'candidate'}))
 const flow=sourceFlow({scan:{syntax:{symbols},database:{entities:[{name:'Books',source:'schema.sql',line:1}]}},facts:{events}})
 assert.ok(rows(flow,'table').some(t=>t.label==='Books'))
 assert.ok(flow.limits.some(l=>l.includes('Node limit')))
 assert.ok(flow.nodes.length<=3200)
})

test('grouped compiler preserves a late HTTP caller and its handler across independent modules',async t=>{
 const fs=await import('node:fs'),os=await import('node:os'),path=await import('node:path')
 const {scanProject}=await import('./scan-project.mjs')
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'genora-groups-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}))
 for(let i=0;i<140;i++)fs.writeFileSync(path.join(root,'m'+i+'.ts'),'export function f'+i+'(){return 1}')
 fs.mkdirSync(path.join(root,'app/api/foo'),{recursive:true})
 fs.writeFileSync(path.join(root,'app/api/foo/route.ts'),'export function GET(){return Response.json({ok:true})}')
 fs.writeFileSync(path.join(root,'z.ts'),"export function load(){return fetch('/api/foo')}")
 const s=scanProject(root)
 assert.ok(s.syntax.coverage.batches.compilerGroups>1)
 assert.equal(s.contracts.counts.requests,1)
 assert.ok(s.contracts.counts.handlers>0)
 assert.ok(s.flow.nodes.length>0)
})

test('access checks from independent compiler groups retain data only, including late policies',async t=>{
 const {flowInspection}=await import('./source-flow.mjs')
 const {syntaxAnalysis}=await import('./syntax-analysis.mjs')
 const {contracts}=await import('./contract-checks.mjs')
 const root=mkdtempSync(join(tmpdir(),'genora-policy-groups-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const paths=['a.ts','b.ts','c.ts']
 const model={endpoints:paths.map((path,i)=>({id:'OP-'+i,source:path+'#GET',access:'public',method:'GET',path:'/item'+i}))}
 for(const path of paths)writeFileSync(join(root,path),'export function GET(){return Response.json({ok:true})}')
 const scan={}
 const flow=flowInspection(scan,model)
 scan.syntax=syntaxAnalysis(root,paths,{budget:{groupFiles:1},inspect:flow.inspect})
 assert.deepEqual(Object.keys(flow.context).sort(),['access','observations'])
 assert.doesNotThrow(()=>structuredClone(flow.context))
 assert.equal(flow.context.access.size,3)
 const policies=contracts({model,scan,context:flow.context})
 assert.equal(policies.access.length,3)
 assert.ok(policies.access.every(row=>row.observed==='not observed'))
})

test('offline flow keeps structural, projected, published and visible counts separate',async t=>{
 const {renderFlow}=await import('./flow-export.mjs')
 const {flowIndex,flowFrame,flowCounts}=await import('./flow-canvas.mjs')
 const scan=scanProject(sample(t))
 const html=await renderFlow(scan.flow)
 const data=JSON.parse(html.split('id="flow-data">')[1].split('</script>')[0])
 const index=flowIndex(data),frame=flowFrame(index)
 assert.deepEqual(flowCounts(index,frame),{
  selected:scan.syntax.coverage.selected,inspected:scan.syntax.coverage.inspected,
  symbols:scan.syntax.symbols.length,relations:scan.structure.relations,
  flowNodes:scan.flow.nodes.length,flowEdges:scan.flow.edges.length,
  paths:scan.flow.paths.length,visibleNodes:frame.nodes.length,visibleLinks:frame.links.length
 })
 assert.deepEqual(flowIndex({nodes:[],edges:[]}).counts,{flowNodes:0,flowEdges:0})
})

test('projection reports only real omissions at both ceilings and never trims input',()=>{
 for(const delta of [-1,0,1]){
  const screens=Array.from({length:3200+delta},(_,i)=>({id:'S'+i,route:'/s'+i}))
  const screenFlow=sourceFlow({model:{screens},paths:false})
  assert.equal(screenFlow.nodes.length,Math.min(screens.length,3200))
  assert.equal(screenFlow.truncation?.nodes?.omittedAtLeast,delta>0?1:undefined)
  assert.equal(screens.length,3200+delta)
  const columns=Array.from({length:6000+delta},(_,i)=>({name:'col'+i,references:'target.id'}))
  const scan={database:{entities:[
   {name:'target',source:'db.sql',columns:[{name:'id'}]},
   {name:'client',source:'db.sql',columns}
  ]}}
  const flow=sourceFlow({scan,paths:false})
  assert.equal(flow.edges.length,Math.min(columns.length,6000))
  assert.equal(flow.truncation?.edges?.omittedAtLeast,delta>0?1:undefined)
  assert.equal(flow.limits.some(l=>l.includes('Connection limit')),delta>0)
  assert.equal(columns.length,6000+delta)
 }
})

test('nested terminal arms cannot reach a dead call and only the remaining arm can write',t=>{
 const {flow,syntax}=scanProject(sample(t,{
  'app/api/orders/route.ts':[
   'function store(){return true} function dead(){return false}',
   'export function POST(req){',
   ' if(!req.user){if(req.denied)throw Error();else return Response.json({},{status:401})}',
   ' if(!req.valid)return Response.json({},{status:400})',
   ' store();return Response.json({ok:true});dead()',
   '}'
  ].join('\n')
 }))
 assert.ok(syntax.calls.some(c=>syntax.symbols.find(s=>s.id===c.to)?.name==='dead'))
 const paths=flow.paths.filter(p=>labels(flow,p)[0]==='POST /api/orders')
 assert.ok(paths.every(p=>!labels(flow,p).includes('dead')))
 const writes=paths.filter(p=>labels(flow,p).at(-1)==='store')
 assert.equal(writes.length,1)
 const [write]=writes
 assert.deepEqual(write.conditions.map(c=>c.arm),['else','else'])
 for(const outcome of ['Throw','HTTP 401','HTTP 400']){
  const exit=paths.find(p=>labels(flow,p).at(-1)===outcome)
  assert.ok(exit&&exit.conditions.some(c=>write.conditions.some(w=>w.at===c.at&&w.arm!==c.arm)))
 }
})

test('await, Promise arms, timer cancellation and submission do not assert job completion',t=>{
 const {flow}=scanProject(sample(t,{'app/api/work/route.ts':[
  "import {Queue} from 'bullmq';const q=new Queue('PRIVATE_QUEUE')",
  "function ok(){} function fail(){} function tick(){} function load(){return Promise.resolve()}",
  "export async function POST(){",
  " await load();load().then(ok,fail)",
  " const timer=setTimeout(tick,10);if(stop)clearTimeout(timer)",
  " await q.add('PRIVATE_TASK',{});return Response.json({})",
  "}"
 ].join('\n')}))
 const target=e=>flow.nodes.find(n=>n.id===e.to)
 assert.ok(flow.edges.some(e=>e.site?.awaited&&target(e).label==='load'))
 assert.deepEqual(flow.edges.filter(e=>e.kind==='callback').map(e=>[target(e).label,e.site.state]),[['ok','fulfilled'],['fail','rejected']])
 assert.equal(rows(flow,'event').find(n=>n.cancellation).cancellation.line,5)
 assert.equal(rows(flow,'event').find(n=>n.cancellation).cancellation.conditions[0].arm,'then')
 const enqueue=flow.edges.find(e=>e.kind==='enqueue')
 assert.ok(enqueue.site.awaited&&target(enqueue).detail.includes('consumer unknown'))
 assert.ok(!flow.edges.some(e=>e.from===enqueue.to))
 assert.doesNotMatch(JSON.stringify(flow),/PRIVATE_/)
})

test('Promise callbacks can share a handler without inheriting the await of the whole chain',t=>{
 const {flow}=scanProject(sample(t,{'app/api/work/route.ts':[
  'function load(){} function done(){}',
  'export async function POST(){',
  ' await (load());',
  ' await load().then(done,done)',
  '}'
 ].join('\n')}))
 const callbacks=flow.edges.filter(e=>e.kind==='callback')
 assert.deepEqual(callbacks.map(e=>e.site.state),['fulfilled','rejected'])
 assert.ok(callbacks.every(e=>!e.site.awaited))
 assert.deepEqual(flow.edges.filter(e=>e.site?.awaited).map(e=>e.site.line),[3])
})

test('denial, failure after write and successful transaction have separate possible effects',t=>{
 const {flow}=scanProject(sample(t,{'app/api/loans/route.ts':[
  "import {tx} from './db'",
  "export async function POST(input){",
  " if(!input.user)return Response.json({},{status:403})",
  " await tx.book.findMany();await tx.loan.create({})",
  " if(input.invalid){await tx.rollback();return Response.json({},{status:400})}",
  " await tx.commit();return Response.json({},{status:201})",
  "}"
 ].join('\n')}))
 const outcomes=Object.fromEntries(flow.paths.filter(p=>labels(flow,p)[0]==='POST /api/loans').map(p=>[
  labels(flow,p).at(-1),(p.effects||[]).map(e=>e.action)
 ]))
 assert.deepEqual(outcomes['HTTP 403'],[])
 assert.deepEqual(outcomes['HTTP 400'],['read','create','rollback'])
 assert.deepEqual(outcomes['HTTP 201'],['read','create','commit'])
 assert.ok(flow.paths.flatMap(p=>p.effects||[]).every(e=>e.confidence==='candidate'))
})

test('transaction effects stay inside switch arms and the shared limit is explicit',t=>{
 const {flow}=scanProject(sample(t,{'app/api/orders/route.ts':[
  "import {tx} from './db'",
  "export async function POST(req){switch(req.state){",
  "case 0: await tx.rollback();return Response.json({},{status:400})",
  "case 1: await tx.commit();return Response.json({},{status:201})",
  "default:"+"await tx.loan.create({});".repeat(64)+"await tx.commit();return Response.json({},{status:200})}}"
 ].join('\n')}))
 const effects=status=>flow.paths.find(p=>labels(flow,p).at(-1)==='HTTP '+status).effects.map(e=>e.action)
 assert.deepEqual(effects(400),['rollback'])
 assert.deepEqual(effects(201),['commit'])
 assert.equal(effects(200).length,64)
 assert.ok(flow.limits.some(s=>s.includes('64 possible effects')))
})

test('ORM keys distinguish selectors, filters, mutations and row deletion',t=>{
 const dir=mkdtempSync(join(tmpdir(),'storage-roles-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const api=join(dir,'app/api/items')
 mkdirSync(api,{recursive:true})
 writeFileSync(join(api,'route.ts'),"import {db} from '../../../db';export async function POST(){await db.item.update({data:{name:'PRIVATE'},where:{id:1},select:{name:true}});return db.item.delete({where:{id:{equals:2}}})}")
 const nodes=scanProject(dir).flow.nodes.filter(n=>n.kind==='query')
 const update=nodes.find(n=>n.action==='update')
 assert.deepEqual(update.writes,['name'])
 assert.deepEqual(update.reads.map(x=>[x.role,x.field]),[['filter','id'],['select','name']])
 assert.ok(nodes.some(n=>n.rowRemoval&&!n.writes.length&&n.reads[0].field==='id'))
 assert.doesNotMatch(JSON.stringify(nodes),/PRIVATE/)
})

test('request fields retain renamed keys, guards, multiple operands, unknown transforms and response gaps',t=>{
 const dir=mkdtempSync(join(tmpdir(),'field-flow-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const api=join(dir,'app/api/members')
 mkdirSync(api,{recursive:true})
 writeFileSync(join(api,'route.ts'),`import {db} from '../../../db'
 export async function POST(request:Request){
  const {first:given,last}=await request.json()
  if(!given)return Response.json({error:true},{status:400})
  const name=given.trim()+'NEVER_EMIT'+last
  const saved=await db.member.create({data:{displayName:name,token:custom(given)}})
  return Response.json({label:saved.displayName,other:custom(saved)})
 }`)
 const {lineage}=scanProject(dir).flow.nodes.find(n=>n.kind==='query')
 const [name,other]=lineage.inputs
 assert.equal(name.field,'displayName')
 assert.deepEqual(name.sources.map(f=>f.field),['first','last'])
 assert.deepEqual(name.steps.map(p=>p.kind),['presence guard','trim','addition or concatenation','addition or concatenation'])
 assert.notEqual(name.steps[2].column,name.steps[3].column)
 assert.equal(other.gap,'unknown transformation')
 assert.equal(lineage.outputs[0].as,'label')
 assert.equal(lineage.outputs[0].field,name.field)
 assert.ok(lineage.outputs[1].gap)
 assert.doesNotMatch(JSON.stringify(lineage),/NEVER_EMIT/)
})

test('modified objects and whole responses expose breaks instead of inferred model origins',t=>{
 const dir=mkdtempSync(join(tmpdir(),'lineage-writes-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const api=join(dir,'app/api/demo')
 mkdirSync(api,{recursive:true})
 const run=(before,after)=>{
  writeFileSync(join(api,'route.ts'),"import {db} from '../../../db';export async function POST(req:Request){const data=await req.json();"+before+
   "const saved=await db.user.create({data:{name:data.name}});"+after+"}")
  return scanProject(dir).flow.nodes.find(n=>n.kind==='query').lineage
 }
 const edited=run('data.name=custom();','saved.name=custom();return Response.json({label:saved.name})')
 assert.ok(edited.inputs[0].gap&&edited.outputs[0].gap)
 assert.ok(run('','return Response.json(saved)').outputs[0].gap)
 assert.equal(run('','const label=saved.name;return Response.json({label})').outputs[0].field,'name')
})

// Compare a mapped Studio view and an offline scan of the same synthetic source.
// Never run the sample application or connect to its database.
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {runCLI,visitStudio} from './journey-browser.mjs'
import {fence} from './project.mjs'
import {documentId} from './document-sources.mjs'

const root=mkdtempSync(join(tmpdir(),'genora-flow-lab-'))
const app=join(root,'sample'),room=join(app,'.room')
const report=join(root,'scan.json'),html=join(root,'flow.html')
const widths=[1440,390],output=process.env.GENORA_REVIEW_DIR
function write(path,body){
 const target=join(app,path)
 mkdirSync(dirname(target),{recursive:true})
 writeFileSync(target,body)
}
function fixture(){
 const doc=(name,data,kind='data')=>write('.room/'+name+'.md','# '+name+'\n'+fence(kind,data))
 const featureIds=['FEAT-001'],source='app/orders/page.tsx'
 const route='app/api/summary/route.ts',schema='prisma/schema.prisma'
 doc('INDEX',{schemaVersion:1,id:'P',title:'Orders',capabilities:['web','api','database']})
 doc('product',{features:[{id:'FEAT-001',name:'Orders',docId:documentId('product.md','')}]})
 doc('experience',[
  {id:'SCR-001',name:'Orders',featureIds,route:'/orders',source,actions:[],views:[]},
  {id:'SCR-002',name:'Summary',featureIds,route:'/summary',source:'app/summary/page.tsx',actions:[],views:[]}
 ],'canvas')
 doc('engineering',{entities:[{id:'DB-001',name:'Order',source:schema,columns:[
  {name:'id',type:'Int'},{name:'total',type:'Int'}]}],endpoints:[
  {id:'API-001',kind:'api',name:'Order summary',method:'GET',path:'/api/summary',source:route,featureIds,entityIds:['DB-001']}
 ]})
 write(schema,'model Order {\n id Int @id\n total Int\n}\n')
 write('db.ts',"import {PrismaClient} from '@prisma/client'\nexport const db=new PrismaClient()")
 write(source,[
  "import {db} from '../../db'",
  'async function loadOrders(){return db.order.findMany({select:{id:true,total:true}})}',
  'export default async function OrdersPage(){',
  ' const orders=await loadOrders()',
  ' async function addOrder(){',
  "  'use server'",
  '  await db.order.create({data:{total:20}})',
  ' }',
  ' return <main><h1>Orders</h1><form action={addOrder}><button>Add order</button></form>',
  '  {orders.map(row=><p key={row.id}>{row.total}</p>)}</main>',
  '}'
 ].join('\n'))
 write('app/summary/page.tsx',[
  "'use client'",
  "export default function Summary(){function refresh(){return fetch('/api/summary')}",
  ' return <button onClick={refresh}>Refresh</button>}'
 ].join('\n'))
 write(route,[
  "import {db} from '../../../db'",
  'export async function GET(){',
  ' const orders=await db.order.findMany({select:{id:true,total:true}})',
  ' return Response.json({orders})',
  '}'
 ].join('\n'))
}

const canvas=p=>p.locator('section[data-flow-canvas]')
const node=(map,kind,match)=>map.locator('[data-flow-node][data-kind="'+kind+'"]').filter({hasText:match}).first()
const focused=(map,id)=>map.locator('[data-flow-node="'+id+'"][aria-pressed="true"]')
const direction=(map,value)=>map.locator('[data-flow-direction="'+value+'"]')
async function frame(p){
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
}
async function picture(p,name){
 if(!output)return
 mkdirSync(output,{recursive:true})
 await canvas(p).locator('[data-flow-viewport]').evaluate(el=>el.scrollIntoView({block:'center'}))
 await p.screenshot({path:join(output,'source-flow-'+name+'.png'),animations:'disabled'})
}
async function inspect(p,id){
 await p.waitForURL(url=>url.searchParams.get('eng_tab')==='flow'&&url.searchParams.get('eng_id')===id)
 await focused(canvas(p),id).waitFor()
 const detail=canvas(p).locator('[data-flow-inspector="'+id+'"]')
 await detail.waitFor()
 return detail
}
async function diagram(p){
 const map=canvas(p)
 const path=[
  node(map,'component',/OrdersPage/),node(map,'event',/form.*action/i),node(map,'action',/addOrder/),
  node(map,'query',/order\.create/i),node(map,'table',/Order/i)
 ]
 await path[0].waitFor()
 await map.locator('path[data-flow-from][data-flow-to][data-confidence]').first().waitFor({state:'attached'})
 const ids=await Promise.all(path.map(item=>item.getAttribute('data-flow-node')))
 for(const [i,from] of ids.slice(0,-1).entries()){
  const edge=map.locator('path[data-flow-from="'+from+'"][data-flow-to="'+ids[i+1]+'"]')
  assert.equal(await edge.count(),1,from+' -> '+ids[i+1])
 }
 const load=await node(map,'service',/loadOrders/).getAttribute('data-flow-node')
 assert.equal(await map.locator('path[data-flow-from="'+ids[0]+'"][data-flow-to="'+load+'"]').count(),1)
 assert.equal(await map.locator('path[data-flow-from="'+ids[0]+'"][data-flow-to="'+ids[2]+'"]').count(),0)
 return map
}
async function review(p,go,width){
 await p.setViewportSize({width,height:900})
 await go('Integration&eng_tab=flow&eng_id=SCR-001')
 const map=await diagram(p)
 await inspect(p,'SCR-001')
 const action=node(map,'action',/addOrder/),actionId=await action.getAttribute('data-flow-node')
 const table=node(map,'table',/Order/i),component=node(map,'component',/OrdersPage/)
 const search=map.getByLabel('Search flow',{exact:true})
 await search.fill('addOrder')
 await map.locator('[data-flow-result="'+actionId+'"]').click()
 const detail=await inspect(p,actionId)
 assert.match(await detail.innerText(),/orders\/page\.tsx/)
 await direction(map,'upstream').click()
 assert.equal(await component.getAttribute('data-muted'),'false')
 assert.equal(await table.getAttribute('data-muted'),'true')
 await direction(map,'downstream').click()
 assert.equal(await component.getAttribute('data-muted'),'true')
 assert.equal(await table.getAttribute('data-muted'),'false')
 await direction(map,'both').click()
 const suggestions=detail.getByText(/^Suggested paths/)
 await suggestions.click()
 await detail.locator('[data-flow-path]').first().waitFor()
 assert.match(await detail.locator('[data-flow-path]').first().innerText(),/order\.create/)
 const next=detail.locator('[data-flow-neighbor]').first()
 const nextId=await next.getAttribute('data-flow-neighbor')
 await next.click()
 await inspect(p,nextId)
 await p.goBack()
 await inspect(p,actionId)
 await p.goForward()
 await inspect(p,nextId)
 await p.reload()
 await inspect(p,nextId)
 const tool=name=>map.getByRole('button',{name,exact:true})
 await tool('Fit flow').click()
 await frame(p)
 const scale=async()=>parseFloat(await map.locator('output[aria-label="Flow zoom"]').innerText())
 const initial=await scale()
 await tool('Zoom in').click()
 assert.ok(await scale()>initial)
 await tool('Zoom out').click()
 await tool('Fit flow').click()
 await frame(p)
 assert.equal(await scale(),initial)
 const bounds=await map.evaluate(el=>[el.clientWidth,el.scrollWidth,el.getBoundingClientRect().right,innerWidth])
 assert.ok(bounds[0]>0&&bounds[1]<=bounds[0]+3&&bounds[2]<=bounds[3]+3,JSON.stringify(bounds))
 await picture(p,width)
 await tool('Full screen').click()
 const exit=p.getByRole('button',{name:'Exit full screen',exact:true})
 await exit.waitFor()
 await exit.click()
 await exit.waitFor({state:'hidden'})
 await inspect(p,nextId)
}
async function offline(browser){
 // Studio uses browser.newPage(), whose implicit context owns only that tab.
 // Use a separate offline profile so server history and cache cannot help.
 const context=await browser.newContext({offline:true,viewport:{width:1440,height:940}})
 const p=await context.newPage(),url=pathToFileURL(html).href,errors=[]
 p.setDefaultTimeout(12000)
 p.on('pageerror',err=>errors.push(err.message))
 await p.route('**/*',r=>{
  const target=r.request().url()
  if(target===url||/^(?:data|blob):/.test(target))return r.continue()
  errors.push('Unexpected external resource')
  return r.abort()
 })
 try{
  await p.goto(url)
  const map=await diagram(p)
  await node(map,'api',/\/api\/summary/).waitFor()
  await map.getByRole('button',{name:'Fit flow',exact:true}).click()
  await frame(p)
  const table=node(map,'table',/Order/i),id=await table.getAttribute('data-flow-node')
  await table.click()
  await focused(map,id).waitFor()
  await direction(map,'upstream').click()
  assert.equal(await node(map,'action',/addOrder/).getAttribute('data-muted'),'false')
  await picture(p,'offline')
  assert.deepEqual(errors,[])
 }finally{await context.close()}
}
try{
 fixture()
 const original=readFileSync(join(room,'experience.md'))
 runCLI('scan',app,report,'--canvas',html)
 assert.ok(JSON.parse(readFileSync(report,'utf8')).screens.some(s=>s.route==='/orders'))
 await visitStudio(room,async(p,go)=>{
  for(const width of widths)await review(p,go,width)
  await offline(p.context().browser())
 })
 assert.deepEqual(readFileSync(join(room,'experience.md')),original)
 console.log(JSON.stringify({widths,actions:true,directions:true,search:true,zoom:true,fullscreen:true,history:true,offline:true}))
}finally{rmSync(root,{recursive:true,force:true,maxRetries:3})}

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {scanProject} from './scan-project.mjs'
import {scanRoutes} from './route-scan.mjs'
import {codeImpact} from './scan-impact.mjs'

const registry=`
 export const routes = [];
 export function route(method, pattern, handler) {
  const re = new RegExp(pattern);
  routes.push({method, re, handler});
 }`
const entry=`
 import { serve } from './transport.js'
 export default { async fetch(request,env){
  const url = new URL(request.url)
  if(url.pathname.startsWith('/api/')) return serve(request,env)
  return env.ASSETS.fetch(request)
 } }`
const controller=`
 import { route, routes } from './registry.js';
 import './manager.js';
 import {readOne} from './store.js';
 route("GET", "/api/orders/:id", async ({id}) => { return readOne(id) });
 route("POST","/api/orders/:id",async (input)=>{return send(input)});
 route("GET", "/api/health", async () => send({ok:true}));
 for(const path of ['/api/old','/api/closed']){
   route('POST',path,async()=>{throw new HttpError(410,'Not available')});
 }
 for(const [method,path] of [['PATCH','/api/orders'],['PUT','/api/orders/tags']]){
   route(method,path,async()=>{throw new HttpError(403,'Not permitted')});
 }
 export async function serve(request,env){
  const url=new URL(request.url)
  const item=routes.map(r=>({r,m:r.method===request.method&&url.pathname.match(r.re)})).find(x=>x.m)
  return item.r.handler(request)
 }
 function send(row){return row}
`
const admin=`
 import { route as register } from "./registry.js";
 register(
   "GET",
   "/api/admin/orders",
   async () => { return listAll() }
 );
 function listAll(){return []}
`
function app(t,files={}){
 const root=mkdtempSync(join(tmpdir(),'registry-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,body] of Object.entries({
  'worker/index.js':entry,'worker/transport.js':controller,'worker/registry.js':registry,
  'worker/manager.js':admin,'worker/store.js':'export function readOne(id){return id}',
  'worker/never.js':"import {route} from './registry.js';route('POST','/api/unreachable',async()=>{});",
  'tests/demo.test.js':"route('POST','/api/fake',async()=>{})",...files})){
   const file=join(root,path)
   mkdirSync(dirname(file),{recursive:true})
   writeFileSync(file,body)
 }
 return root
}
test('HTTP worker discovery follows the dispatcher and side-effect imports without merging sibling callbacks',t=>{
 const root=app(t)
 const scan=scanProject(root)
 assert.equal(scan.operations.length,8)
 assert.equal(scan.callGraph.entries.length,8)
 assert.equal(scan.endpoints.filter(e=>e.registration?.throwStatus===410).length,2)
 assert.equal(scan.endpoints.filter(e=>e.registration?.throwStatus===403).length,2)
 assert.deepEqual(scan.architecture.roots.api,['worker'])
 assert.equal(scan.architecture.roots.job,undefined)
 const read=scan.operations.find(o=>o.path==='/api/orders/:id'&&o.method==='GET')
 const get=scan.callGraph.entries.find(e=>e.id===read.id)
 assert.equal(get.entryVia,'registered route')
 assert.ok(get.reachable.includes('worker/store.js#readOne'))
 assert.equal(scan.callGraph.entries.filter(e=>e.reachable.includes('worker/store.js#readOne')).length,1)
 assert.ok(scan.callGraph.entries.some(e=>e.reachable.includes('worker/manager.js#listAll')))
 assert.ok(scan.callGraph.entries.some(e=>e.reachable.includes('worker/transport.js#send')))
 const input={render:()=>({}),manifest:{rows:[]},inputs:new Map()}
 const impacted=path=>codeImpact(root,input,{},[path]).operations
 assert.deepEqual(impacted('worker/store.js').map(x=>x.id),[read.id])
 for(const file of ['index','registry','transport'])assert.equal(impacted('worker/'+file+'.js').length,8)
})
test('recorded worker contracts match a verb and normalized path per callback',t=>{
 const model={endpoints:['GET','POST','DELETE'].map(method=>({id:method,path:'/api/orders/[id]',kind:'api',method,source:'worker/transport.js'}))}
 const scan=scanProject(app(t),{model})
 assert.deepEqual(scan.declarations.map(d=>d.status),['matched','matched','method unconfirmed'])
 const get=scan.callGraph.entries.find(e=>e.id==='GET')
 const post=scan.callGraph.entries.find(e=>e.id==='POST')
 assert.notEqual(get.entry,post.entry)
 assert.ok(get.reachable.includes('worker/store.js#readOne'))
 assert.ok(!post.reachable.includes('worker/store.js#readOne'))
 assert.equal(scan.callGraph.entries.some(e=>e.id==='DELETE'),false)
})
test('untrusted route lookalikes, cross-product imports, unknown tables, conditional and duplicate handlers stay unconfirmed',t=>{
 for(const files of [{'worker/index.js':'export default {}'},{'worker/registry.js':'export function route(){}'},
  {'worker/transport.js':controller.replace('r.method===request.method','true')}]){
  assert.equal(scanRoutes(app(t,files)).endpoints.filter(e=>e.registration).length,0)
 }
 const other=scanRoutes(app(t),{product:p=>p.endsWith('manager.js')?'other':'.'})
 assert.ok(!other.endpoints.some(e=>e.route==='/api/admin/orders'))
 const extra=`
 // route('GET','/api/fake',async()=>{})
 const test="route('GET','/api/fake',async()=>{})";
 route("GET", "/api/orders/:other", async () => {});
 if (enabled) route("GET","/api/conditional",async()=>{});
 route("POST",dynamic,async()=>{});
 route("GET","/api/secret?token=do-not-copy",async()=>{});
 for(const path of choices){route("GET", path,async()=>{})}
 function nested(route){route('GET','/api/fake',async()=>{})}
 throw Error('this source must not execute')
 `
 const result=scanRoutes(app(t,{'worker/transport.js':controller+extra}))
 assert.equal(result.endpoints.filter(e=>e.registration).length,7)
 assert.ok(!JSON.stringify(result).includes('do-not-copy'))
 assert.ok(result.limits.some(l=>l.includes('ambiguous')))
})
test('authentication scope and landing labels are distinct, while saved IDs take precedence',t=>{
 const root=app(t,{'src/App.jsx':`if(path==="/"){};if(path==="/home"){};if(path==="/sign-in"){};if(path==="/admin/sign-in"){}`,
  'src/pages/Example.jsx':'export default function Example(){}','package.json':'{"devDependencies":{"vite":"1"}}'})
 const scan=scanProject(root)
 const owner=path=>scan.features.find(f=>f.routes.includes(path))
 assert.notEqual(owner('/sign-in').id,owner('/admin/sign-in').id)
 assert.notEqual(owner('/').name,owner('/home').name)
 assert.deepEqual(scan.architecture.roots.web,['src'])
 const model={features:[{id:'KEEP',name:'Identity'}],screens:['/sign-in','/admin/sign-in'].map((route,i)=>({id:'x'+i,route,featureIds:['KEEP']}))}
 assert.deepEqual(scanProject(root,{model}).features.map(f=>f.id),['KEEP'])
})

test('equal local helper names resolve within their own handler and parent function only',t=>{
 const code=controller+`
 function summary(entries){
   const scale=([num,max])=>max?num/max:0
   return entries.map(entry=>({pct:scale(entry)}))
 }
 function detail(entries){
   const scale=(n)=>n*100
   return entries.map(entry=>({pct:scale(entry)}))
 }
 route("GET","/api/summary",async ({rows})=>{
  const format=(n)=>n.toString()
  return summary(rows).map(n=>format(n))
 });
 route("GET","/api/detail",async ({rows})=>{
  const format=(n)=>Math.abs(n)
  return detail(rows).map(n=>format(n))
 });
 route("GET","/api/unbound",async ()=>{return format(0)})
 `
 const scan=scanProject(app(t,{'worker/transport.js':code}))
 const entry=path=>scan.callGraph.entries.find(e=>e.id===scan.operations.find(o=>o.path===path).id)
 const helpers=path=>entry(path).reachable.filter(k=>/#(?:scale|format)@/.test(k))
 for(const path of ['/api/summary','/api/detail']){
  assert.equal(helpers(path).length,2)
  assert.ok(!entry(path).limits)
 }
 assert.equal(new Set([...helpers('/api/summary'),...helpers('/api/detail')]).size,4)
 assert.equal(helpers('/api/unbound').length,0)
 assert.ok(entry('/api/unbound').limits.includes('Unresolved local call'))
})
test('the exported binding remains separate from a nested shadow and an unknown parameter',t=>{
 const code=controller+`
 function render(n){ return send(n) }
 route('GET','/api/global',async()=>{return render(0)});
 route('POST','/api/local',async()=>{
   const render=(n)=>readOne(n)
   return render(1)
 });
 function call(render){return render(1)}
 route('GET','/api/boundary',async()=>{return call(null)})
 `
 const scan=scanProject(app(t,{'worker/transport.js':code}))
 const entry=p=>scan.callGraph.entries.find(e=>e.id===scan.operations.find(o=>o.path===p).id)
 assert.ok(entry('/api/global').reachable.includes('worker/transport.js#send'))
 assert.ok(entry('/api/local').reachable.includes('worker/store.js#readOne'))
 assert.ok(!entry('/api/local').reachable.includes('worker/transport.js#send'))
 assert.ok(!entry('/api/boundary').reachable.includes('worker/transport.js#send'))
 assert.ok(entry('/api/boundary').limits?.length)
})

test('adjacent worker calls without semicolons are distinct from control-flow bodies',t=>{
 const source=controller+`
  route('GET','/api/first',async()=>{return send(1)})
  route('GET','/api/second',async()=>{return send(2)})
  if(enabled)
   route('GET','/api/conditional',async()=>{})
  for (const item of items)
   route('GET','/api/variable',async()=>{})
 `
 const paths=scanRoutes(app(t,{'worker/transport.js':source})).endpoints.map(e=>e.route)
 assert.ok(paths.includes('/api/first')&&paths.includes('/api/second'))
 assert.ok(!paths.includes('/api/conditional')&&!paths.includes('/api/variable'))
})

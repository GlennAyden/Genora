import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {scanProject} from './scan-project.mjs'
import {importGate} from './import-readiness.mjs'

const file='app/api/billing/route.ts'
function sample(t,handler,files={},op={}){
 const root=mkdtempSync(join(tmpdir(),'genora-traces-'))
 t.after(()=>rmSync(root,{force:true,recursive:true}))
 for(const [key,body] of Object.entries({[file]:handler,...files})){
  mkdirSync(dirname(join(root,key)),{recursive:true})
  writeFileSync(join(root,key),body)
 }
 const model={id:'Test',features:[{id:'F',name:'Billing'}],endpoints:[{id:'Op',featureIds:['F'],source:file,method:'GET',path:'/api/billing',...op}]}
 return options=>scanProject(root,{model,...options})
}
const chain=n=>Array.from({length:n},(_,i)=>'function f'+i+'(){return '+(i+1<n?'f'+(i+1)+'()':'1')+'}').join('\n')
test('wide operation expands on demand and retains four edges to the same helper',t=>{
 const spokes=Array.from({length:60},(_,i)=>'s'+i)
 const code='export function GET(){'+spokes.map(s=>s+'()').join(';')+'}\n'+
  spokes.map((s,i)=>'function '+s+'(){a'+i+'()} function a'+i+'(){'+(i>55?'send()':'')+'}').join('\n')+
  '\nfunction send(){} export function POST(){return true}'
 const {callGraph:g}=sample(t,code,{},{handler:'send'})()
 const entry=g.entries.find(e=>e.id==='Op')
 assert.equal(entry.budget.mode,'adaptive')
 assert.ok(entry.budget.used>96)
 assert.equal(entry.handlers[0].status,'reached')
 assert.equal(g.functions.filter(f=>f.calls.some(c=>c.to.endsWith('#send'))).length,4)
 assert.equal(g.entries.find(e=>e.id!=='Op').budget.mode,'base')
 assert.equal(g.frontier.length,0)
})
test('deep selection extends one operation and keeps the other frontier intact',t=>{
 const run=sample(t,'export function GET(){return f0()} export function POST(){return f0()}\n'+chain(13),{},{handler:'f12'})
 const prior=run(),first=prior.callGraph
 assert.equal(first.entries[0].handlers[0].status,'incomplete')
 assert.ok(first.frontier.some(f=>f.operationId==='Op'&&f.from.endsWith('#f9')&&f.to.endsWith('#f10')&&f.line>0))
 const deep=run({deep:['Op'],previous:prior})
 const [selected,other]=deep.callGraph.entries
 assert.equal(selected.handlers[0].status,'reached')
 assert.equal(selected.budget.mode,'deep')
 assert.equal(other.budget.mode,'adaptive')
 assert.ok(!other.reachable.includes(file+'#f12'))
 assert.ok(deep.callGraph.frontier.every(f=>f.operationId===other.id))
 assert.ok(deep.comparison.counts.uncertain>0)
 const ids=new Set(deep.callGraph.functions.map(f=>f.path+'#'+f.symbol))
 assert.ok(deep.callGraph.functions.every(f=>f.calls.every(c=>ids.has(c.to))))
 assert.throws(()=>run({deep:['unknown']}),/operation ID/)
 assert.throws(()=>run({deep:Array.from({length:33},(_,i)=>String(i))}),/32/)
})
test('a callable local import blocks only its caller; unused and type imports are not executed',t=>{
 const scan=sample(t,`import {missing} from './not-in-inventory'
 import type {NoType} from './private'
 import {unused} from './unused'
 export function GET(){return missing()}
 export function POST(){return true}`,{},{handler:'missing'})()
 const g=scan.callGraph
 assert.deepEqual(g.diagnostics.incomplete,['Op'])
 assert.equal(g.frontier.length,1)
 const [edge]=g.frontier
 assert.equal(edge.reasonCode,'not-in-inventory')
 assert.equal(edge.symbol,'missing')
 assert.equal(edge.importLine,1)
 assert.equal(edge.line,4)
 assert.doesNotMatch(JSON.stringify(g),/\.\/private|\.\/not-in-inventory/)
 assert.equal(g.entries[0].handlers[0].status,'incomplete')
 const gate=importGate({gaps:[],notes:[],levels:{recorded:{},relationships:{},declarations:{},architecture:{},evidence:{}}},[],scan)
 assert.equal(gate.levels.relationships.paths.frontierCount,1)
 assert.equal(gate.status,'review')
})
test('framework -> options -> adapter -> callback remains a possible business path',t=>{
 const scan=sample(t,`import Auth from "next-auth"
 import {authOptions} from "./options"
 const dispatch=Auth(authOptions)
 export function GET(req){return dispatch(req)}`,{
  'app/api/billing/options.ts':`import {registerMember} from "./accounts"
  function LocalAdapter(){return {async createUser(input){return registerMember(input)}}}
  export const authOptions: Config={adapter:LocalAdapter()}`,
  'app/api/billing/accounts.ts':'export function registerMember(a){return db.member.create(a)}'
 },{handler:'registerMember'})()
 const [row]=scan.callGraph.entries
 assert.equal(row.handlers[0].status,'callback')
 assert.ok(row.reachable.some(x=>x.endsWith('#LocalAdapter.createUser')))
 assert.ok(row.limits.includes('Framework dispatch requires review'))
 assert.ok(row.effects.some(x=>x.from.endsWith('#registerMember')&&x.data.length===1))
})
test('named cache and middleware dispatch are retained; unknown wrappers do not prove a target',t=>{
 const run=sample(t,`import {load} from './service'
 export const GET=withAuth(settings,load)`,{
  'app/api/billing/service.ts':'function query(){} export const load=withCache(store,"name",query)'
 },{handler:'query'})
 const scan=run()
 assert.equal(scan.callGraph.entries[0].handlers[0].status,'callback')
 assert.deepEqual(scan.callGraph.functions.flatMap(f=>f.calls.map(c=>c.via)),['middleware','cache'])
 const unknown=sample(t,'export function GET(){return 0} function other(){}',{},{handler:'other'})()
 assert.equal(unknown.callGraph.entries[0].handlers[0].status,'not reached')
})
test('request and payload conditions remain separate from the scope-filtered operation and data',t=>{
 const run=sample(t,`export function GET(req){
 const slim=req.nextUrl.searchParams.get('scope')==='slim'
 if(slim)return db.bill.findMany({})
 return expensive()
 }
 function expensive(){return db.detail.findMany({})}`,{
  'app/page.tsx':`export default function Page(){
   if(bad)return null;
   fetch('/api/billing?scope=slim',{body:JSON.stringify({
     ...(on ? { includePrices:true } : {})
   })})}`
 })
 const result=run({model:{features:[{id:'F',name:'Bills'}],
  screens:[{id:'P',featureIds:['F'],source:'app/page.tsx',route:'/'}],
  endpoints:[{id:'Op',source:file,path:'/api/billing',method:'GET',contract:'scope=slim',featureIds:['F'],handler:'bill.findMany'}]}})
 const [row]=result.callGraph.entries
 assert.deepEqual(row.request,{scope:'slim'})
 assert.equal(row.callers[0].conditionLine,2)
 assert.equal(row.callers[0].payloadConditions[0].line,4)
 assert.equal(row.handlers[0].status,'reached')
 assert.equal(row.reachable.length,1)
 assert.equal(row.excluded[0].to,file+'#expensive')
 assert.ok(result.callGraph.functions.some(f=>f.symbol==='expensive'))
 assert.ok(result.callGraph.functions.find(f=>f.symbol==='GET').calls.some(c=>c.to===file+'#expensive'))
 assert.deepEqual(row.effects[0].data,[0])
 assert.ok(run().callGraph.entries[0].reachable.includes(file+'#expensive'))
})
test('a server page can reach a registered handler without being counted as a method match',t=>{
 const page='app/detail/page.tsx'
 const scan=sample(t,'export function GET(){}',{[page]:'export default function Page(){readItem()} function readItem(){}'},
  {source:page,path:'/detail',handler:'readItem'})()
 assert.equal(scan.declarations[0].status,'page')
 assert.equal(scan.callGraph.entries[0].entryVia,'page')
 assert.equal(scan.callGraph.entries[0].handlers[0].status,'reached')
})
test('repository discovery follows an asserted contract with no room or pre-existing service map',t=>{
 const run=sample(t,"import {calculateBill} from './math'; export function GET(){return calculateBill()}",{
  'app/api/billing/math.ts':'export function calculateBill(){return db.invoice.findFirst({})}',
  'billing.test.ts':"import {calculateBill} from './app/api/billing/math';it('math',()=>expect(calculateBill()).toBeDefined())"
 })
 const result=run({model:{}})
 assert.equal(result.scope,'repository')
 assert.ok(result.tests[0].proposals?.length)
 assert.equal(result.tests[0].assertions[0].symbol,'calculateBill')
 assert.ok(result.tests[0].basis!=='recorded')
 assert.ok(result.features.every(f=>f.signal==='candidate'))
})

test('platform libraries are not missing project imports',t=>{
 const scan=sample(t,`import {createHash} from 'node:crypto'
 import {join} from 'node:path'
 export function GET(){return createHash(join('a','b'))}`)()
 assert.deepEqual(scan.callGraph.diagnostics.incomplete,[])
 assert.deepEqual(scan.callGraph.frontier,[])
})

test('a large, deep multi-module fan-out earns a bounded final expansion',t=>{
 const files={}
 for(let i=0;i<40;i++)files['app/api/billing/p'+i+'.ts']='export '+chain(10)
 const header=Array.from({length:40},(_,i)=>"import {f0 as start"+i+"} from './p"+i+"'").join('\n')
 const fanout=Array.from({length:40},(_,i)=>"start"+i+"()").join(';')
 const scan=sample(t,header+'\nexport function GET(){'+fanout+'}',files)()
 const [op]=scan.callGraph.entries
 assert.equal(op.budget.mode,'adaptive')
 assert.equal(op.budget.used,401)
 assert.ok(op.budget.visits<scan.callGraph.budget.deepVisits)
 assert.equal(op.limits,undefined)
})

test('invoked closures are traced but unproven schedulers and member callbacks stay open',t=>{
 const run=sample(t,`function invoke<T>(cb:()=>T):T{try{return cb()}catch(err){throw err}}
 function seen(){} function checked(){} function pending(){}
 export function GET(){
  void (async()=>{await seen()})()
  invoke(()=>{checked()})
  schedule(()=>{pending()})()
  object.invoke(()=>{pending()})
 }`)
 const g=run().callGraph,op=g.entries.find(e=>e.id==='Op')
 assert.ok(op.reachable.includes(file+'#seen'))
 assert.ok(op.reachable.includes(file+'#checked'))
 assert.ok(!op.reachable.includes(file+'#pending'))
 assert.equal(g.frontier.filter(f=>f.symbol==='pending'&&f.reason==='Unknown callback').length,2)
})

test('relation writes retain the parent, location and guard without literal payloads',t=>{
 const g=sample(t,`export function GET(){
  database.account.create({data:{
   name: "no data here",
   ...(intent && allowed ? { grants:{create:payload} }:{}),
   profile:{connect:{id:5}}
  }})
  tx.user.update({data:{...(allowed&&{notes:{create:notes}})}})
  console.log({data:{items:{create:payload}}})
  db.items.findMany({where:{notes:{create:payload}}})
 }`)().callGraph
 const fn=g.functions.find(f=>f.symbol==='GET')
 const writes=fn.data.filter(x=>x.nested)
 assert.deepEqual(writes.map(x=>[x.parentEntity,x.entity,x.operation,x.line,x.conditionLine]),[
  ['account','grants','create',4,4],['account','profile','connect',5,undefined],['user','notes','create',7,7]])
 assert.equal(writes[0].parentLine,2)
 assert.equal(writes[0].conditional,true)
 assert.ok(!JSON.stringify(g).includes('no data here'))
 assert.ok(g.entries[0].effects[0].data.includes(fn.data.indexOf(writes[0])))
})

test('detail caps and filtered imports report distinct line-specific stops',t=>{
 const handler="import {guard} from './credentials'\nexport function GET(){guard();\n"+'if(ok) return false;\n'.repeat(98)+'}'
 const g=sample(t,handler,{'app/api/billing/credentials.ts':'export function guard(){}'})().callGraph
 assert.equal(g.frontier.find(f=>f.reason==='Rule detail limit reached.')?.line,99)
 assert.ok(g.frontier.some(f=>f.reasonCode==='filtered-path'&&f.reason==='Source excluded by discovery policy'))
})

test('a deep cross-module path with few visits expands while keeping the visit limit',t=>{
 const files={}
 for(let i=0;i<12;i++){
  files['app/api/billing/m'+i+'.ts']=i===11?'export function f11(){}':
   "import {f"+(i+1)+"} from './m"+(i+1)+"'\nexport function f"+i+"(){f"+(i+1)+"()}"
 }
 const op=sample(t,"import {f0} from './m0'\nexport function GET(){f0()}",files)().callGraph.entries[0]
 assert.ok(op.reachable.some(k=>k.endsWith('#f11')))
 assert.equal(op.budget.visits,96)
})

test('a shared shell cannot supply ownership and scoped pages still count all direct consumers',t=>{
 const files={'app/Shell.tsx':"export function Shell(){fetch('/api/count')}",
 'app/api/count/route.ts':'export function GET(){}',
 'app/api/contact/route.ts':'export function POST(){}',
 'app/api/other/route.ts':'export function GET(){}',
 'app/server.ts':'export function changed(){}'}
 for(let i=0;i<6;i++)files['app/p'+i+'/page.tsx']=`
 import {Shell} from '../Shell'
 import {changed} from '../server'
 import {useEffect} from 'react'
 export default function Profile(){
  useEffect(()=>{if(!allowed)return;
   fetch('/api/contact',{method:'POST'})
  },[])
  changed()
  fetch('/api/other')
  return <Shell/>
 }`
 const scan=sample(t,"import {changed} from '../../server'\nexport function GET(){changed()}",files)({model:{
  id:'App',features:[{id:'F',name:'Preferences'}],screens:[{id:'S',featureIds:['F'],name:'Preferences',route:'/p0',source:'app/p0/page.tsx'}]}})
 const ids=Object.fromEntries(scan.operations.map(r=>[r.path,r.id]))
 const site=path=>scan.callGraph.entries.find(e=>e.id===ids[path])?.callers?.[0]
 const rel=path=>scan.relationships.find(r=>r.id===ids[path])
 assert.equal(site('/api/count')?.consumers,6)
 assert.equal(site('/api/count')?.shared,true)
 assert.ok(!rel('/api/count')?.proposals?.some(p=>p.journey?.shared===false))
 assert.ok(!rel('/api/count')?.proposals?.some(p=>p.basis==='HTTP caller'))
 assert.ok(rel('/api/other')?.proposals?.some(p=>p.basis==='HTTP caller'))
 assert.ok(site('/api/contact')?.effectLine&&site('/api/contact')?.conditionLine)
 assert.ok(!rel('/api/contact')?.proposals?.some(p=>p.classification==='direct'))
 assert.ok(scan.callGraph.pageDependencies.some(d=>d.to==='app/server.ts#changed'&&d.featureIds.includes('F')))
 assert.equal(scan.testMapping.find(t=>t.featureId==='F').status,'unknown')
})

test('data hooks follow named and aliased literal routes with a location and a matching method only',t=>{
 const model={id:'Test',features:[{id:'F',name:'Billing'}],
  endpoints:[{id:'Op',featureIds:['F'],source:file,method:'GET',path:'/api/billing'}],
  screens:[{id:'S',featureIds:['F'],source:'app/page.tsx',route:'/'}]}
 const scan=sample(t,'export function GET(){return true}',{
  'app/page.tsx':[
   'import {url as endpoint,unresolved,dynamic,hidden,foreign} from "./model"',
   'const local="/api/billing";',
   'function Page(){',
   ' useAdminData<Summary[]>(endpoint);',
   ' fetch(local);',
   ' useData(id ? endpoint + "/" + id : null);',
   ' useData(unresolved);useData(dynamic);useData(hidden);useData(foreign);',
   ' fetch(endpoint,{method:"POST"});fetch(endpoint,options);',
   '}'
  ].join('\n'),
  'app/model.ts':[
   'const hidden="/api/billing";',
   'export const url="/api/billing";',
   'export const dynamic="/api/billing"+suffix;',
   'export const foreign="/api/other";'
  ].join('\n')
 })({model})
 const row=scan.callGraph.entries.find(e=>e.id==='Op')
 assert.deepEqual((row.callers||[]).map(s=>[s.line,s.routeSource]),[
  [4,{path:'app/model.ts',line:2}],[5,{path:'app/page.tsx',line:2}]])
})
test('a parameter or local binding that shadows a named route keeps it unresolved',t=>{
 for(const fn of ['function Page(url){useData(url)}','const Page=()=>{const url=other;fetch(url)}',
  'function Page({link:url}){fetch(url)}','function Page(){const {name,url}=other;fetch(url)}']){
  const scan=sample(t,'export function GET(){return true}',{
   'app/page.tsx':'import {url} from "./model";'+fn,'app/model.ts':'export const url="/api/billing";'
  })({model:{id:'Test',features:[{id:'F',name:'Billing'}],
   endpoints:[{id:'Op',featureIds:['F'],source:file,method:'GET',path:'/api/billing'}],
   screens:[{id:'S',featureIds:['F'],source:'app/page.tsx',route:'/'}]}})
  assert.equal(scan.callGraph.entries.find(e=>e.id==='Op').callers,undefined)
 }
})

// Keep all input synthetic. Caller selection spans the screen, local modules,
// resolved operation path and handler selector, so exercise them together.
function callerFixture(t,files,operations,views=['app/page.tsx']){
 const handlers='export function GET(){} export function POST(){} export function PUT(){} export function PATCH(){} export function DELETE(){}'
 const detail='app/api/billing/[id]/route.ts'
 const model={id:'App',features:[{id:'F',name:'Billing'}],
  screens:views.map((source,i)=>({id:'S'+i,source,featureIds:['F'],route:'/view'+i})),
  endpoints:operations.map(([id,method,single,action])=>({id,method,action,featureIds:['F'],
   source:single?detail:file,path:'/api/billing'+(single?'/[id]':'')}))}
 const result=sample(t,handlers,{[detail]:handlers,...files})({model})
 return id=>{
  const entry=result.callGraph.entries.find(e=>e.id===id)
  assert.ok(entry,'missing test operation '+id)
  return entry.callers||[]
 }
}

test('a rendered literal lazy tab adds a separate shared screen hint without inventing more HTTP locations',t=>{
 const callers=callerFixture(t,{
  'app/page.tsx':"import Monitor from './Monitor'; export default function Page(){return <Monitor/>}",
  'app/Monitor.tsx':[
   "import load from 'next/dynamic'",
   "const Tab=load(()=>import('./Tab'),{ssr:false})",
   "const Unused=load(()=>import('./Unused'))",
   "const Computed=load(()=>import('./Unused'+suffix))",
   "const Hidden=load(()=>import('./credentials'))",
   'export default function Monitor(){return <><Tab/><Computed/><Hidden/></>}'
  ].join('\n'),
  'app/Tab.tsx':"import Filter from './Filter'; export default function Tab(){return <Filter/>}",
  'app/Unused.tsx':"export default function Unused(){fetch('/api/billing')}",
  'app/credentials.tsx':"export default function Hidden(){fetch('/api/billing')}",
  'app/Filter.tsx':"export default function Filter(){useAdminData('/api/billing')}",
  'app/sales/page.tsx':"import Filter from '../Filter'; export default function Sales(){return <Filter/>}"
 },[['list','GET']],['app/page.tsx','app/sales/page.tsx'])
 const sites=callers('list')
 assert.equal(sites.length,2)
 assert.deepEqual([...new Set(sites.map(s=>s.path+':'+s.line))],['app/Filter.tsx:1'])
 const lazy=sites.find(s=>s.screen==='app/page.tsx')
 assert.equal(lazy?.shared,true)
 assert.equal(lazy.consumers,2)
 assert.ok(sites.some(s=>s.screen==='app/sales/page.tsx'))
})

test('the invoked named hook selects only literal methods passed to its local helper',t=>{
 const callers=callerFixture(t,{
  'app/page.tsx':"import {useInvoices as useDataView,useOthers} from './hook';export default function Page(useOthers){useDataView();useOthers()}",
  'app/hook.ts':[
   'const endpoint="/api/billing";',
   'async function send(method:"GET"|"POST"){return fetch(endpoint,{method,cache:"no-store"})}',
   'export function useInvoices(){',
   ' useCache([endpoint,id],()=>send("GET"));',
   ' const issue=useCallback(async()=>mutate(await send("POST"),false),[]);',
   ' send(input);send("DELETE"+suffix);client.send("PUT");',
   ' return issue',
   '}',
   'export function useOthers(){send("DELETE");fetch(endpoint,{method:"PUT"})}'
  ].join('\n')
 },[['status','GET'],['issue','POST'],['missing','DELETE'],['unused','PUT']])
 for(const [id,invocation] of [['status',4],['issue',5]]){
  assert.deepEqual(callers(id).map(s=>[s.path,s.line,s.invocationLine,s.screen,s.routeSource]),[
   ['app/hook.ts',2,invocation,'app/page.tsx',{path:'app/hook.ts',line:1}]])
 }
 assert.deepEqual(callers('missing'),[])
 assert.deepEqual(callers('unused'),[])
})

test('a composed encoded segment preserves the effect and separates actions on one POST route',t=>{
 const callers=callerFixture(t,{'app/page.tsx':[
  'import {useEffect} from "react";',
  'export default function Page({slug}){',
  ' const url="/api/billing/"+encodeURIComponent(slug);',
  ' useEffect(()=>{if(!allowed)return;',
  ' fetch(url,{method:"POST",body:JSON.stringify({action:"visit",token:"NEVER_LEAK"})})},[url]);',
  ' function start(){fetch(url,{method:"POST",body:JSON.stringify({action:"start"})})}',
  ' fetch(url,{method:"POST",body:JSON.stringify({action:input})});',
  ' fetch("/api/billing/"+compute(),{method:"POST",body:JSON.stringify({action:"start"})});',
  ' fetch(url,{method:"POST",body:JSON.stringify({action:"start",...other})});',
  '}'
 ].join('\n')},[['visit','POST',true,'visit'],['start','POST',true,'start'],['other','POST',true,'other']])
 const sites=[...callers('visit'),...callers('start')]
 assert.deepEqual(sites.map(s=>[s.line,s.effectLine,s.context?.action,s.routeSource?.line]),[[5,4,'visit',3],[6,undefined,'start',3]])
 assert.deepEqual(callers('other'),[])
 assert.doesNotMatch(JSON.stringify(sites),/NEVER_LEAK|token/)
})

test('a conditional route and verb use the same guard, never the cross-product of create and edit',t=>{
 const callers=callerFixture(t,{
  'app/model.ts':'export const api="/api/billing";',
  'app/page.tsx':[
   'import {api as base} from "./model";',
   'export default function Page({current,id}){',
   ' const detail=useAdminData<Item>(id ? base + "/" + id + "?" + query : null);',
   ' const endpoint=current ? `${base}/${current.id}` : base;',
   ' const save=useAdminAction<unknown,Item>(endpoint,{method:current ? "PUT" : "POST"});',
   ' const toggle=useAdminAction<unknown,Pick<Item,"status">>(endpoint,{method:"PATCH"});',
   ' const unrelated=useAdminAction(endpoint,{method:other ? "POST":"PUT"});',
   ' function update(){save.execute({...fields})}',
   ' function pause(){if(!current || stopped)return; toggle.execute({action:"pause"})}',
   ' function stop(){if(!current)return; toggle.execute({action:"stop"})}',
   ' function unsafe(){unrelated.execute({})}',
   '}'
  ].join('\n')
 },[['detail','GET',true],['create','POST'],['edit','PUT',true],['badEdit','PUT'],['badCreate','POST',true],
  ['pause','PATCH',true,'pause'],['stop','PATCH',true,'stop'],['badPatch','PATCH']])
 assert.deepEqual(callers('detail').map(s=>[s.line,s.conditionLine,s.routeSource]),[[3,3,{path:'app/model.ts',line:1}]])
 for(const id of ['create','edit'])assert.deepEqual(callers(id).map(s=>[s.line,s.invocationLine]),[[5,8]])
 for(const [id,n] of [['pause',9],['stop',10]])assert.deepEqual(callers(id).map(s=>[s.line,s.invocationLine,s.context?.action]),[[6,n,id]])
 for(const id of ['badEdit','badCreate','badPatch'])assert.deepEqual(callers(id),[])
})

test('an action hook follows the unmodified submitted body and leaves mutable or overwritten actions unassigned',t=>{
 const callers=callerFixture(t,{
  'app/model.ts':'export const api="/api/billing";',
  'app/page.tsx':[
   'import {api} from "./model";',
   'export default function Page({detail}){',
   ' const action=useAdminAction(api+"/"+detail.item.id,{method:"PATCH"});',
   ' async function submit(body:unknown,message:string){await action.execute(body)}',
   ' const [operation,setOperation]=useState("rotate");',
   ' submit({action:operation},"ok");',
   ' submit({action:"review",note},"ok");',
   ' submit({action:"verify",proof:fields.get("proof")},"ok");',
   ' submit({action:"rotate",...unknown},"ok");',
   ' submit({action:"rotate",action:"review"},"ok");',
   ' const idle=useAdminAction(api+"/"+detail.item.id,{method:"PATCH"});',
   ' const unknown=useAdminAction(api+"/"+detail.item.id,options);unknown.execute({action:"rotate"});',
   ' const implicit=useAdminAction(api+"/"+detail.item.id);implicit.execute({action:"rotate"});',
   ' return history.map(({id,action:event})=>event);',
   '}'
  ].join('\n')
 },[['review','PATCH',true,'review'],['verify','PATCH',true,'verify'],['rotate','PATCH',true,'rotate'],['default','POST',true,'rotate']])
 for(const [id,n] of [['review',7],['verify',8]])assert.deepEqual(callers(id).map(s=>[s.line,s.invocationLine,s.context?.action]),[[3,n,id]])
 for(const id of ['rotate','default'])assert.deepEqual(callers(id),[])
})

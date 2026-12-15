import test from 'node:test'
import assert from 'node:assert/strict'
import {backendPaths} from './backend-paths.mjs'

const head='api/items.ts#POST',child='lib/update.ts#save',other='lib/update.ts#erase'
const root={path:'api/items.ts',symbol:'POST',line:5,calls:[{line:9,to:child},{line:10,to:other},{line:11,to:child}],
 rules:[{line:6,conditionLine:6,kind:'early return',status:403},{line:8,kind:'throw'}]}
const fn={path:'lib/update.ts',symbol:'save',line:15,data:[
 {line:16,entity:'order',operation:'findUnique'},{line:17,entity:'order',operation:'update'},
 {line:18,entity:'order',operation:'deleteMany'}]}
const erase={path:'lib/update.ts',symbol:'erase',data:[{line:21,entity:'line',operation:'delete'}]}
const entry={id:'API-edit',entry:head,reachable:[head,child],action:'edit',filtered:2,entryVia:'middleware',
 effects:[{from:head,rules:[0]},{from:child,data:[0,1]}],excluded:[{from:head,to:child,line:11}]}
const sample=()=>({declarations:[{id:'API-edit',status:'matched'}],callGraph:{functions:[root,fn,erase],entries:[entry]}})

test('operation-local references exclude sibling effects and same-target calls at other sites',()=>{
 const scan=sample(),before=structuredClone(scan)
 const {steps,limits}=backendPaths(scan).operations[0]
 assert.deepEqual(scan,before)
 assert.deepEqual(limits,[])
 assert.deepEqual(steps.filter(s=>s.kind==='service').map(s=>[s.from,s.to,s.source]),[[head,child,'api/items.ts:9']])
 assert.deepEqual(steps.filter(s=>s.kind==='query').map(s=>[s.action,s.from,s.to]),[['read','order',child],['update',child,'order']])
 assert.ok(steps.some(s=>s.kind==='middleware'))
 assert.deepEqual(steps.filter(s=>s.kind==='error').map(s=>s.label),['Conditional early return · HTTP 403'])
 assert.equal(backendPaths({...scan,callGraph:{functions:[root,fn],entries:[{...entry,effects:undefined}]}})
  .operations[0].steps.some(s=>s.kind==='query'||s.kind==='error'),false)
})

test('ambiguous declarations, unresolved handlers and unproven selectors never invent operation effects',()=>{
 const scan=sample()
 scan.declarations[0].status='ambiguous'
 const row=backendPaths(scan).operations[0]
 assert.equal(row.steps.length,0)
 assert.ok(row.limits.length)
 scan.callGraph.entries=[{...entry,id:'API-other',limits:['Shared method without action selector']}]
 scan.callGraph.diagnostics={missing:[{id:'API-missing'}]}
 const [shared,missing]=backendPaths(scan).operations
 assert.ok(shared.limits.length&&missing.limits.length)
 assert.ok(!shared.steps.some(s=>s.kind==='query'||s.kind==='service'))
 assert.deepEqual(missing.steps,[])
 assert.ok(backendPaths({}).limits.length)
})

test('evidence for a registered dispatch, CRUD and errors does not expose payload values',()=>{
 const data=['createMany','delete','upsert','findFirstOrThrow'].map((operation,i)=>({entity:'invoice',operation,line:7+i}))
 data.push({operation:'insert',entity:'db'},{operation:'delete',entity:'members',nested:true})
 const source={...root,calls:[],data,rules:[{line:6,kind:'throw',status:405,code:'PRIVATE_VALUE'},{line:9,kind:'early return'}]}
 const operation={id:'API-registered',entry:head,reachable:[head],methodGuard:{path:'api/router.ts',line:3},
  registration:{entry:'api/index.ts',entryLine:12,throwStatus:405},
  callers:[{path:'ui/order.ts',screen:'ui/order.ts',line:3,payload:'PRIVATE_VALUE'},{shared:true,path:'ui/common.ts'}]}
 const result=backendPaths({callGraph:{entries:[operation],functions:[source]}})
 const {steps}=result.operations[0]
 assert.equal(steps.filter(s=>s.kind==='error'&&s.label.includes('405')).length,1)
 assert.ok(steps.some(s=>s.kind==='response'))
 assert.ok(steps.some(s=>s.kind==='middleware'&&s.source==='api/router.ts:3'))
 assert.ok(steps.some(s=>s.kind==='request'&&s.from==='ui/order.ts'&&s.to===head))
 assert.deepEqual(steps.filter(s=>s.kind==='query').map(s=>s.action),['create','delete',undefined,'read'])
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_VALUE|members|common\.ts/)
})

test('bounded cycle and long paths report truncation, even for highly connected graphs',()=>{
 const calls=Array.from({length:94},(_,i)=>({to:head,line:10+i}))
 const results=backendPaths({callGraph:{entries:[entry],functions:[{...root,calls}]}})
 assert.equal(results.operations[0].steps.length,80)
 assert.ok(results.operations[0].limits.length)
})

test('a saturated operation keeps direct queries and complete service paths only for its active selector',()=>{
 const bridge='lib/update.ts#prepare',helper='lib/update.ts#format'
 const calls=Array.from({length:94},(_,i)=>({to:helper,line:10+i}))
 calls.push({to:child,line:111},{to:bridge,line:112})
 const handler={...root,calls,data:[{entity:'product',operation:'findUnique',line:115},
  {entity:'product',operation:'delete',line:116}]}
 const operation={...entry,reachable:[head,helper,bridge,child,other],
  effects:[{from:head,data:[0]},{from:child,data:[1],conditionalData:[1]},{from:other,data:[0]}],
  excluded:[{from:head,to:child,line:111}]}
 const scan={callGraph:{entries:[operation],functions:[handler,fn,erase,
  {path:'lib/update.ts',symbol:'format',calls:[{to:head,line:30}]},
  {path:'lib/update.ts',symbol:'prepare',calls:[{to:child,line:31}]}]}}
 const row=backendPaths(scan).operations[0]
 assert.deepEqual(row,backendPaths(scan).operations[0])
 assert.equal(row.steps.length,80)
 assert.ok(row.limits.includes('Operation step limit reached.'))
 assert.deepEqual(row.steps.slice(0,3).map(s=>s.kind),['request','middleware','handler'])
 assert.deepEqual(row.steps.filter(s=>s.kind==='query').map(s=>[s.label,s.from,s.to]),[
  ['product.findUnique','product',head],['Conditional order.update',child,'order']])
 assert.deepEqual(row.steps.filter(s=>s.kind==='service'&&s.to!==helper).map(s=>[s.from,s.to]),
  [[head,bridge],[bridge,child]])
})

test('adding evidence to the canvas does not displace error branches in an existing mixed summary',()=>{
 const handler={...root,calls:[{to:child,line:4}],data:[{operation:'count',entity:'order',line:5}],
  rules:[{kind:'throw',line:7,status:400},{kind:'early return',line:10}]}
 const data=Array.from({length:90},(_,i)=>({operation:'count',entity:'order',line:12+i}))
 const op={...entry,reachable:[head,child],effects:[{from:head,rules:[0,1],data:[0]},{from:child,data:data.map((_,i)=>i)}]}
 const scan={callGraph:{entries:[op],functions:[handler,{...fn,calls:[],data}]}}
 const extra=new Map(),report=backendPaths(scan,extra)
 assert.deepEqual(report,backendPaths(scan))
 const {steps}=report.operations[0]
 assert.equal(steps.length,80)
 assert.ok(steps.some(s=>s.kind==='error'&&s.label.includes('400')))
 assert.ok(steps.some(s=>s.kind==='response'))
 const all=[...steps,...extra.get(op.id)]
 assert.equal(all.filter(s=>s.kind==='query').length,91)
 assert.equal(new Set(all.map(s=>JSON.stringify(s))).size,all.length)
})

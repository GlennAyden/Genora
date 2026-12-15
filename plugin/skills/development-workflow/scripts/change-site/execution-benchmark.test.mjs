import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {scanProject} from './scan-project.mjs'

// Ground truth is written independently of the scanner. Add a layout and its
// exact edge sets below. An omitted edge is a negative, including extra owners,
// dead exports, unsupported methods and imports of a mocked implementation.
const layouts=[
 {
  name:'storefront',
  model:{
   features:[{id:'Buy',name:'Checkout'}],
   screens:[{id:'Cart',route:'/shop',source:'src/app/shop/page.tsx',featureIds:['Buy']}]
  },
  files:{
   'src/app/shop/page.tsx':`export function total(qty){return qty * 3}
    export default function Cart(){
     if(ready){fetch('/api/write',{method:'POST'})}
     // fetch('/api/write')
    }`,
   'src/app/api/write/route.ts':`import { save as apply, erase } from '@/service'
    export function POST(){return db.$transaction(async tx => apply(tx))}
    export function GET(){return 'erase()'}`,
   'src/service.ts':`export function save(tx){
     if(!tx.allowed) throw new Error('Denied')
     return tx.order.create({})
    }
    export function erase(tx){return tx.order.delete({})}`,
   'tests/math.test.ts':`import { total as price } from '@/app/shop/page'
    it.each([1,2,3])('prices %i',n=>{expect(price(n)).toBe(3*n)})`,
   'tests/double.test.ts':`import {total} from '@/app/shop/page'
    vi.mock('@/app/shop/page',()=>({total:()=>1}))
    it('stub',()=>{expect(total(20)).toBe(1)})`
  },
  expected:{
   entry:['POST /api/write -> src/app/api/write/route.ts#POST','GET /api/write -> src/app/api/write/route.ts#GET'],
   call:['src/app/api/write/route.ts#POST -> src/service.ts#save'],
   storage:['src/service.ts#save -> order.create'],
   guard:['src/service.ts#save -> throw'],
   endpoint:['POST /api/write -> Buy'],
   assertion:['tests/math.test.ts -> Buy'],
   parameterized:['tests/math.test.ts -> 3']
  }
 },
 {
  name:'workspace',
  products:['apps/desk'],
  model:{
   features:[{id:'Books',name:'Ledger'}],
   screens:[{id:'Inbox',route:'/inbox',source:'apps/desk/app/inbox/page.tsx',featureIds:['Books']}]
  },
  files:{
   'apps/desk/app/inbox/page.tsx':"export default function Inbox(){return fetch('/api/orders')}",
   'apps/desk/app/api/orders/route.ts':"export { list as GET } from '../../../server'",
   'apps/desk/server.ts':`import {getOrders as collect, archive} from '../../packages/shared/ledger'
    export function list(){return collect()}
    export function unused(){return archive()}`,
   'packages/shared/ledger.ts':`export function getOrders(){return db.order.findMany({})}
    export function archive(){return db.order.deleteMany({})}`,
   'apps/other/app/api/orders/route.ts':'export function GET(){return db.other.findMany({})}',
   'apps/desk/reports/app/api/report/route.ts':'export function GET(){return db.report.findMany({})}'
  },
  expected:{
   entry:['GET /api/orders -> apps/desk/server.ts#list'],
   endpoint:['GET /api/orders -> Books'],
   call:['apps/desk/server.ts#list -> packages/shared/ledger.ts#getOrders'],
   storage:['packages/shared/ledger.ts#getOrders -> order.findMany'],
   boundary:['apps/desk/server.ts -> packages/shared/ledger.ts']
  }
 },
 {
  name:'moderation',
  model:{
   features:[{id:'Release',name:'Publish'},{id:'Undo',name:'Cancel'}],
   endpoints:[
    {id:'Publish',kind:'api',method:'PATCH',path:'/api/item',action:'publish',source:'app/api/item/route.js',featureIds:['Release']},
    {id:'Cancel',kind:'api',method:'PATCH',path:'/api/item',action:'cancel',source:'app/api/item/route.js',featureIds:['Undo']}
   ]
  },
  files:{
   'app/api/item/route.js':`import {publish, cancel} from '../../../commands'
    export async function PATCH(request){
     const body=await request.json()
     if(body.action === 'publish') return publish()
     if(body.action === 'cancel') return cancel()
    }`,
   'tests/publish.test.js':`import {PATCH} from '../app/api/item/route'
    it('publish',()=>{const input={action:'publish'};expect(PATCH(input)).toBeTruthy()})`,
   'tests/unknown.test.js':`import {PATCH} from '../app/api/item/route'
    it('unrelated',()=>{expect(PATCH({action:'missing'})).toBeTruthy()})`,
   'commands.js':`export function publish(){return db.item.update({})}
    export function cancel(){return db.item.delete({})}`
  },
  expected:{
   entry:['Publish -> app/api/item/route.js#PATCH','Cancel -> app/api/item/route.js#PATCH'],
   call:['app/api/item/route.js#PATCH -> commands.js#publish','app/api/item/route.js#PATCH -> commands.js#cancel'],
   assertion:['tests/publish.test.js -> Release'],
   action:['Publish -> commands.js#publish','Cancel -> commands.js#cancel'],
   storage:['commands.js#publish -> item.update','commands.js#cancel -> item.delete']
  }
 }
]

// Project only externally observable evidence. Recorded owners and filename
// hints do not count as semantic predictions. No project module is executed.
function observe({operations,callGraph,relationships,tests,dependencies}){
 const edges={}
 const add=(type,from,to)=>(edges[type]??=[]).push(from+' -> '+to)
 const names=new Map(operations.map(op=>[op.id,op.name]))
 for(const e of callGraph.entries){
  add('entry',names.get(e.id)||e.id,e.entry)
  if(e.action)for(const target of e.reachable||[])if(target!==e.entry)add('action',e.id,target)
 }
 for(const fn of callGraph.functions){
  const id=fn.path+'#'+fn.symbol
  for(const call of fn.calls)add('call',id,call.to)
  for(const data of fn.data)add('storage',id,data.entity+'.'+data.operation)
  for(const rule of fn.rules)if(rule.conditionLine&&rule.kind==='throw')add('guard',id,rule.kind)
 }
 for(const r of relationships){
  if(r.kind==='endpoint')for(const p of r.proposals||[])add('endpoint',names.get(r.id)||r.id,p.featureId)
 }
 for(const file of tests){
  for(const p of file.proposals||[])add('assertion',file.path,p.featureId)
  if(file.signals?.parameterized)add('parameterized',file.path,file.signals.staticRows)
 }
 for(const d of dependencies.diagnostics)if(d.status==='resolved'&&d.fromProduct!==d.toProduct)
  add('boundary',d.from,d.path)
 return edges
}

function measure(expected,observed){
 const truth=new Set(expected),predicted=new Set(observed)
 const missing=[...truth].filter(edge=>!predicted.has(edge))
 const unexpected=[...predicted].filter(edge=>!truth.has(edge))
 const tp=truth.size-missing.length
 return {tp,fp:unexpected.length,fn:missing.length,precision:predicted.size?tp/predicted.size:null,
  recall:truth.size?tp/truth.size:null,missing,unexpected}
}

test('execution benchmark distinguishes misses, false positives and unavailable metrics',()=>{
 const sample=measure(['a','b','c'],['a','a','z'])
 assert.deepEqual(sample,{tp:1,fp:1,fn:2,precision:0.5,recall:1/3,missing:['b','c'],unexpected:['z']})
 assert.equal(measure([],['extra']).recall,null)
 assert.equal(measure(['miss'],[]).precision,null)
})

test('cross-project execution benchmark compares exact edges by type',t=>{
 const scores=new Map()
 for(const {name,files,model,products,expected} of layouts){
  const root=mkdtempSync(join(tmpdir(),'genora-benchmark-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  for(const [path,source] of Object.entries(files)){
   const file=join(root,path)
   mkdirSync(dirname(file),{recursive:true})
   writeFileSync(file,source)
  }
  const actual=observe(scanProject(root,{model,products}))
  for(const type of new Set([...Object.keys(expected),...Object.keys(actual)])){
   if(!scores.has(type))scores.set(type,{truth:[],predicted:[]})
   const {truth,predicted}=scores.get(type)
   for(const edge of expected[type]||[])truth.push(name+': '+edge)
   for(const edge of actual[type]||[])predicted.push(name+': '+edge)
  }
 }
 const differences={}
 for(const [type,{truth,predicted}] of scores){
  const {missing,unexpected,...metrics}=measure(truth,predicted)
  t.diagnostic(JSON.stringify({type,...metrics}))
  if(missing.length||unexpected.length)differences[type]={missing,unexpected}
 }
 assert.deepEqual(differences,{},'Unexpected or missing execution edges in the synthetic benchmark')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {scanProject} from './scan-project.mjs'
import {importGate} from './import-readiness.mjs'

function fixture(t,handler,files={},actions=[],properties={}){
 const root=mkdtempSync(join(tmpdir(),'execution-precision-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const source='app/api/order/route.ts'
 for(const [path,code] of Object.entries({[source]:handler,...files})){
  const f=join(root,path)
  mkdirSync(dirname(f),{recursive:true})
  writeFileSync(f,code)
 }
 const model={id:'sample',features:[{id:'Shop',name:'Shop'}],services:[{id:'Svc',source:'billing.ts'}],
  endpoints:(actions.length?actions:['']).map(action=>({id:action||'O',method:'POST',path:'/api/order',source,
   featureIds:['Shop'],serviceId:'Svc',contract:action?'Order. action='+action:'',...properties[action]}))}
 return scanProject(root,{model})
}

test('assigned transaction results retain nested calls, data, rule provenance and local error codes',t=>{
 const scan=fixture(t,`import {post} from '../../../billing'
 export const POST = guard(async req=>{
  const ignored=()=>{post(0)}
  const created=await db.$transaction(async (tx)=>{
   const invalid=new ErrorType(409,"sensitive example",{code:"ORDER_CLOSED"})
   if(!req.ok)throw invalid
   await post(req)
   return tx.invoice.create({})
  })
  return created
 })`,{'billing.ts':'export function post(x){return x}'})
 const fn=scan.callGraph.functions.find(f=>f.symbol==='POST')
 assert.deepEqual(fn.calls.map(c=>[c.line,c.callbackLine]),[[7,4]])
 assert.equal(fn.data[0].callbackLine,4)
 assert.equal(fn.rules[0].code,'ORDER_CLOSED')
 assert.equal(fn.rules[0].status,409)
 assert.doesNotMatch(JSON.stringify(scan),/sensitive example/)
})

test('legacy action contracts constrain early returns, nested branches and forwarded flags',t=>{
 const scan=fixture(t,`import {stop, change, fallback} from '../../../billing'
 export function POST(input){
  if(input.action === "stop")return stop();
  if(input.action !== "skip"){
   return change({copy: input.action === "copy"});
  }
  return fallback()
 }`,{'billing.ts':`export function stop(){}
 export function change(input){const result=input.copy ? duplicate() : discard();return result}
 export function fallback(){}
 function duplicate(){}
 function discard(){}`},['copy','skip','stop','discard'])
 const paths=Object.fromEntries(scan.callGraph.entries.map(e=>[e.id,e.reachable.slice(1).map(s=>s.split('#')[1])]))
 assert.deepEqual(paths,{copy:['change','duplicate'],skip:['fallback'],stop:['stop'],discard:['change','discard']})
 assert.ok(scan.callGraph.entries.find(e=>e.id==='discard').limits.length)
})

test('named handler wrappers, local aliases and barrel cycles stay bounded with per-operation diagnostics',t=>{
 const scan=fixture(t,`import {submit as fn} from '../../../billing'
 const wrapped=fn
 export const POST=withGuard(wrapped)
 export {GET} from '../../../cycle'`,{
  'billing.ts':'export function submit(){return db.cart.create({})}',
  'cycle.ts':"export {GET} from './cycle'"
 })
 const {entries,diagnostics}=scan.callGraph
 assert.equal(entries.find(e=>e.id==='O').entry,'billing.ts#submit')
 assert.equal(diagnostics.missing.length,1)
 assert.equal(diagnostics.attempted,2)
 const gate=importGate({levels:{recorded:{},relationships:{},architecture:{},evidence:{}},gaps:[],notes:[]},[],scan)
 assert.equal(gate.levels.discovery.status,'partial')
 assert.deepEqual(gate.levels.relationships.paths.missing,diagnostics.missing)
})

test('only assertions on the owned symbol count and the matching error outranks a generic response',t=>{
 const scan=fixture(t,`import {submit} from '../../../billing'
 export function POST(req){return submit(req)}`,{
  'billing.ts':`export function submit(req){if(!req.ok)throw new Err(400,"denied",{code:"ORDER_DENIED"});return req}
   export function unrelated(){return 0}`,
  'tests/negative.test.ts':`import {unrelated} from '../billing';it('utility',()=>{expect(unrelated()).toBe(0)})`,
  'tests/positive.test.ts':`import {submit} from '../billing'
   it('first',()=>{expect(submit(input)).toBeTruthy()})
   it('second',()=>{
    expect(submit(input)).toMatchObject({code:"ORDER_DENIED"})
   })`
 })
 assert.ok(!scan.tests.find(t=>t.path.includes('negative')).proposals)
 const file=scan.tests.find(t=>t.path.includes('positive'))
 assert.deepEqual(file.featureIds,[])
 assert.equal(file.proposals[0].assertionLine,4)
 assert.equal(file.proposals[0].line,3)
 assert.equal(file.proposals[0].symbol,'submit')
 assert.equal(file.proposals[0].code,'ORDER_DENIED')
})

test('a legacy handler inside a nested wrapper can establish a positive action constraint',t=>{
 const scan=fixture(t,`import {sell,browse} from '../../../billing'
 function valid(s){return /^[^"]+$/.test(s)}
 export const POST = withAuth(withGuard(async (input)=>{
  if(input.action==='browse'&&input.enabled){return browse()}
  if(input.action!=='sell')throw new Error()
  return sell()
 }))`,{'billing.ts':'export function sell(){} export function browse(){}'},['browse','sell'],{browse:{handler:'browse',contract:'Check consent'}})
 const entry=scan.callGraph.entries.find(e=>e.id==='browse')
 assert.equal(entry.actionBasis,'guarded handler')
 assert.equal(entry.action,'browse')
 assert.ok(entry.reachable.includes('billing.ts#browse'))
 assert.ok(!entry.reachable.includes('billing.ts#sell'))
})

test('shared handlers require a relevant assertion and favor the domain-specific error',t=>{
 const scan=fixture(t,`import {applyVoucher} from '../../../billing'
 export function POST(req){
  if(!req)throw new Err(400,'invalid',{code:'ITEM_INVALID'})
  if(!applyVoucher(req))throw new Err(409,'invalid',{code:'VOUCHER_FAILED'})
 }`,{
  'billing.ts':'export function applyVoucher(req){return req.ok}',
  'tests/unrelated.test.ts':"import {POST} from '../app/api/order/route'; it('shared',()=>{expect(POST(req)).toBeTruthy()})",
  'tests/proof.test.ts':`import {POST} from '../app/api/order/route'
  it('first',()=>{expect(POST(null)).toMatchObject({code:'ITEM_INVALID'})})
  it('voucher',()=>{expect(POST(req)).toMatchObject({code:'VOUCHER_FAILED'})})`
 })
 assert.equal(scan.tests.find(r=>r.path.includes('proof')).proposals[0].assertionLine,3)
 assert.ok(!scan.tests.find(r=>r.path.includes('unrelated')).proposals)
})

test('switch selectors isolate a handler even with a default fallback',t=>{
 const scan=fixture(t,`import {post,read,other} from '../../../billing'
 export function POST(req){
  switch(req.action){
   case 'add': return post()
   case 'view': return read()
   default: return other()
  }
 }`,{'billing.ts':'export function post(){} export function read(){} export function other(){}'},['add','view'])
 assert.deepEqual(scan.callGraph.entries.map(e=>e.reachable.slice(1)),[['billing.ts#post'],['billing.ts#read']])
})

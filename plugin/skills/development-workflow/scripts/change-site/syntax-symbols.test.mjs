import test from 'node:test'
import assert from 'node:assert/strict'
import {syntaxProgram} from './syntax-program.mjs'
import {syntaxSymbols} from './syntax-symbols.mjs'

function analyze(files,onSymbol){
 const context=syntaxProgram(new Map(Object.entries(files)))
 const graph=syntaxSymbols({...context,onSymbol})
 const row=name=>graph.symbols.find(x=>x.name===name)
 return {...graph,row}
}

test('symbols retain stable parents, aliased JSX references, recursion and public identities',()=>{
 const card='export default function Card(){return <span/>}'
 const files={
  'card.tsx':card,
  'entry.tsx':`import Widget from './card'
const loop = (n:number):number => n ? loop(n-1) : 0
export function Page(){ loop(2); return <div><Widget/></div> }
export {loop as iterate}`
 }
 const seen=[]
 const graph=analyze(files,(row,node)=>seen.push([row.id,node.kind]))
 const {symbols,calls,row}=graph
 assert.equal(seen.length,symbols.length)
 assert.equal(row('Page').exported,true)
 assert.equal(row('loop').exported,true)
 assert.equal(row('loop').kind,'arrow')
 assert.ok(calls.some(c=>c.from===row('loop').id&&c.to===c.from&&c.line===2))
 assert.ok(calls.some(c=>c.from===row('Page').id&&c.to===row('loop').id))
 assert.deepEqual(calls.filter(c=>c.kind==='jsx').map(c=>[c.from,c.to,c.line]),[[row('Page').id,row('Card').id,3]])
 assert.equal(graph.unresolved.length,0)
 const moved=analyze({...files,'card.tsx':'// heading\n'+card})
 assert.equal(row('Card').id,moved.row('Card').id)
 assert.notEqual(row('Card').line,moved.row('Card').line)
 assert.match(row('Card').id,/^SYM-[a-f0-9]{20}$/)
})

test('classes, method overloads and type-only declarations have different call semantics',()=>{
 const {row,symbols,calls,unresolved}=analyze({
  'service.ts':`interface Contract { execute(): void }
export class Service {
 constructor(){}
 execute():number
 execute(){return 1}
}
export function run(service:Contract){
 service.execute()
 return new Service().execute()
}`
 })
 assert.equal(row('Contract').kind,'interface')
 const methods=symbols.filter(s=>s.name==='execute')
 assert.equal(methods.length,3)
 const concrete=methods.find(m=>!m.declarationOnly)
 assert.equal(concrete.parentId,row('Service').id)
 assert.ok(calls.some(c=>c.from===row('run').id&&c.to===row('constructor').id&&c.kind==='new'))
 assert.ok(calls.some(c=>c.from===row('run').id&&c.to===concrete.id))
 assert.equal(calls.length,2)
 assert.equal(unresolved.length,1)
 assert.equal(unresolved[0].reason,'declaration only')
})

test('shadowing uses lexical declarations and uncertain dispatch never guesses by name',()=>{
 const {calls,symbols,row,unresolved}=analyze({
  'rules.ts':'export function validate(){return true}',
  'app.ts':`import {validate as check} from './rules'
export function outer(){const alias=check;return alias()}
export function inner(){const check=()=>false;return check()}
export function parameter(check:()=>boolean){return check()}
export function lookup(map:any,key:string){return map[key]()}
export function choose(x:boolean){return (x ? outer : inner)()}
let f=outer; f=inner; f()`
 })
 assert.equal(calls.length,2)
 assert.ok(calls.some(c=>c.from===row('outer').id&&c.to===row('validate').id))
 const local=symbols.find(s=>s.name==='check'&&s.parentId===row('inner').id)
 assert.ok(calls.some(c=>c.from===row('inner').id&&c.to===local.id))
 assert.deepEqual(unresolved.map(x=>x.line),[4,5,6,7])
 assert.ok(unresolved.some(x=>x.reason==='dynamic key'))
 assert.ok(unresolved.some(x=>x.reason==='dynamic parameter'))
})

test('computed literal names, arguments, tags and comments do not leak into symbol inventory',()=>{
 const graph=analyze({'file.js':"const object={['HIDDEN_NAME'](){}};function tag(){};tag\x60HIDDEN_TEXT\x60;unknown('HIDDEN_ARG') // HIDDEN_COMMENT"})
 assert.doesNotMatch(JSON.stringify(graph),/HIDDEN_/)
 assert.ok(graph.calls.some(x=>x.kind==='tag'&&x.to===graph.row('tag').id))
 assert.equal(graph.unresolved.length,1)
})

test('symbol and call-site limits are explicit and shared across files',()=>{
 const count=6100
 const declarations='const x=['+'()=>0,'.repeat(count)+']'
 const graph=analyze({'a.js':declarations,'b.js':declarations})
 assert.equal(graph.symbols.length,12000)
 assert.ok(graph.limits.some(x=>/symbol limit/i.test(x)))
 const missing=analyze({'events.js':'unknown();'.repeat(8050)})
 assert.equal(missing.unresolved.length,8000)
 assert.ok(missing.limits.some(x=>/unresolved call limit/i.test(x)))
})

test('identities preserve twin exports, nested classes and scopes across file and declaration reordering',()=>{
 const module=order=>order.map(name=>
  'export function '+name+'(){class Local { same(){return 1} };return new Local().same()}'
 ).join('\n')
 function index(files){
  const {symbols}=analyze(files)
  const byId=new Map(symbols.map(s=>[s.id,s]))
  assert.equal(symbols.length,14)
  assert.equal(byId.size,symbols.length)
  const key=s=>s.parentId?key(byId.get(s.parentId))+'/'+s.kind+'/'+s.name:s.path
  const identities=Object.fromEntries(symbols.map(s=>[key(s),s.id]))
  assert.equal(Object.keys(identities).length,symbols.length)
  assert.equal(symbols.filter(s=>s.exported&&s.kind==='function').length,4)
  return identities
 }
 const first=module(['a','b']),second=module(['b','a'])
 assert.deepEqual(index({'a.ts':first,'b.ts':second}),index({'b.ts':first,'a.ts':second}))
})

for(const ext of ['js','ts'])test('lexical this, callback shadows and twin exports stay separate in '+ext,()=>{
 const files={
  ['a.'+ext]:'export function price(){return 1}',
  ['b.'+ext]:'export function price(){return 2}',
  ['c.'+ext]:[
   "import {price as cost} from './a'",
   'export class Cart {',
   ' fee(){return cost()}',
   ' total(){ const cb=()=>this.fee(); return cb() }',
   ' local(){ const cost=()=>1; return cost() }',
   ' dynamic(cost){return cost()}',
   '}'
  ].join('\n')
 }
 const graph=analyze(files),lookup=new Map(graph.symbols.map(s=>[s.id,s]))
 const targets=graph.calls.map(e=>[e.line,lookup.get(e.to).path,lookup.get(e.to).name])
 assert.deepEqual(graph.calls.map(e=>lookup.get(e.from).name),['fee','cb','total','local'])
 assert.deepEqual(targets,[[3,'a.'+ext,'price'],[4,'c.'+ext,'fee'],[4,'c.'+ext,'cb'],[5,'c.'+ext,'cost']])
 assert.deepEqual(graph.unresolved.map(e=>e.line),[6])
})

test('explicit parent binds once, virtual overrides keep candidates, missing parents stay open',()=>{
 const {calls,symbols,unresolved}=analyze({'family.ts':[
  'class Base { fee(){return 1} }',
  'class A extends Base { fee(){return super.fee()+1} }',
  'class B extends Base { fee(){return 3} }',
  'function run(obj: Base){return obj.fee()}',
  'function choose(obj: A|B){return obj.fee()}',
  'class C extends External { other(){return super.fee()} }',
  'function exact(){return new A().fee()}'
 ].join('\n')})
 const labels=ids=>ids.map(id=>symbols.find(x=>x.id===id).line).sort()
 assert.deepEqual(labels(calls.filter(c=>c.line===2).map(c=>c.to)),[1])
 assert.deepEqual(labels(unresolved.find(c=>c.line===4).candidateIds),[1,2,3])
 assert.deepEqual(labels(unresolved.find(c=>c.line===5).candidateIds),[2,3])
 assert.ok(unresolved.find(c=>c.line===6)?.reason)
 assert.ok(calls.some(c=>c.line===7&&symbols.find(s=>s.id===c.to)?.line===2))
 assert.ok(!calls.some(c=>[4,5,6].includes(c.line)))
})

test('aliased virtual methods and string members retain uncertainty and truncation',()=>{
 const types=Array.from({length:65},(_,i)=>'class Child'+i+' extends Base { fee(){ return 2 } }')
 const {unresolved,calls,limits}=analyze({'virtual.ts':[
  'class Base { fee(){return 1} }',
  'function forward(obj:Base){const f=obj.fee; return f()}',
  "function pick(obj:Child0|Child1){return obj['fee']()}",
  ...types
 ].join('\n')})
 assert.equal(calls.length,0)
 assert.equal(unresolved[0].candidateIds.length,64)
 assert.equal(unresolved[0].candidatesTruncated,true)
 assert.equal(unresolved[1].candidateIds.length,2)
 assert.ok(limits.some(l=>l.includes('64 possible overrides')))
})

import {symbolGraph} from './symbol-graph.mjs'
test('type imports, ambient signatures and comments are not executable calls',()=>{
 const g=analyze({
  'base.ts':'export interface Service { save():void };export function run(){}',
  'real.ts':'export interface Service {};export function run(){}',
  'entry.ts':[
   "import type {run as unavailable} from './base'",
   "import {type Service} from './base'",
   "import {run as real, type Service as Other} from './real'",
   'declare function declared():void',
   'export function caller(o:Service){',
   ' // unavailable(); declared();',
   ' unavailable(); declared(); o.save(); real()',
   '}'
  ].join('\n')
 })
 const index=symbolGraph(g)
 assert.equal(index.summary.byKind['import-type'],1)
 assert.equal(index.summary.byKind.import,1)
 assert.equal(g.calls.length,1)
 assert.equal(index.nodes.get(g.calls[0].to).path,'real.ts')
 assert.deepEqual(g.unresolved.map(s=>s.reason),['type-only import','declaration only','declaration only'])
 assert.deepEqual(g.unresolved.map(s=>s.line),[7,7,7])
})

test('members of a type-only namespace cannot claim an execution site',()=>{
 const result=analyze({
  'a.ts':'export function run(){};export class Service { static run(){} }',
  'client.ts':"import type * as api from './a';import * as live from './a';api.run();api['run']();api.Service.run();live.run()"
 })
 assert.equal(result.calls.length,1)
 assert.deepEqual(result.unresolved.map(s=>s.reason),Array(3).fill('type-only import'))
})

test('ambient scope is inherited by nested class declarations',()=>{
 const graph=analyze({'service.ts':'declare namespace Ambient { class Widget {} } new Ambient.Widget()'})
 assert.equal(graph.calls.length,0)
 assert.equal(graph.unresolved[0].reason,'declaration only')
})

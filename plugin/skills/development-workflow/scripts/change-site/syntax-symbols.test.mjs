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

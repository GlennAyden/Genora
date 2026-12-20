import test from 'node:test'
import assert from 'node:assert/strict'
import {languageSymbols} from './language-symbols.mjs'

const graph=async files=>languageSymbols(new Map(Object.entries(files)))
function links(g){
 const index=new Map(g.symbols.map(s=>[s.id,s]))
 return g.calls.map(e=>[e.path,e.line,index.get(e.to).path,index.get(e.to).name])
}
test('Go links local and package functions, import aliases and receiver calls separately',async()=>{
 const g=await graph({
  'cart.go':[
   'package app','import calc "lib/rates"','type Cart struct {}',
   'func Fee() int {return 1}',
   'func (c Cart) Fee() int {return 2}',
   'func (c Cart) Sum() int {return c.Fee() + Fee() + calc.Fee()}',
   'func Use() int {return Local()}',
   'func Unknown(calc Other) int {return calc.Fee()}'
  ].join('\n')+'\n',
  'local.go':'package app\nfunc Local() int {return 1}\n',
  'lib/rates/cost.go':'package rates\nfunc Fee() int {return 3}\n',
  'archive/cost.go':'package rates\nfunc Fee() int {return 4}\n'
 })
 assert.deepEqual(g.limits,[])
 assert.deepEqual(links(g),[['cart.go',6,'cart.go','Fee'],['cart.go',6,'cart.go','Fee'],
  ['cart.go',6,'lib/rates/cost.go','Fee'],['cart.go',7,'local.go','Local']])
 assert.notEqual(g.calls[0].to,g.calls[1].to)
 assert.equal(g.unresolved[0].line,8)
 assert.equal(g.calls[2].confidence,'candidate')
})

test('Go generic method with unknown receiver is never indexed as a free function',async()=>{
 const g=await graph({'box.go':'package test\ntype Box[T any] struct {}\nfunc (b Box[T]) Fee() int {return 1}\nfunc test(){ Fee() }\n'})
 assert.ok(g.symbols.some(s=>s.name==='Fee'&&s.kind==='method'))
 assert.equal(g.calls.length,0)
 assert.equal(g.unresolved.length,1)
})

test('Rust follows local functions, impl methods and explicit use aliases without expanding macros',async()=>{
 const g=await graph({
  'src/main.rs':[
   'mod price;','use crate::price::base as cost;','struct Cart;',
   'fn fee()->i32 { 0 }','impl Cart {',' fn fee(&self)->i32 { 1 }',
   ' fn total(&self)->i32 { self.fee() + fee() + cost() }','}',
   'fn demo(){ println!("{}",fee()); }'
  ].join('\n'),
  'src/price.rs':'pub fn base()->i32 { 2 }',
  'src/other.rs':'pub fn base()->i32 { 3 }'
 })
 assert.deepEqual(links(g),[['src/main.rs',7,'src/main.rs','fee'],['src/main.rs',7,'src/main.rs','fee'],['src/main.rs',7,'src/price.rs','base']])
 assert.notEqual(g.calls[0].to,g.calls[1].to)
 assert.match(g.limits.join(' '),/macros are not expanded/)
 assert.equal(g.imports[0].alias,'cost')
})

test('Rust parent aliases and qualified impl methods never override an unrelated free call',async()=>{
 const g=await graph({
  'src/main.rs':['use crate::rates::base as cost;',
   'mod inner { fn cost(){} fn go(){cost()} }',
   'impl models::Cart { fn compute(&self){} fn sum(&self){ self.compute() } }',
   'fn go(){compute();cost()}'
  ].join('\n'),
  'src/rates.rs':'pub fn base(){}'
 })
 assert.deepEqual(links(g),[['src/main.rs',2,'src/main.rs','cost'],['src/main.rs',3,'src/main.rs','compute'],['src/main.rs',4,'src/rates.rs','base']])
 assert.equal(g.unresolved.length,1)
 assert.equal(g.symbols.find(s=>s.name==='compute').kind,'method')
})

test('Java distinguishes package peers and interfaces from calls with an explicit class',async()=>{
 const g=await graph({
  'a/Invoice.java':'package a; public class Invoice { public static int fee(){return 1;} }',
  'b/Invoice.java':'package b; public class Invoice { public static int fee(){return 2;} }',
  'b/User.java':[
   'package b; interface Source { int fee(); }',
   'class User { int fee(){return 3;}',
   ' int local(){return this.fee()+fee();}',
   ' int use(){return Invoice.fee();}',
   ' int via(Source Invoice){return Invoice.fee();}',
   ' int unknown(Source source){return source.fee();} }'
  ].join('\n')
 })
 assert.deepEqual(g.limits,[])
 assert.deepEqual(links(g),[['b/User.java',3,'b/User.java','fee'],['b/User.java',3,'b/User.java','fee'],['b/User.java',4,'b/Invoice.java','fee']])
 assert.deepEqual(g.unresolved.map(e=>e.line),[5,6])
})

test('an explicit Java import takes precedence over a same-named package class',async()=>{
 const g=await graph({
  'a/Invoice.java':'package a; public class Invoice { public static int fee(){return 1;} }',
  'b/Invoice.java':'package b; public class Invoice { public static int fee(){return 2;} }',
  'b/User.java':'package b; import a.Invoice; class User { int use(){return Invoice.fee();} }',
  'b/Miss.java':'package b; import absent.Invoice; class Miss { int use(){return Invoice.fee();} }'
 })
 assert.deepEqual(links(g),[['b/User.java',1,'a/Invoice.java','fee']])
 assert.equal(g.unresolved[0].path,'b/Miss.java')
})

test('C# partial types keep both source locations, namespace and ambiguous overloads',async()=>{
 const g=await graph({
  'one.cs':'namespace A { public partial class Fee { public int Base(){return 1;} public int Pick(int i){return 1;} } }',
  'two.cs':'namespace A; public partial class Fee { public int Pick(string s)=>2; public int Total(){return this.Base()+Pick(default);} }',
  'other.cs':'namespace B { class Fee { public int Base()=>3; public int Total()=>Base(); } }'
 })
 assert.deepEqual(links(g).sort(),[['other.cs',1,'other.cs','Base'],['two.cs',1,'one.cs','Base']])
 assert.equal(g.symbols.filter(s=>s.typeScope==='A.Fee').length,2)
 assert.equal(g.unresolved[0].candidateIds.length,2)
 assert.equal(g.unresolved[0].path,'two.cs')
})

test('local C# functions shadow earlier bare calls, never explicit this',async()=>{
 const g=await graph({'x.cs':'class Fee { int Base()=>1; int Total(){return Base()+this.Base(); int Base()=>2;} }'})
 assert.equal(g.calls.length,1)
 assert.equal(g.unresolved.length,1)
 assert.ok(g.calls[0].column>g.unresolved[0].column)
})

test('Swift matches labels and extension owner, not the global or protocol signature',async()=>{
 const g=await graph({
  'cart.swift':[
   'func fee(_ amount: Int) -> Int { return amount }',
   'protocol Rate { func fee(_ amount: Int) -> Int }',
   'struct Cart {',
   ' func fee(_ amount: Int) -> Int { return amount }',
   ' func fee(value amount: Int) -> Int { return amount + 1 }',
   '}',
   'func total(_ rate: Rate) -> Int { return rate.fee(2) }',
   'func basic() -> Int { return fee(3) }'
  ].join('\n')+'\n',
  'ext.swift':'extension Cart {\n func total() -> Int { return self.fee(2) + fee(value: 4) }\n}\n'
 })
 const defs=new Map(g.symbols.map(s=>[s.id,s]))
 assert.deepEqual(g.calls.map(e=>[e.path,e.line,defs.get(e.to).line]),[['cart.swift',8,1],['ext.swift',2,4],['ext.swift',2,5]])
 assert.ok(g.unresolved.some(c=>c.line===7))
 assert.deepEqual(g.unresolved.map(e=>e.path),['cart.swift'])
 const line=' func total() -> Int { return self.fee(2) + fee(value: 4) }'
 assert.deepEqual(g.calls.slice(1).map(c=>line.slice(c.column-1,c.endColumn-1)),['self.fee(2)','fee(value: 4)'])
})

test('malformed native declarations never establish calls',async()=>{
 const files={'main.go':'package main\nfunc broken( {','a.rs':'fn broken( {','A.java':'class A { public void what(',
  'B.cs':'class B { int f( {','b.swift':'func b( {'}
 const g=await graph(files)
 assert.deepEqual(g.parsed,[])
 assert.equal(g.calls.length,0)
 assert.equal(g.limits.length,5)
})

test('a Swift protocol requirement hides a free function in a protocol extension',async()=>{
 const g=await graph({'requirement.swift':[
  'protocol Rate { func fee(_ n:Int) -> Int }',
  'extension Rate { func total() -> Int { return fee(2) } }',
  'func fee(_ n:Int) -> Int { return 0 }'
 ].join('\n')+'\n'})
 assert.equal(g.calls.length,0)
 assert.equal(g.unresolved[0].line,2)
})

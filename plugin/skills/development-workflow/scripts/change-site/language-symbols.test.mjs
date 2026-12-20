import test from 'node:test'
import assert from 'node:assert/strict'
import {languageSymbols} from './language-symbols.mjs'
const parse=(body,more={})=>languageSymbols(new Map(Object.entries({
 'app.py':'from pricing import total_price as price\n'+body+'\n',
 'pricing.py':'def total_price(n):\n    return n * 2\n',
 'other.py':'def total_price(n):\n    return n + 1\n', ...more
})))
test('explicit Python alias maps to its own import with location and reason',async()=>{
 const graph=await parse('def checkout(n):\n    return price(n)')
 assert.deepEqual(graph.limits,[])
 assert.equal(graph.calls.length,1)
 const [edge]=graph.calls
 assert.equal(graph.symbols.find(s=>s.id===edge.from).name,'checkout')
 assert.equal(graph.symbols.find(s=>s.id===edge.to).path,'pricing.py')
 assert.deepEqual([edge.line,edge.importLine,edge.reason],[3,1,'explicit import'])
})
test('missing, duplicate and shadowed targets do not become calls',async()=>{
 for(const graph of [
  await parse('def outer(price):\n    def inner(): return price(3)\n    return inner()'),
  await parse('def checkout(n, price):\n    return price(n)'),
  await parse('def checkout(n):\n    price = n\n    return price(n)'),
  await parse('price(n)',{'pricing.py':'def another(n): return n\n'}),
  await parse('price(n)',{'pricing.py':'def total_price(n): return 1\ndef total_price(n): return 2\n'})
 ]){
  assert.equal(graph.calls.some(e=>graph.symbols.find(s=>s.id===e.to)?.name==='total_price'),false)
  assert.equal(graph.unresolved.filter(q=>q.reason==='shadowed binding'||q.reason==='no unique import target').length,1)
 }
})
test('Kotlin grammar reads a function in a clean environment',async()=>{
 const graph=await languageSymbols(new Map([['Example.kt','package demo\nfun twice(n: Int): Int = n * 2\n']]))
 assert.deepEqual(graph.parsed,['Example.kt'])
 assert.equal(graph.symbols.at(-1).name,'twice')
})

import {scanProject} from './scan-project.mjs'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
test('one mixed pass with syntax errors, native imports, explicit call sites and lexical owners',t=>{
 const dir=mkdtempSync(join(tmpdir(),'genora-mixed-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))
 for(const [file,body] of Object.entries({
  'pricing.py':'def price(n): return n * 2\n',
  'checkout.py':'from pricing import price as cost\n# def ignored(): pass\ndef sale():\n    def inner(): return cost(2)\n    return inner()\n',
  'Pricing.kt':'package pricing\nfun totalPrice(amount: Int): Int = amount * 2\n',
  'Checkout.kt':'package demo\nimport pricing.totalPrice as cost\n// fun ignored() = 3\nfun checkout(amount: Int): Int = cost(amount)\n',
  'bad.py':'def broken( nope:\n',
  'bad.kt':'fun ? damaged ) {',
  'old.ts':'export function ok() {return 1}',
  'other.rb':'def ignored; end'
 }))writeFileSync(join(dir,file),body)
 const {syntax:s}=scanProject(dir)
 const name=id=>s.symbols.find(n=>n.id===id)?.name
 assert.equal(s.coverage.inspected,5,JSON.stringify(s.limits))
 assert.equal(s.coverage.skipped,2)
 assert.equal(s.coverage.unsupported,1)
 assert.equal(s.imports.length,2)
 assert.equal(s.symbols.filter(s=>s.kind==='module').length,5)
 assert.ok(s.symbols.some(x=>x.name==='inner'&&name(x.parentId)==='sale'))
 assert.deepEqual(s.calls.map(e=>[name(e.from),name(e.to),e.line]).sort(),[['checkout','totalPrice',4],['inner','price',4],['sale','inner',5]])
 assert.doesNotMatch(JSON.stringify(s),/ignored|damaged|broken\(/)
})

import {syntaxSnapshot,syntaxDiff} from './syntax-analysis.mjs'
test('mixed baseline compares edits and keeps object methods scoped',t=>{
 const dir=mkdtempSync(join(tmpdir(),'scope-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))
 writeFileSync(join(dir,'main.py'),'import pricing as p\nclass Letter:\n    def post(self): return p.send()\n')
 writeFileSync(join(dir,'Main.kt'),'import shop.*\nobject Cart {\n fun pay() = 1\n}\n')
 writeFileSync(join(dir,'code.ts'),'export function doIt(){return 1}')
 const s=scanProject(dir).syntax
 assert.equal(s.coverage.languageParses,2)
 assert.equal(s.imports[0].alias,'p')
 assert.ok(s.limits.some(l=>l.includes('wildcard')))
 for(const method of ['pay','post']){
  const m=s.symbols.find(x=>x.name===method)
  assert.equal(m?.kind,'method')
  assert.equal(m.exported,false)
  assert.ok(!s.unusedCandidates.includes(m.id))
 }
 writeFileSync(join(dir,'code.ts'),'export function doIt(){return 3}')
 const diff=syntaxDiff(syntaxSnapshot(s),scanProject(dir).syntax)
 assert.ok(diff.changes.some(x=>x.path==='code.ts'),JSON.stringify(diff))
})

test('package ownership isolates identically named targets without using their line number',async()=>{
 const files=new Map(),owners=new Map()
 for(const app of ['apps/a','apps/b']){
  for(const [file,body] of [
   ['src/Main.kt','package demo\nimport pricing.totalPrice\nfun pay()=totalPrice(2)\n'],
   ['src/Price.kt','package pricing\nfun totalPrice(n:Int)=n*2\n'],
   ['billing/main.py','from .price import fee as f\ndef pay(): return f(2)\n'],
   ['billing/price.py','def fee(n): return n * 3\n']
  ]){files.set(app+'/'+file,body);owners.set(app+'/'+file,app)}
 }
 const g=await languageSymbols(files,owners)
 assert.equal(g.calls.length,4)
 assert.equal(g.imports.filter(i=>i.to).length,4)
 for(const e of g.calls)assert.equal(owners.get(e.path),g.symbols.find(s=>s.id===e.to).product)
 files.set('apps/a/src/Price.kt','\n'+files.get('apps/a/src/Price.kt'))
 const newer=await languageSymbols(files,owners)
 assert.deepEqual(newer.calls,g.calls)
 files.delete('apps/a/src/Price.kt')
 const absent=await languageSymbols(files,owners)
 assert.equal(absent.calls.length,3)
 assert.equal(absent.unresolved[0].path,'apps/a/src/Main.kt')
})
test('Kotlin implicit package: overloads, private declarations and dynamic calls stay unresolved',async()=>{
 const examples=new Map([['src/K.kt','package demo\nfun run() = pay(2)\nfun view() = obj.read()\n']])
 for(const [body,expected] of [['fun pay(v:Int)=v',1],['private fun pay(v:Int)=v',0],['fun pay(v:Int)=v\nfun pay(v:String)=v',0]]){
  const s=await languageSymbols(new Map([...examples,['src/B.kt','package demo\n'+body+'\n']]))
  assert.equal(s.calls.length,expected)
  assert.ok(s.unresolved.some(e=>e.line===3))
 }
})
test('lexical functions resolve inside the owning function only',async()=>{
 const s=await parse('def outer():\n    def price(n): return 0\n    return price(3)\ndef other(): return price(1)')
 assert.deepEqual(s.calls.map(e=>e.reason),['lexical declaration','explicit import'])
})

test('an imported name overwritten at its definition is not confirmed',async()=>{
 const s=await parse('price(4)',{'pricing.py':'def total_price(n): return n\ntotal_price = factory()\n'})
 assert.equal(s.calls.length,0)
 assert.equal(s.imports.find(e=>e.name==='total_price').to,undefined)
})
test('two visible declarations in the same Kotlin package stay ambiguous',async()=>{
 const s=await languageSymbols(new Map([['A.kt','package demo\nfun price()=1\nfun run()=price()\n'],['B.kt','package demo\nfun price()=2\n']]))
 assert.equal(s.calls.length,0)
 assert.equal(s.unresolved.length,1)
})
test('Kotlin member and Python comprehension prevent a false imported alias edge',async()=>{
 const p=await parse('result = [price() for price in funcs]')
 assert.equal(p.calls.length,0)
 assert.equal(p.unresolved.length,1)
 const k=await languageSymbols(new Map([['A.kt','package shop\nimport other.price as cost\nclass Cart {\n fun cost()=7\n fun run()=cost()\n}\n'],['B.kt','package other\nfun price()=2\n']]))
 assert.equal(k.calls.length,0)
 assert.equal(k.unresolved.length,1)
})

test('explicit Kotlin import into a selected shared library is a candidate, never a sibling app guess',async()=>{
 const files=new Map([['app/A.kt','package ui\nimport kit.label as describe\nfun title() = describe()\n'],
  ['shared/B.kt','package kit\nfun label() = 2\n']])
 const owners=new Map([['app/A.kt','app'],['shared/B.kt',{product:'shared',shared:true}]])
 const result=await languageSymbols(files,owners)
 assert.equal(result.calls.length,1)
 assert.equal(result.calls[0].confidence,'candidate')
 assert.equal(result.calls[0].importLine,2)
 owners.set('shared/B.kt','other')
 assert.equal((await languageSymbols(files,owners)).calls.length,0)
 owners.set('shared/B.kt',{product:'shared',shared:true})
 files.set('app/C.kt','package kit\nfun label() = 3\n')
 owners.set('app/C.kt','app')
 assert.equal((await languageSymbols(files,owners)).calls.length,0)
 files.set('app/A.kt','package kit\nfun title() = label()\n')
 files.delete('app/C.kt')
 assert.equal((await languageSymbols(files,owners)).calls.length,0)
})

test('Kotlin library access preserves internal boundaries, ambiguous exports and confidence in both directions',async()=>{
 const files=new Map([['main.kt','package client\nimport org.helper\nfun call()=helper()\n'],
  ['common/x.kt','package org\ninternal fun helper()=0\n']])
 const owners=new Map([['common/x.kt',{product:'common',shared:true}],['shared/y.kt',{product:'shared',shared:true}]])
 assert.equal((await languageSymbols(files,owners)).calls.length,0)
 files.set('common/x.kt','package org\nfun helper()=1\n')
 const out=await languageSymbols(files,owners)
 assert.equal(out.imports[0].confidence,'candidate')
 assert.equal(out.calls[0].confidence,'candidate')
 files.set('shared/y.kt','package org\nfun helper()=2\n')
 for(const input of [files,new Map([...files].reverse())])assert.equal((await languageSymbols(input,owners)).calls.length,0)
})

test('two shared modules exporting the same name are ambiguous to a caller inside one of them',async()=>{
 const files=new Map([['common/client.kt','package client\nimport lib.helper\nfun use()=helper()\n'],
  ['common/local.kt','package lib\nfun helper()=0\n'],['shared/remote.kt','package lib\nfun helper()=1\n']])
 const owners=new Map([...files].map(([p])=>[p,{product:p.split('/')[0],shared:true}]))
 for(const input of [files,new Map([...files].reverse())])assert.equal((await languageSymbols(input,owners)).calls.length,0)
})

import {parseLanguages} from './language-pass.mjs'
import {scanBudget} from './scan-budget.mjs'
import {extractLanguages} from './language-symbols.mjs'
test('language groups isolate failures and cancellation, then resolve cross-group imports on retry',async()=>{
 const files=new Map([['a.py','from b import g\ndef h(): return g()\n'],['broken.py','if :'],['b.py','def g(): return 1\n']])
 const {caps}=scanBudget({groupFiles:1})
 const saved=new Map()
 for(const [p,text]of files)saved.set(p,await extractLanguages(new Map([[p,text]]),caps))
 const run=group=>saved.get([...group.keys()][0])
 const parse=opts=>parseLanguages(files,new Map(),caps,{run,...opts})
 const failed=parse({run:group=>{
  if(group.has('broken.py'))throw Object.assign(Error(),{code:'GRAMMAR_TIMEOUT'})
  return run(group)
 }})
 assert.deepEqual(failed.parsed,['a.py','b.py'])
 assert.equal(failed.calls.length,1)
 assert.equal(failed.overflows[0].resource,'workerMs')
 const controller=new AbortController()
 const stopped=parse({signal:controller.signal,run:g=>{controller.abort();return run(g)}})
 assert.deepEqual(stopped.parsed,['a.py'])
 assert.equal(stopped.deferred.length,2)
 const result=parseLanguages(files,new Map(),caps)
 assert.deepEqual(result.parsed,failed.parsed)
 assert.deepEqual(result.calls,failed.calls)
 assert.equal(new Set(result.symbols.map(s=>s.id)).size,result.symbols.length)
})

test('Python same-line calls use distinct end-exclusive columns',async()=>{
 const text='def f(): pass\nf(); f()\n'
 const graph=await languageSymbols(new Map([['module.py',text]]))
 assert.deepEqual(graph.calls.map(e=>[e.line,e.column,e.endLine,e.endColumn]),[[2,1,2,4],[2,6,2,9]])
})

test('self resolves a single class-local method and never aliases another receiver',async()=>{
 const source=[
  'class Cart:', '    def fee(self): return 1',
  '    def total(self, other): return self.fee() + other.fee()',
  'class Invoice:', '    def fee(self): return 2',
  '    def total(self): return self.fee()',
  '    def changed(self, other):','        self = other','        return self.fee()',
  '    @staticmethod','    def static(self): return self.fee()',
  'class Replaced:', '    def fee(self): return 3','    def total(self): return self.fee()',
  '    def assign(self, other): self.fee = other'
 ].join('\n')+'\n'
 const g=await languageSymbols(new Map([['cart.py',source]]))
 const decl=new Map(g.symbols.map(s=>[s.id,s]))
 assert.deepEqual(g.calls.map(c=>[c.line,decl.get(c.to).line]),[[3,2],[6,5]])
 for(const c of g.calls)assert.equal(decl.get(c.from).parentId,decl.get(c.to).parentId)
 assert.deepEqual(g.unresolved.map(r=>r.line),[3,9,11,14])
 const site=e=>source.split('\n')[e.line-1].slice(e.column-1,e.endColumn-1)
 assert.equal(site(g.calls[0]),'self.fee()')
 assert.equal(site(g.unresolved[0]),'other.fee()')
})

test('writing an unrelated instance field does not shadow the receiver',async()=>{
 const text='class Cart:\n    def price(self): return 1\n    def process(self):\n        self.last = self.price()\n        return self.price()\n'
 const graph=await languageSymbols(new Map([['cart.py',text]]))
 assert.deepEqual(graph.calls.map(e=>e.line),[4,5])
})

test('import binding self never resolves as an instance',async()=>{
 for(const statement of ['import other as self','from other import obj as self']){
  const body='class A:\n    def fee(self): return 1\n    def total(self):\n        '+statement+'\n        return self.fee()\n'
  const g=await languageSymbols(new Map([['x.py',body]]))
  assert.equal(g.calls.length,0)
  assert.equal(g.unresolved.length,1)
 }
})

test('Kotlin this binds nested classes locally and rejects extension and lambda receivers',async()=>{
 const text=[
  'class Outer {',' fun fee()=1',' fun total()=this.fee()',
  ' class Inner {','  fun fee()=2','  fun total()=this.fee()',' }',
  ' fun Other.totalOther()=this.fee()',' fun test(other:Other)=with(other){ this.fee() }','}',
  'fun Outer.fee()=9','class Other {',' fun fee()=4','}'
 ].join('\n')+'\n'
 const g=await languageSymbols(new Map([['Outer.kt',text]]))
 const symbols=new Map(g.symbols.map(x=>[x.id,x]))
 assert.deepEqual(g.calls.map(c=>[c.line,symbols.get(c.to).line]),[[3,2],[6,5]])
 assert.ok(g.unresolved.some(c=>c.line===8))
 assert.ok(g.unresolved.some(c=>c.line===9&&text.split('\n')[8].slice(c.column-1,c.endColumn-1)==='this.fee()'))
})

test('a comment between receiver and name never turns a Kotlin extension into a class method',async()=>{
 const text='class Outer {\n fun fee()=1\n fun Other./*ok*/total()=this.fee()\n}\nclass Other {\n fun fee()=2\n}\n'
 const g=await languageSymbols(new Map([['Outer.kt',text]]))
 assert.equal(g.calls.length,0)
 assert.equal(g.unresolved[0].line,3)
 assert.equal(g.symbols.find(x=>x.name==='total').extension,true)
})

test('explicit super targets the local base while dispatch through self or this may be overridden',async()=>{
 const files=new Map([
  ['base.py',[
   'class Base:', '    def value(self): return 1','    def use(self): return self.value()',
   'class A(Base):','    def value(self): return super().value()',
   'class B(Base):','    def value(self): return 2',
   'class Unknown(External):','    def use(self): return super().value()'
  ].join('\n')+'\n'],
  ['Base.kt',[
   'open class Base {',' open fun value()=1',' fun use()=this.value()','}',
   'class A: Base() {',' override fun value()=super.value()','}',
   'class B: Base() {',' override fun value()=2','}'
  ].join('\n')+'\n']
 ])
 const s=await languageSymbols(files)
 for(const path of files.keys()){
  const edges=s.calls.filter(e=>e.path===path)
  assert.equal(edges.length,1,path)
  assert.equal(s.symbols.find(v=>v.id===edges[0].to).line,2)
  assert.equal(s.unresolved.find(e=>e.path===path&&e.line===3)?.candidateIds?.length,3)
 }
 assert.ok(s.unresolved.some(e=>e.path==='base.py'&&e.line===9))
})

test('Kotlin overloads require one viable literal or arity match, with optional tails respected',async()=>{
 const body=[
  'class Cart {',
  ' fun fee(x:Int)=1',
  ' fun fee(x:String,flag:Boolean=false)=2',
  ' fun use(a:Any){',
  '  this.fee(1)',
  '  this.fee("PRIVATE_123")',
  '  this.fee(a)',
  '  this.fee(a,true)',
  ' }','}',
  'fun choose(x:Int)=1',
  'fun choose(x:String)=2',
  'fun run()=choose(7)'
 ].join('\n')+'\n'
 const g=await languageSymbols(new Map([['cart.kt',body]]))
 assert.deepEqual(g.calls.map(c=>[c.line,g.symbols.find(x=>x.id===c.to).line]),[[5,2],[6,3],[8,3],[13,11]])
 assert.equal(g.unresolved[0].line,7)
 assert.equal(g.unresolved[0].candidateIds.length,2)
 assert.doesNotMatch(JSON.stringify(g),/PRIVATE_123/)
})

test('a Kotlin comment cannot turn an optional overload parameter into a required one',async()=>{
 const s=await languageSymbols(new Map([['Cart.kt',[
  'class Cart {',' fun fee(x:Int)=1',
  ' fun fee(x:String,flag:Boolean /* optional */ = false)=2',
  ' fun use(a:String)=this.fee(a)','}'
 ].join('\n')+'\n']]))
 assert.equal(s.calls.length,0)
 assert.equal(s.unresolved[0].candidateIds.length,2)
})

test('Python explicit re-export alias chain preserves the one defining node and rejects cycles',async()=>{
 const files=new Map([
  ['billing/core.py','def price(): return 2\n'],
  ['billing/base.py','from .core import price as value\n'],
  ['billing/__init__.py','from .base import value as checkout\n'],
  ['main.py','from billing import checkout as pay\ndef run(): return pay()\n']
 ])
 const g=await languageSymbols(files)
 assert.equal(g.calls.length,1)
 const target=g.symbols.find(s=>s.id===g.calls[0].to)
 assert.equal(target.path,'billing/core.py')
 assert.equal(g.imports.length,3)
 assert.ok(g.imports.every(i=>i.to===target.id))
 files.set('billing/base.py','from billing import checkout as value\n')
 assert.equal((await languageSymbols(files)).calls.length,0)
 files.set('billing/base.py','from .core import price as value\nvalue=another\n')
 assert.equal((await languageSymbols(files)).calls.length,0)
})

test('an unrelated module import preserves a valid export, conflicting definitions prevent false chains',async()=>{
 const files=new Map([
  ['main.py','from helper import price\ndef demo(): return price()\n'],
  ['helper.py','import os\nfrom library import price\n'],
  ['library.py','import sys\ndef price(): return 1\n']
 ])
 const linked=await languageSymbols(files)
 assert.equal(linked.calls.length,1)
 assert.equal(linked.symbols.find(s=>s.id===linked.calls[0].to).path,'library.py')
 files.set('helper.py','from library import price\ndef price(): return 2\n')
 assert.equal((await languageSymbols(files)).calls.length,0)
})

test('same names across modules, files and scopes do not overwrite one another',async()=>{
 for(const filename of ['invoice.py','tax_rules.py']){
  const source='def invoice(): return 1\nclass Invoice:\n    def invoice(self): return 2\n    def use(self): return self.invoice()\ndef run(): return invoice()\n'
  const files=new Map([['a/'+filename,source],['b/'+filename,source]])
  const graph=await languageSymbols(files)
  const byId=new Map(graph.symbols.map(s=>[s.id,s]))
  assert.equal(graph.symbols.length,12)
  assert.equal(byId.size,12)
  assert.equal(graph.calls.length,4)
  for(const site of graph.calls){
   const target=byId.get(site.to)
   assert.equal(target.path,site.path)
   assert.equal(target.line,site.line===4?3:1)
  }
 }
})

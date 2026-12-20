import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {parserIssues} from './parser-contract.mjs'
import {syntaxAnalysis} from './syntax-analysis.mjs'
import {symbolGraph} from './symbol-graph.mjs'

test('one declaration, reference and error contract across script and grammar parsers',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-parser-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const files={
  'cost.ts':'export function cost(){return 1}',
  'cart.ts':"import {cost} from './cost';export function total(){cost();unknown()}",
  'cost.py':'def cost(): return 1\n','cart.py':'from cost import cost\ndef total():\n    cost()\n    unknown()\n',
  'Cost.kt':'package rates\nfun cost()=1\n',
  'Cart.kt':'package home\nimport rates.cost\nfun total(){ cost(); unknown() }\n',
  'bad.ts':'function bad( {','bad.py':'def broken( :','Bad.kt':'fun ? invalid('
 }
 for(const [path,body]of Object.entries(files))writeFileSync(join(root,path),body)
 const result=syntaxAnalysis(root,Object.keys(files))
 const {coverage}=result
 assert.deepEqual(parserIssues(result,coverage),[])
 assert.equal(coverage.counts.failed,3)
 assert.deepEqual(coverage.files.filter(f=>f.status==='failed').map(f=>f.path),['Bad.kt','bad.py','bad.ts'])
 assert.equal(result.calls.length,3)
 assert.equal(result.unresolved.length,3)
 assert.equal(result.imports.length,3)
 assert.ok(result.calls.every(x=>x.endLine>=x.line))
 assert.equal(symbolGraph(result).summary.byKind.call,3)
 const broken=structuredClone(result)
 broken.symbols[0].line=0
 broken.calls[0].to='missing'
 broken.unresolved[0].reason=''
 assert.equal(parserIssues(broken,coverage).length,3)
})

test('one-based UTF-16 ranges select declarations and calls with BOM, emoji and LF or CRLF',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-unicode-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const samples={
  'test.ts':['export function price(){return 1}','export function total(){const s="\u{1F642}\u00E9"; return price()}'],
  'test.kt':['fun price()=1','fun total():Int { val s="\u{1F642}\u00E9"; return price() }'],
  'test.py':['def price(): return 1','def total():','    s="\u{1F642}\u00E9"; return price()']
 }
 for(const newline of ['\n','\r\n'])for(const bom of ['','\uFEFF']){
  for(const [name,lines]of Object.entries(samples))writeFileSync(join(root,name),bom+lines.join(newline)+newline)
  const data=syntaxAnalysis(root,Object.keys(samples))
  assert.equal(data.coordinates.columnUnit,'UTF-16')
  assert.equal(data.coordinates.initialBOM,'excluded')
  assert.equal(data.calls.length,3)
  function slice(site){
   const lines=samples[site.path].slice(site.line-1,site.endLine)
   lines[lines.length-1]=lines.at(-1).slice(0,site.endColumn-1)
   lines[0]=lines[0].slice(site.column-1)
   return lines.join(newline)
  }
  for(const call of data.calls){
   assert.equal(slice(call),'price()')
   const target=data.symbols.find(x=>x.id===call.to)
   assert.equal(slice(target),samples[target.path][0])
   const caller=data.symbols.find(x=>x.id===call.from)
   assert.equal(slice(caller),samples[caller.path].slice(1).join(newline))
  }
 }
})

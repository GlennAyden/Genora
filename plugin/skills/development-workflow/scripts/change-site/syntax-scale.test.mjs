import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {syntaxAnalysis} from './syntax-analysis.mjs'
import {scanProject} from './scan-project.mjs'

test('inventory and exact call pairs survive the previous 300-file boundary',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-scale-')),paths=[],expected=[]
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 for(const count of [299,300,301,320,1000]){
  while(paths.length<count){
   const suffix=String(paths.length).padStart(3,'0'),path='stock'+suffix+'.ts'
   paths.push(path)
   expected.push([path,2,'cart'+suffix,path,'increase'+suffix])
   writeFileSync(join(root,path),'export function increase'+suffix+'(n: number) { return n + 1; }\n'+
    'export function cart'+suffix+'(n: number) { return increase'+suffix+'(n); }\n')
  }
  const full=count===320||count===1000
  const result=full?scanProject(root,{products:['all']}).syntax:syntaxAnalysis(root,paths)
  const {coverage,calls,symbols}=result
  const byId=new Map(symbols.map(s=>[s.id,s]))
  const actual=calls.map(e=>[e.path,e.line,byId.get(e.from).name,byId.get(e.to).path,byId.get(e.to).name])
  t.diagnostic(JSON.stringify({full,count,inspected:coverage.inspected,calls:actual.length,
   groups:coverage.batches.groups,compilerPeak:coverage.batches.peakCompilerFiles,limits:result.limits,peakRSSKiB:process.resourceUsage().maxRSS}))
  assert.equal(coverage.inspected,count)
  assert.equal(coverage.counts.complete,count)
  assert.deepEqual(actual,expected)
  assert.equal(symbols.length,3*count)
  assert.ok(symbols.every(s=>s.path&&s.product==='.'&&s.kind&&s.line>=1&&s.column>=1&&s.syntaxHash))
  assert.ok(coverage.batches.peakCompilerFiles<=128)
  assert.equal(coverage.batches.compilerGroups,Math.ceil(count/128))
  if(count===1000){
   const smaller=syntaxAnalysis(root,paths,{budget:{groupFiles:50}})
   assert.deepEqual(smaller.symbols,symbols)
   assert.deepEqual(smaller.calls,calls)
   assert.equal(smaller.coverage.batches.peakCompilerFiles,50)
   t.diagnostic(JSON.stringify({compilerPeak:50,peakRSSKiB:process.resourceUsage().maxRSS}))
  }
 }
 const limited=syntaxAnalysis(root,paths,{budget:{files:3}})
 assert.equal(limited.coverage.counts.deferred,997)
 assert.ok(limited.coverage.files.slice(3).every(f=>f.reason==='files'))
 assert.deepEqual(limited.coverage.files.slice(3).map(f=>f.path),paths.slice(3))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {schema} from './validate.mjs'
import {inspectArchitecture} from './architecture.mjs'

function inspect(t,bodies){
 const base=mkdtempSync(join(tmpdir(),'genora-imports-'))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 const files=Object.entries(bodies).map(([path,value],i)=>{
  const file=join(base,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,value)
  return {targetId:'REF-'+i,path,found:true}
 })
 const m={id:'PRJ-1',architectureVersion:1,capabilities:['api','mobile'],screens:[]}
 return inspectArchitecture(m,{nodes:new Map(),rules:schema['x-genora']},base,files)
}
test('mapped imports in five languages use the same architecture and impact edges',t=>{
 const a=inspect(t,{
  'src/mobile/Home.kt':'package pages\nimport logic.Loans',
  'src/modules/Loans.kt':'package logic\nclass Loans',
  'src/mobile/home.dart':"import '../modules/loans.dart';",
  'src/modules/loans.dart':'class Loans {}',
  'src/mobile/home.py':'from ..modules.loans import find',
  'src/modules/loans.py':'def find(): pass',
  'src/mobile/Home.cs':'using Loans.Contract;',
  'src/modules/Loans.cs':'namespace Loans.Contract;\nclass Loan {}',
  'src/mobile/main.rs':'mod loans;',
  'src/mobile/loans.rs':'pub fn run() {}'
 })
 assert.equal(a.dependencies.length,5)
 assert.equal(a.issues.filter(x=>x.kind==='boundary').length,4)
 assert.deepEqual(new Set(a.languages.map(x=>x.language)),new Set(['Kotlin','C#','Python','Dart','Rust']))
 assert.ok(a.languages.every(x=>x.checked===2&&!x.skipped&&x.limits))
})
test('ambiguous names, unsupported languages and comments never generate guessed edges',t=>{
 const a=inspect(t,{
  'src/mobile/main.py':'import loans\n# import hidden\n"""example\nimport hidden\n"""',
  'src/modules/a/loans.py':'','src/modules/b/loans.py':'','src/modules/hidden.py':'',
  'src/mobile/view.swift':'import SwiftUI'
 })
 assert.equal(a.dependencies.length,0)
 assert.equal(a.nonRelative,1)
 assert.deepEqual(a.skipped,['src/mobile/view.swift'])
})
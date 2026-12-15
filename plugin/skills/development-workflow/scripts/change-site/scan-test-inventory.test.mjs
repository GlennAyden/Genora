import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {testSignals} from './scan-test-signals.mjs'
import {reconcileDeclarations} from './scan-cases.mjs'
import {scanProfile} from './scan-profile.mjs'
import {scanProject} from './scan-project.mjs'

function fixture(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-inventory-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,source] of Object.entries(files)){
  const file=join(root,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,source)
 }
 return root
}

test('for-of inputs count rows without treating each row as an executed test',()=>{
 const source=[
  "import { test as check } from 'node:test'",
  "for(const [name, fn, values] of [['first',load,[1,2]],['second',fn,[3]],['third',fn,[4]]]){",
  ' check(\x60sample \x24{name}\x60,()=>{for(const x of values){assert.ok(fn(x))}})',
  '}',
  'test("plain",()=>{for(const y of [1,2]) assert.equal(y,y)})',
  '// for(const fake of [9]) { test("hidden",fn) }'
 ].join('\n')
 const result=testSignals('tests/load.test.mjs',source)
 assert.deepEqual(result,{declarations:2,parameterized:1,staticRows:3,dynamicTables:0,assertions:2,mocks:0})
})

test('loop titles stay unconfirmed and dynamic tables never imply a known cardinality',()=>{
 const source=[
  'for(const {id} of [{id:1},{id:2}] as const){ test("constant",()=>run(id)) }',
  'for(let sample of fromFile()) { it("input",()=>run(sample)) }',
  'for(const row of [1,...tail]) test("spread",fn)',
  'for(const row of rows){ test.each([1,2])("nested", fn) }'
 ].join('\n')
 const path='tests/load.test.ts'
 const s=testSignals(path,source)
 assert.deepEqual([s.declarations,s.parameterized,s.staticRows,s.dynamicTables],[4,4,2,3])
 const result={}
 reconcileDeclarations(path,source,[{result,c:{name:'constant'}}])
 assert.equal(result.status,'unknown')
 assert.equal(result.parameterRows,2)
})

test('imported test clients retain consumers but do not inflate the suite inventory',t=>{
 const helper='tests/login-client.mjs'
 const files={
  [helper]:'export function testClient(){assert.equal(1,1)}',
  'tests/login.test.mjs':"import {testClient} from './login-client.mjs'\ntest('login',testClient)",
  'tests/roles.test.mjs':"import {testClient as request} from './login-client.mjs'\ntest('roles',request)"
 }
 const root=fixture(t,files)
 const result=scanProject(root)
 assert.deepEqual(result.tests.map(t=>t.path),['tests/login.test.mjs','tests/roles.test.mjs'])
 assert.deepEqual(result.testSupport[0].importedBy,['tests/login.test.mjs','tests/roles.test.mjs'])
 assert.equal(result.testSupport[0].path,helper)
 assert.equal(result.testBudget.filesRead,3)
 assert.ok(!result.relationships.some(row=>row.kind==='test'&&row.path===helper))
 const model={cases:[{id:'TC-1',testFile:helper,name:'Explicit case'}]}
 const mapped=scanProfile(root,Object.keys(files),[],{model})
 assert.ok(!mapped.testSupport)
 assert.deepEqual(mapped.tests.find(t=>t.path===helper).caseIds,['TC-1'])
})

test('real test modules, unknown registrations and unreferenced utilities remain visible',t=>{
 const files={
  'tests/alias-client.mjs':"import { test as check } from 'node:test'; check('alias',fn); export const data=1",
  'tests/unused-helper.mjs':'export function load(){}',
  'tests/opaque-client.mjs':'installChecks()',
  'tests/login-client.test.mjs':'export function setup(){}',
  'tests/main.test.mjs':"import './alias-client.mjs'; import './opaque-client.mjs'; import './login-client.test.mjs'; test('ok',fn)"
 }
 const result=scanProfile(fixture(t,files),Object.keys(files))
 assert.equal(result.tests.length,5)
 assert.equal(result.testSupport,undefined)
})

test('filtered bundles, missing sources and protected paths have separate diagnostics',t=>{
 const root=fixture(t,{
  'tests/runtime.test.mjs':"test('bundle',async()=>{ await import('../dist/server/unpublished.js') })",
  'dist/server/unpublished.js':"throw Error('NEVER LOAD THIS')",
  'tests/unknown.test.mjs':"import '../src/unavailable.js'; test('missing',fn)",
  'tests/blocked.test.mjs':"import '../private/dist/confidential.js'; test('private',fn)"
 })
 const result=scanProject(root)
 assert.equal(result.testBudget.buildImports,1)
 assert.equal(result.testBudget.unresolvedImports,2)
 assert.equal(result.tests.find(t=>t.path==='tests/runtime.test.mjs').buildImports,1)
 const diagnostics=result.dependencies.diagnostics
 assert.equal(diagnostics.find(d=>d.from==='tests/runtime.test.mjs').reasonCode,'build-output')
 assert.equal(diagnostics.find(d=>d.from==='tests/unknown.test.mjs').status,'missing')
 assert.equal(diagnostics.find(d=>d.from==='tests/blocked.test.mjs').reasonCode,'filtered-path')
 assert.doesNotMatch(JSON.stringify(result),/unpublished|NEVER LOAD|confidential/)
})

test('one exact bound template matches one declaration without expanding rows or claiming execution',()=>{
 const title='suite \x24{label} with entries'
 const source='for(const [label, source] of [["A",a],["B",b],["C",c]]) {\n test(\x60'+title+'\x60,()=>check(source))\n}'
 const record=name=>({result:{},c:{name}})
 const cases=[record(title),record('suite A with entries')]
 reconcileDeclarations('tests/demo.test.mjs',source,cases)
 assert.equal(cases[0].result.status,'matched')
 assert.equal(cases[0].result.line,2)
 assert.equal(cases[0].result.parameterRows,3)
 assert.match(cases[0].result.reason,/not verified/)
 assert.notEqual(cases[1].result.status,'matched')
 const duplicate=[record(title),record(title)]
 reconcileDeclarations('tests/demo.test.mjs',source,duplicate)
 assert.ok(duplicate.every(c=>c.result.status==='ambiguous'))
 for(const other of [source.replace('label, source','different, source'),source.replace('label}', 'label.trim()}'),source.replace(/\[\["A".*\]\]/,'getRows()')]){
  const c=record(title)
  reconcileDeclarations('tests/demo.test.mjs',other,[c])
  assert.notEqual(c.result.status,'matched')
 }
})

import {importChecks,recordedImportGate} from './import-readiness.mjs'
test('import and acceptance drop a proven test helper from unmapped candidates only in the scanned projection',t=>{
 const helper='tests/fetch-client.js',model={content:{},schemaVersion:1}
 const root=fixture(t,{[helper]:'export function fetchClient(){}',
 'tests/events.test.js':"import {fetchClient} from './fetch-client.js';test('event',()=>fetchClient())"})
 const files=[{path:helper,found:true,caseIds:[]},{path:'tests/events.test.js',found:true,caseIds:['T1']}]
 const inv={sources:{files}}
 model.content.importChecks=importChecks(model,inv)
 const scan=scanProject(root)
 const notes=()=>recordedImportGate(model,inv,[],scan).notes.filter(n=>n.includes('no recorded case'))
 assert.equal(scan.testSupport[0].path,helper)
 assert.deepEqual(notes(),[])
 files.push({path:'tests/unclassified.test.js',found:true,caseIds:[]})
 assert.match(notes()[0],/^1 test file candidate has/)
 assert.equal(recordedImportGate(model,inv,[]).notes.filter(n=>n.includes('no recorded case')).length,1)
})

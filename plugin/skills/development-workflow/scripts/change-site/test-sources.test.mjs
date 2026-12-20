import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync,realpathSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {testSources,discoveryReader} from './test-sources.mjs'

function setup(t){
 const base=realpathSync.native(mkdtempSync(join(tmpdir(),'genora-sources-')))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 const room=join(base,'.room')
 mkdirSync(room)
 const put=(path,value='throw Error("Never execute a discovered test")')=>{
  const file=join(base,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,typeof value==='string'?value:JSON.stringify(value))
  return file
 }
 return {base,room,put}
}
test('mapped and discovered files are unique and uncertain paths never count as absent tests',t=>{
 const {room,put}=setup(t)
 const code=put('src/orders.spec.ts')
 put('tests/test_catalog.py')
 put('app/src/test/OrdersTest.kt')
 put('test/account_test.dart')
 put('src/ExampleTests.swift')
 put('test/empty.test.js','')
 for(const hidden of ['.git','.room','.env','node_modules','build','dist','secrets','coverage','vendor'])put(hidden+'/skip.test.ts')
 const cases=[{id:'C-1',testFile:'src\\orders.spec.ts'},{id:'C-2',testFile:'./src/orders.spec.ts'},{id:'C-3',testFile:'missing.ts'}]
 const {files,limits}=testSources(room,{schemaVersion:1,cases})
 assert.equal(files.length,7)
 assert.ok(limits.length)
 assert.deepEqual(files.find(x=>x.path==='src/orders.spec.ts'),{path:'src/orders.spec.ts',found:true,caseIds:['C-1','C-2'],origin:'metadata+repository'})
 assert.equal(files.find(x=>x.path==='missing.ts').found,false)
 assert.equal(files.find(x=>x.path.includes('empty')).found,null)
 assert.equal(readFileSync(code,'utf8'),'throw Error("Never execute a discovered test")')
})
test('legacy sources do not trigger repository scans, reports are explicit',t=>{
 const {base,room,put}=setup(t)
 put('lib/feature.test.ts')
 put('coverage/coverage-summary.json',{total:{lines:{total:1,covered:1,pct:100}}})
 for(const [root,m] of [[base,{schemaVersion:1}],[room,{}]]){
  const data=testSources(root,m)
  assert.deepEqual(data.files,[])
  assert.deepEqual(data.reports,[])
  assert.ok(data.limits.length)
 }
 assert.deepEqual(testSources(room,{schemaVersion:1}).reports,[])
})
test('only current Istanbul reports expose metrics and empty denominators stay unknown',t=>{
 const {room,put}=setup(t)
 const path='coverage/coverage-summary.json'
 const file=put(path,{total:{lines:{total:3,covered:2,pct:66.66},branches:{total:0,covered:0,pct:100}}})
 const item={path,tool:'istanbul',revision:'r2',platformId:'TGT-WEB',device:'Desktop',environment:'local'}
 const watched=new Set()
 const read=revision=>testSources(room,{schemaVersion:1,testing:{revision,reports:[item]}},watched).reports[0]
 assert.equal(read().state,'unknown')
 assert.deepEqual(read('r1').metrics,[])
 assert.equal(read('r1').state,'outdated')
 const current=read('r2')
 assert.equal(current.state,'current')
 assert.equal(current.platformId,'TGT-WEB')
 assert.equal(current.environment,'local')
 assert.ok(watched.has(file))
 assert.deepEqual(current.metrics,[{name:'lines',total:3,covered:2,pct:66.66},{name:'branches',total:0,covered:0,pct:null}])
 put(path,{total:{lines:{total:3,covered:4}}})
 assert.equal(read('r2').state,'invalid')
 put(path,'not JSON')
 assert.equal(read('r2').state,'invalid')
})
test('Jest adds only repository-local suite names and does not publish assertions or infer runs',t=>{
 const {room,put}=setup(t)
 const file=put('lib/feature.js')
 const secret='private log contents'
 put('test-results/jest.json',{testResults:[{name:file,message:secret},{name:'../not-in-project.js'},{name:file},{name:'tests/removed.js'}]})
 const m={schemaVersion:1,testing:{revision:'r1',reports:[{tool:'jest',revision:'r1',path:'test-results/jest.json'}]}}
 const sources=testSources(room,m)
 assert.equal(sources.reports[0].state,'current')
 assert.equal(sources.files.length,2)
 assert.equal(sources.files.find(x=>x.path==='lib/feature.js').origin,'jest')
 assert.equal(sources.files.find(x=>x.path==='tests/removed.js').found,false)
 assert.deepEqual(sources.reports[0].metrics,[])
 assert.ok(!JSON.stringify(sources).includes(secret))
 assert.equal(m.runs,undefined)
})
test('rejects unsafe report sources, skips redirected folders and limits recursive discovery',t=>{
 const {room,base,put}=setup(t)
 put('secrets/r.json',{total:{lines:{total:1,covered:1}}})
 symlinkSync(join(base,'secrets'),join(base,'external'),process.platform==='win32'?'junction':'dir')
 put('a/'.repeat(17)+'deep.test.js')
 const paths=['../report.json','external/r.json','secrets/r.json','missing.json']
 const data=testSources(room,{schemaVersion:1,testing:{revision:'r',reports:paths.map(path=>({path,tool:'istanbul',revision:'r'}))}})
 assert.deepEqual(data.reports.map(x=>x.state),['invalid','invalid','invalid','missing'])
 assert.deepEqual(data.files,[])
 assert.ok(data.limits.some(x=>x.includes('16')))
})

test('legacy discovery is opt-in, bounded to .room and never turns declarations into results',t=>{
 const {room,base,put}=setup(t)
 const file=put('tests/a.test.mjs',[
  "import test from 'node:test'",
  "throw Error('do not expose or execute')",
  "test('private title',()=>{})",
  "/* test('ignored',()=>{}) */",
  "const sample = \x60\ntest('not a declaration')\n\x60",
  "  test.skip('also declared',()=>{})"
 ].join('\n'))
 put('tests/b.test.cjs',"const { it } = require('node:test'); it('another label',()=>{})")
 put('tests/request-client.mjs','export function request(){}')
 put('tests/other.spec.js',"import {test} from 'vitest'; test('not counted',()=>{})")
 put('private/secret.test.js')
 const options={discoverTests:true},watched=new Set(),m={}
 for(const data of [testSources(room,m),testSources(base,m,watched,options)]){
  assert.equal(data.discovery.state,'unavailable')
  assert.equal(data.discovery.declarations,null)
  assert.deepEqual(data.files,[])
 }
 const data=testSources(room,m,watched,options)
 assert.equal(data.discovery.state,'available')
 assert.equal(data.discovery.declarations,3)
 assert.equal(data.files.length,3)
 assert.ok(data.files.every(x=>!x.caseIds.length))
 assert.ok(watched.has(file))
 assert.doesNotMatch(JSON.stringify(data),/private title|another label|do not expose|secret\.test/)
 assert.deepEqual(m,{})
})
test('schema discovery stays filename-only unless requested and bounded reads signal partial discovery',t=>{
 const {room,put}=setup(t)
 put('tests/huge.test.js',' '.repeat(512*1024+1))
 put('tests/valid.test.js',"import {test} from 'node:test'\ntest('title',()=>{})")
 const model={schemaVersion:1}
 const defaults=testSources(room,model)
 assert.equal(defaults.discovery.declarations,null)
 assert.equal(defaults.files.length,2)
 const data=testSources(room,model,new Set(),{discoverTests:true})
 assert.equal(data.discovery.state,'partial')
 assert.equal(data.discovery.skipped,1)
 assert.equal(data.discovery.declarations,1)
 assert.deepEqual(data.files,defaults.files)
})

test('detects placeholders independently from execution evidence',async()=>{
 const {sourceSignal}=await import('./test-sources.mjs')
 assert.equal(sourceSignal('x.py','# def test_a(): pass'),'empty')
 assert.equal(sourceSignal('x.ts','// test("skip")\n/* no test */'),'empty')
 assert.equal(sourceSignal('x.ts','test("submit", fn)'),'candidate')
 assert.equal(sourceSignal('x.rs','register_dynamic_suite();'),'unknown')
})

test('discovery confines reads and never returns binary content to text parsers',t=>{
 const {base,put}=setup(t)
 const outside=mkdtempSync(join(tmpdir(),'genora-outside-'))
 t.after(()=>rmSync(outside,{recursive:true,force:true,maxRetries:3}))
 const marker='SENSITIVE_FIXTURE_015'
 put('secrets.ts',marker)
 put('data.ts','x\0'+marker)
 put('ok.ts','ok')
 writeFileSync(join(outside,'foreign.ts'),marker)
 symlinkSync(outside,join(base,'external'),'junction')
 const read=discoveryReader(base)
 for(const path of ['secrets.ts','../foreign.ts','external/foreign.ts','./ok.ts','/foreign.ts','data.ts']){
  assert.throws(()=>read(path),e=>!String(e).includes(marker)&&(path==='external/foreign.ts'||e.code===(path==='data.ts'?'BINARY':'SCOPE')))
 }
 assert.equal(read('ok.ts'),'ok')
 assert.equal(read.usage().bytesRead,marker.length+4)
 assert.equal(discoveryReader(base,{bytes:true})('data.ts').length,marker.length+2)
})

test('binary test declarations are never treated as evidence',t=>{
 const {room,put}=setup(t)
 put('data.test.js','test("fake",()=>{});\0')
 const data=testSources(room,{schemaVersion:1},new Set(),{discoverTests:true})
 assert.equal(data.discovery.skipped,1)
 assert.equal(data.discovery.declarations,null)
 assert.equal(data.discovery.state,'partial')
})

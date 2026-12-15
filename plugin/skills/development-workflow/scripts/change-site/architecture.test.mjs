import test from 'node:test'
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {execFileSync,spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {init,project} from './project.mjs'
import {derive} from './derive.mjs'
import {inventory} from './inventory.mjs'
import {lookup,persist,diff} from './content-index.mjs'
import {capabilities} from './validate.mjs'
import {standards} from './standard-library.mjs'
import {standardValue} from './standard-value.mjs'

const cli=fileURLToPath(new URL('content.mjs',import.meta.url))
const feature={id:'FEAT-001',name:'Borrow'}
function fixture(t,caps=['web','api']){
 const base=mkdtempSync(join(tmpdir(),'genora-layout-'))
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 const root=join(base,'.room')
 init(root,'Books',caps)
 const put=(path,body='export const ok=true')=>{
  const file=join(base,path)
  mkdirSync(dirname(file),{recursive:true});writeFileSync(file,body)
 }
 const load=(changes={})=>{
  const input=project(root),m=JSON.parse(JSON.stringify({...input.render(),features:[feature],...changes}))
  const inv=inventory(input,m)
  return {...derive(m,inv).content,inv}
 }
 return {root,put,load}
}
test('regression: nested legacy status aliases render as text in Review',()=>{
 const alias=standards().find(x=>x.id==='02').values.statusAliases
 assert.match(standardValue(alias,'statusAliases'),/To do → Planned/)
 assert.doesNotMatch(standardValue(alias,'statusAliases'),/\[object Object\]/)
})
test('one architecture source, twelve unique topics, effective profiles cover all capabilities',t=>{
 const {load}=fixture(t,capabilities)
 const topic=standards().find(s=>s.id==='07')
 assert.deepEqual(topic.sections.map(s=>parseInt(s.label)),Array.from({length:12},(_,i)=>i+1))
 const {roots}=load().architecture
 for(const k of capabilities)assert.equal(roots[k],topic.values.codeRoots[k])
 assert.equal(load({capabilities:['api']}).architecture.roots.web,undefined)
 assert.ok(load({capabilities:[]}).architecture.issues.some(x=>x.kind==='profile'))
})
test('pre-architecture standards retain original case fields, IDs and resolution',t=>{
 const {load}=fixture(t)
 const x=load({architectureVersion:undefined,findings:[finding],cases:[{...tc,testFile:123}]})
 assert.equal(x.architecture,undefined)
 assert.equal(x.findings[0].state,'Resolved')
})
test('architecture CLI read only, opt-in and strict mode',t=>{
 const {root,put}=fixture(t)
 const cmd=['architecture',root,'--strict']
 const index=readFileSync(join(root,'INDEX.md'),'utf8')
 assert.equal(JSON.parse(execFileSync(process.execPath,[cli,...cmd])).version,1)
 put('.room/engineering.md','# Engineering\n~~~genora-data\n{"services":[{"id":"SVC-1","name":"API","source":"src/modules/missing.ts"}]}\n~~~')
 const result=spawnSync(process.execPath,[cli,...cmd])
 assert.equal(result.status,1)
 assert.equal(JSON.parse(result.stdout).issues[0].kind,'missing')
 assert.equal(readFileSync(join(root,'INDEX.md'),'utf8'),index)
 put('.room/INDEX.md',index.replace(/"architectureVersion": 1,/, ''))
 assert.equal(JSON.parse(execFileSync(process.execPath,[cli,...cmd])).active,false)
})
test('custom framework roots need rationale and reject unsafe paths and duplicates',t=>{
 const {load}=fixture(t)
 const codeLayout={roots:{web:'apps/site'}}
 assert.throws(()=>load({codeLayout}),/reason/)
 codeLayout.reason='App router'
 assert.equal(load({codeLayout}).architecture.roots.web,'apps/site')
 for(const web of ['../escape','app/.env.test','/abs','C:/data','src/modules','src/secrets/x','a/../b','a//b','src/.room']){
  codeLayout.roots.web=web
  assert.throws(()=>load({codeLayout}),/lokasi|ganda|tidak sah/)
 }
})
test('dynamic route aliases within scope and method are detected',t=>{
 const {load}=fixture(t)
 const screens=['/loans/:id','/loans/[key]/'].map((route,i)=>({id:'SCR-'+i,name:'Page',route}))
 const endpoints=['GET','POST','get'].map((method,i)=>({id:'API-'+i,name:'Loans',kind:'api',path:'/loans/{id}',method}))
 assert.equal(load({screens,endpoints}).architecture.issues.filter(x=>x.kind==='route').length,2)
})
test('module boundaries, private imports, shared direction and cycles on mapped files',t=>{
 const {put,load}=fixture(t)
 const files={
  'src/features/books/index.ts':"import '../loans/private'; import '../../modules/login';",
  'src/features/loans/private.ts':"import '../books/index';",
  'src/shared/util.js':"require('../features/books');",
  'src/modules/login.ts':"// import '../../features/books'\nexport const value=1",
  'src/modules/report.py':'def run(): pass'
 }
 const sources=Object.keys(files).map(path=>({targetId:feature.id,path}))
 for(const [path,body] of Object.entries(files))put(path,body)
 const {inv,architecture:a}=load({codeLayout:{sources}})
 assert.equal(a.importsChecked,5)
 assert.equal(a.skipped.length,0)
 assert.deepEqual(a.issues.map(i=>i.kind).sort(),['boundary','boundary','cycle','private'])
 assert.equal(lookup(inv,feature.id).codeFiles.length,5)
 put(sources[0].path,"import '../loans'")
 assert.notEqual(load({codeLayout:{sources}}).fingerprints[feature.id],inv.fingerprints[feature.id])
 assert.throws(()=>load({codeLayout:{sources:[...sources,sources[0]]}}),/ganda/)
})
test('regression: after a file move the index resolves the new path under the original binding ID',t=>{
 const {root,put,load}=fixture(t)
 const prior='src/features/search/catalog.tsx',next='src/features/catalog/catalog.tsx'
 const scan=source=>load({screens:[{id:'SCR-001',name:'Catalog',featureIds:[feature.id]}],
  bindings:[{id:'BIND-001',screenId:'SCR-001',source}]}).inv
 put(prior)
 const key='BIND-001'
 persist(root,scan(prior),'PRJ-1')
 put(next)
 const updated=scan(next)
 assert.ok(diff(root,updated).changed.includes(key))
 assert.equal(lookup(updated,feature.id).related.find(x=>x.id===key).code,next)
 persist(root,updated,'PRJ-1')
 const saved=JSON.parse(readFileSync(join(root,'.genora/index.json'),'utf8'))
 assert.equal(saved.entries.find(x=>x.id===key).code,next)
})
const finding={id:'FND-001',name:'Duplicate loan',severity:'High',priority:'P2',state:'Resolved',targetId:feature.id,reason:'New guard',regressionCaseId:'TC-001'}
const tc={id:'TC-001',targetId:feature.id,name:'Only one loan',kind:'unit',criterionIds:[],expected:'One loan',testFile:'tests/loan.test.js',testCommand:'node --test',reproduction:'Submit twice'}
function proof(load,testCase=tc){
 const cases=[testCase],findings=[finding]
 const fingerprint=load({cases,findings}).fingerprints[feature.id]
 const common={environment:'local',revision:'r1',at:'2026-12-13T10:00:00Z'}
 return {cases,findings,evidence:[{id:'EVD-001',kind:testCase.kind,targetId:feature.id,ref:'result.log',fingerprint,...common}],
  runs:[{id:'RUN-001',caseId:tc.id,result:'passed',evidenceIds:['EVD-001'],...common}]}
}
test('resolved bug without a permanent test reopens and prevents completion',t=>{
 const {load}=fixture(t)
 const data=load({findings:[{...finding,regressionCaseId:undefined}]})
 assert.equal(data.findings[0].state,'Open')
 assert.ok(data.features[0].readiness.after.includes('Temuan FND-001'))
 assert.ok(data.architecture.issues.some(x=>x.kind==='regression'))
 assert.throws(()=>load({findings:[finding]}),/regressionCaseId/)
 assert.throws(()=>load({findings:[finding],cases:[{...tc,targetId:'REQ-1'}],requirements:[{id:'REQ-1',featureId:feature.id,text:'Only one'}]}),/regressionCaseId/)
})
test('permanent test and fresh matching run close the bug until the test changes',t=>{
 const {load,put}=fixture(t)
 put(tc.testFile,"import test from 'node:test';test('one loan',()=>{})")
 put('.room/result.log','passed')
 const data=proof(load)
 assert.equal(load(data).findings[0].state,'Resolved')
 assert.equal(lookup(load(data).inv,tc.id).code,tc.testFile)
 put(tc.testFile,"import test from 'node:test';test('one loan changed',()=>{})")
 assert.equal(load(data).findings[0].state,'Open')
 assert.deepEqual(load(data).staleEvidence,['EVD-001'])
})
test('non-unit fallback needs reason, missing file and later failing run block closure',t=>{
 const {put,load}=fixture(t)
 put('.room/result.log','passed')
 assert.equal(load(proof(load)).findings[0].state,'Open')
 put(tc.testFile,'')
 assert.equal(load(proof(load)).findings[0].state,'Open')
 put(tc.testFile)
 const api={...tc,kind:'integration'}
 assert.equal(load(proof(load,api)).findings[0].state,'Open')
 const good=proof(load,{...api,testReason:'Requires database lock'})
 assert.equal(load(good).findings[0].state,'Resolved')
 good.runs.push({...good.runs[0],id:'RUN-002',at:'2026-12-13T12:00:00Z',result:'failed',evidenceIds:[]})
 assert.equal(load(good).findings[0].state,'Open')
})

test('a comment-only test file cannot close a regression with a recorded passing run',t=>{
 const {load,put}=fixture(t)
 put(tc.testFile,'// fixture only\n/* test("loan") */')
 put('.room/result.log','passed')
 const record=load(proof(load)).findings[0]
 assert.equal(record.state,'Open')
 assert.ok(record.regression.missing.includes('Test file contains no test code'))
})

test('only local unowned web styles are resources, missing and cross-boundary imports still need review',t=>{
 const {put,load}=fixture(t)
 const sources=['ui/start.js','server/enter.js'].map(path=>({path,targetId:feature.id}))
 put('ui/start.js',"import '../css/app.css';import '../css/missing.css';import '../css/module.js';import '../server/theme.css';import '../../outside.css';")
 put('css/app.css','body{}');put('css/module.js','');put('server/theme.css','body{}')
 put('server/enter.js',"import '../css/app.css';")
 const a=load({codeLayout:{roots:{web:'ui',api:'server'},reason:'separate assets',sources}}).architecture
 assert.deepEqual(a.localStyles,['css/app.css'])
 const issues=a.issues.filter(i=>i.kind==='boundary')
 for(const expected of ['missing.css','module.js','outside.css','server/theme.css','server/enter.js'])assert.ok(issues.some(i=>i.message.includes(expected)),expected)
 assert.equal(issues.some(i=>i.message.includes('ui/start.js')&&i.message.includes('app.css')),false)
})

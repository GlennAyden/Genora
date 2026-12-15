import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {readScopeManifest} from './scope-audit.mjs'
import {scanProject} from './scan-project.mjs'
import {traceInput} from './scan-regression.mjs'
import {createResolver} from './scan-dependencies.mjs'
import {importChecks,importGate} from './import-readiness.mjs'

const inputs=t=>{
 const folder=mkdtempSync(join(tmpdir(),'genora-snapshot-'))
 t.after(()=>rmSync(folder,{recursive:true,force:true}))
 const file=join(folder,'scope.json')
 const root=join(folder,'app')
 mkdirSync(join(root,'tests'),{recursive:true})
 return {file,root,scope:excluded=>{
  writeFileSync(file,JSON.stringify({version:1,kind:'snapshot',excluded}))
  return traceInput({'scope-manifest':file})
 }}
}
test('scope separates product exclusions, omitted files and unknown inputs without widening discovery',t=>{
 const {root,scope}=inputs(t)
 const from='tests/unit.test.js',local='src/present.js',other='tools/other.js'
 const {scopeManifest}=scope(['src/omitted.js','src/present.js'])
 const scopeInfo={scopeManifest,include:path=>path!==other,owner:()=>'.'}
 const resolver=createResolver(root,[from,local,other],scopeInfo)
 const hit=s=>resolver.resolve(from,s)
 assert.equal(hit('../src/present').status,'resolved')
 assert.equal(hit('../src/omitted.js').reasonCode,'snapshot-excluded')
 assert.equal(hit('../src/maybe').reasonCode,'not-inspected')
 assert.equal(hit('../tools/other.js').status,'excluded')
 assert.equal(hit('library').reasonCode,'external')
 assert.equal(hit('../.env').reasonCode,'filtered-path')
 const report=resolver.report()
 for(const kind of ['source','external','omitted','unexamined','outsideProduct','protected'])assert.equal(report.classification[kind],1,kind)
 assert.doesNotMatch(JSON.stringify(report),/omitted\.js|maybe|\.env/)
 assert.equal(createResolver(root,[from]).resolve(from,'../src/maybe').status,'missing')
})
test('scope manifests reject traversal, unsafe paths, repeated keys, duplicates and unknown versions',t=>{
 const {scope,file}=inputs(t)
 for(const paths of [['../outside.js'],['.env'],['/abs.js'],['src/x','src/x'],['dist/index.js'],['src/secret.txt']])
  assert.throws(()=>scope(paths),/scope manifest/)
 for(const data of ['{"version":1,"kind":"snapshot","excluded":[],"excluded":[]}','{"version":2,"kind":"snapshot","excluded":[]}']){
  writeFileSync(file,data)
  assert.throws(()=>readScopeManifest(file),/scope manifest/)
 }
})
test('a build only dependency has separate evidence and does not make static discovery partial',t=>{
 const {root}=inputs(t)
 writeFileSync(join(root,'tests/runtime.test.mjs'),"test('runs',async()=>{await import('../dist/server/runtime.js')})")
 const scan=scanProject(root)
 const model={schemaVersion:1,features:[{id:'F',docId:'D'}],screens:[{id:'S',featureIds:['F']}],content:{}}
 const checks=importChecks(model,{integrity:{state:'Healthy'},delta:{previous:'r'},revision:'r',docs:[{id:'D'}]})
 const gate=importGate(checks,[],scan)
 assert.equal(scan.discoveryScope.dependencies.build,1)
 assert.equal(scan.discoveryScope.artifacts.inspected,false)
 assert.equal(scan.discoveryScope.artifacts.status,'not verified')
 assert.equal(gate.levels.discovery.status,'scanned')
 assert.equal(gate.status,'accepted')
 assert.equal(gate.levels.execution.status,'not run')
 assert.equal(scan.testBudget.unresolvedImports,0)
})
test('runtime outputs, generated paths and ordinary missing imports cannot hide behind test build exemptions',t=>{
 const {root,scope}=inputs(t)
 const from='src/pages/entry.js',resolver=createResolver(root,[from])
 resolver.resolve(from,'../../build/client.js')
 resolver.resolve(from,'../../generated/queries.js')
 assert.equal(resolver.report().classification.runtimeBuild,1)
 assert.equal(resolver.report().classification.generated,1)
 assert.ok(resolver.report().limits.length)
 writeFileSync(join(root,'tests/api.test.js'),"import '../src/absent.js'; test('new',fn)")
 const a=scanProject(root),b=scanProject(root,scope(['src/absent.js']))
 assert.equal(a.discoveryScope.dependencies.missing,1)
 assert.equal(b.discoveryScope.dependencies.omitted,1)
 assert.equal(b.discoveryScope.mode,'snapshot')
 assert.equal(b.discoveryScope.manifest.declaredOmissions,1)
 assert.equal(b.testBudget.unresolvedImports,1)
 assert.doesNotMatch(JSON.stringify(b.discoveryScope),/absent/)
})

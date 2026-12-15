import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {scanScope} from './scan-scope.mjs'
import {createResolver} from './scan-dependencies.mjs'
import {architectureProfile} from './scan-architecture.mjs'

test('imports crossing a product boundary remain visible without expanding the selected inventory',()=>{
 const from='tests/unit/reader.test.ts',to='scripts/signature.mjs'
 const inventory=[from,to,'src/entry.ts','packages/shared/codec.ts']
 const selected=scanScope(inventory,{},['.'])
 const {resolve,report}=createResolver(null,inventory,selected)
 for(let i=0;i<2;i++){
  const dep=resolve(from,'../../scripts/signature.mjs')
  assert.equal(dep.status,'excluded')
  assert.equal(dep.path,to)
  assert.equal(dep.toProduct,'scripts')
 }
 assert.equal(selected.include(to),false)
 assert.equal(resolve(from,'../../packages/shared/codec.js').status,'resolved')
 assert.equal(report().crossProduct,2)
 assert.equal(report().diagnostics.length,2)
 assert.equal(report().diagnostics[0].from,from)
 assert.equal(resolve(to,'../src/entry').status,'unsupported')
 const all=createResolver(null,inventory,scanScope(inventory,{},['all']))
 assert.equal(all.resolve(from,'../../scripts/signature.mjs').status,'resolved')
 assert.equal(all.report().crossProduct,1)
})

test('local aliases are resolved conservatively using only bounded JSON path rules and inventoried files',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora aliases '))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const from='apps/site/src/index.ts',config='apps/site/tsconfig.json'
 const paths={'@data/*':['./domain/*'],'@shared':['../../../packages/shared/index'],'@multi/*':['a/*','b/*']}
 mkdirSync(dirname(join(root,config)),{recursive:true})
 writeFileSync(join(root,config),JSON.stringify({compilerOptions:{baseUrl:'./src',paths}}))
 const files=[from,config,'apps/site/src/domain/users/index.ts','apps/site/src/a/name.ts','apps/site/src/b/name.ts',
  'apps/site/src/client.ts','packages/shared/index.ts','apps/site/src/helpers.ts','apps/site/src/helpers.js']
 const {resolve,report}=createResolver(root,files,scanScope(files,{},['apps/site']))
 assert.equal(resolve(from,'@data/users').path,'apps/site/src/domain/users/index.ts')
 assert.equal(resolve(from,'@multi/name').status,'ambiguous')
 assert.equal(resolve(from,'@shared').path,'packages/shared/index.ts')
 assert.equal(resolve(from,'@/client').path,'apps/site/src/client.ts')
 assert.equal(resolve(from,'./helpers').status,'ambiguous')
 assert.equal(resolve(from,'./absent').status,'missing')
 assert.equal(resolve(from,'../../../../private/hidden').status,'unsupported')
 assert.equal(resolve(from,'https://example.invalid/token?secret=value').status,'unsupported')
 assert.doesNotMatch(JSON.stringify(report()),/hidden|secret|example.invalid/)
 assert.equal(report().crossProduct,1)
})

test('report size is bounded and origin diagnostics are deduplicated',()=>{
 const files=['src/index.js']
 const resolver=createResolver(null,files,scanScope(files,{}))
 for(let i=0;i<600;i++)resolver.resolve(files[0],'./missing'+i)
 const {counts,truncated,diagnostics}=resolver.report()
 assert.equal(counts.missing,600)
 assert.equal(truncated,true)
 assert.ok(diagnostics.length<600)
})

test('an allowed module named like a generated directory resolves without exposing that directory',()=>{
 const from='src/client.ts'
 const files=[from,'src/reports.ts','src/reports/index.ts','src/reports/output.ts',
  'src/build/index.js','src/private/sensitive.ts','src/secrets/backdoor.ts','src/dist.ts','src/dist.js']
 const {resolve,report}=createResolver(null,files,scanScope(files,{}))
 for(const name of ['./reports','@/reports','./reports.js']){
  assert.equal(resolve(from,name).path,'src/reports.ts')
 }
 assert.equal(resolve(from,'./dist').status,'ambiguous')
 for(const name of ['./reports/','./reports/output','@/reports/index','./build','@/private/sensitive','./secrets/backdoor']){
  const entry=resolve(from,name)
  assert.equal(entry.status,'unsupported')
  assert.equal(entry.path,undefined)
  assert.equal(entry.reasonCode,'filtered-path')
 }
 assert.doesNotMatch(JSON.stringify(report()),/sensitive|backdoor|reports\/output/)
})

test('each caller gets its own safe source location for missing, filtered and excluded dependencies',()=>{
 const files=['src/a.ts','src/b.ts','scripts/loader.ts']
 const {resolve,report}=createResolver(null,files,scanScope(files,{},['.']))
 for(const file of files.slice(0,2)){
  const gap=resolve(file,'@/unavailable',{line:11})
  assert.equal(gap.reasonCode,'not-in-inventory')
  assert.equal(gap.status,'missing')
  resolve(file,'@/unavailable',{line:8})
  resolve(file,'@/private/token',{line:5})
  resolve(file,'../scripts/loader',{line:3})
  resolve(file,'vitest')
 }
 const {diagnostics,counts}=report()
 assert.equal(counts.missing,2)
 assert.equal(diagnostics.length,6)
 const missing=diagnostics.filter(row=>row.status==='missing')
 assert.deepEqual(missing.map(d=>[d.from,d.line,d.kind]),[['src/a.ts',8,'alias'],['src/b.ts',8,'alias']])
 assert.equal(missing[0].importId,missing[1].importId)
 assert.ok(missing[0].importId)
 const excluded=diagnostics.filter(d=>d.reasonCode==='outside-products')
 assert.deepEqual(excluded.map(d=>d.from),files.slice(0,2))
 assert.ok(excluded.every(d=>d.path==='scripts/loader.ts'&&d.toProduct==='scripts'&&d.status==='excluded'))
 assert.doesNotMatch(JSON.stringify(diagnostics),/token|unavailable|vitest/)
})

test('architecture roles use existing capability names without inventing roots for fixture files or API types',()=>{
 const files=['src/app/api/cron/expire/route.ts','src/lib/api/http.ts','src/types/api/user.ts',
  'tests/fixtures/samples/index.html','tests/assets/frame.html','packages/shared/math.ts',
  'services/example-worker/job.ts','chrome-extension/popup.js','scripts/seed.ts']
 const a=architectureProfile(files,()=>'',new Set())
 assert.deepEqual(a.roles,['application','extension','scheduled job','shared library','tool','worker'])
 assert.deepEqual(a.roots.api,['src/app/api'])
 assert.deepEqual(a.roots.job,['services/example-worker','src/app/api/cron'])
 assert.equal(a.roots.static,undefined)
 assert.ok(a.capabilities.includes('library')&&a.capabilities.includes('cli')&&a.capabilities.includes('job'))
 assert.ok(!a.capabilities.includes('extension'))
 const manifest=architectureProfile(['addon/manifest.json'],()=>'{"manifest_version":3,"background":{"service_worker":"worker.js"}}',new Set())
 assert.deepEqual(manifest.roles,['extension','worker'])
})

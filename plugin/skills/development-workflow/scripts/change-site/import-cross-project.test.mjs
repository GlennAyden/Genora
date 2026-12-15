import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,readdirSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {fence,project} from './project.mjs'
import {inventory} from './inventory.mjs'
import {persist} from './content-index.mjs'

function setup(t){
 const temp=mkdtempSync(join(tmpdir(),'genora-portable-'))
 t.after(()=>rmSync(temp,{recursive:true,force:true}))
 const source=join(temp,'archive/.room'),target=join(temp,'candidate/.room'),code=join(temp,'code')
 for(const dir of [source,dirname(target),code])mkdirSync(dir,{recursive:true})
 const write=(path,body)=>{
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,body)
 }
 function call(status,mode,room,...args){
  const result=spawnSync(process.execPath,[join(import.meta.dirname,'content.mjs'),mode,room,...args],{encoding:'utf8',maxBuffer:4194304})
  assert.equal(result.status,status,result.stderr||result.stdout.slice(0,1200))
  return JSON.parse(result.stdout)
 }
 const bytes=()=>readdirSync(source,{recursive:true}).sort().map(file=>{
  const path=join(source,file)
  return [file,statSync(path).isDirectory()?null:readFileSync(path)]
 })
 return {temp,source,target,code,write,call,bytes}
}
const aspect=(report,key)=>report.assessment.aspects.find(a=>a.key===key)
test('legacy package, source snapshot and staged migration report independent findings and retain original IDs',t=>{
 const {temp,source,target,code,write,call,bytes}=setup(t)
 write(join(source,'INDEX.md'),'# Existing site\n')
 const names=['01-brief','02-research','03-scope','04-requirements','05-flows','06-ui','07-content','08-architecture','09-data','10-access','11-api','12-testing']
 for(const name of names)write(join(source,'system',name+'.md'),'# '+name+'\n')
 const page={id:'SCR-ARCHIVE',name:'Rooms',route:'/rooms',actions:[],views:[],source:'src/main.js',evidence:'observed route'}
 write(join(source,'experience.md'),fence('canvas',[page]).replaceAll('genora-','gramework-'))
 write(join(code,page.source),"import {show} from './optional.js'; show()")
 const manifest=join(temp,'scope.json')
 write(manifest,JSON.stringify({version:1,kind:'snapshot',excluded:['src/optional.js']}))
 const args=['--code',code,'--product','all','--scope-manifest',manifest]
 const before=bytes()
 const {importChecks,importPlan,revision}=call(0,'import',source,...args)
 assert.equal(importChecks.status,'blocked')
 assert.equal(aspect(importChecks,'screens').status,'complete')
 assert.equal(importPlan.migration.sourceRevision,revision)
 assert.ok(importPlan.migration.documents.some(r=>r.basis==='alias'))
 assert.equal(importPlan.scan.discoveryScope.dependencies.omitted,1)
 assert.equal(importPlan.scan.discoveryScope.dependencies.missing,0)
 assert.ok(importChecks.assessment.diagnostics.some(d=>d.code==='omitted-from-snapshot'))
 const acceptance=call(1,'accept',source,...args)
 assert.equal(acceptance.status,'blocked')
 assert.deepEqual(acceptance.assessment.aspects,importChecks.assessment.aspects)
 const converted=call(0,'import',source,...args,'--stage',target,'--confirm',importPlan.confirm)
 assert.equal(converted.staged.status,'staged')
 const staged=call(1,'accept',target,...args)
 assert.equal(aspect(staged,'screens').status,'complete')
 assert.match(aspect(staged,'screens').detail,/1 historical/)
 assert.equal(staged.coverage.screenEvidence.code,0)
 assert.equal(staged.coverage.screenEvidence.runtime,0)
 assert.deepEqual(staged.levels.discovery.scope.checkoutReferences,[page.id])
 const locationWarnings=r=>r.gaps.find(g=>g.label==='Source warnings')?.ids||[]
 assert.deepEqual(locationWarnings(staged),[])
 const local=call(1,'accept',target)
 assert.equal(staged.revision,local.revision)
 assert.ok(locationWarnings(local).some(w=>w.includes(page.source)))
 const withCode=call(0,'import',target,...args)
 assert.equal(withCode.warnings.some(w=>w.includes(page.source)),false)
 const different=join(temp,'different')
 write(join(different,'another/main.js'),'export const a=1')
 const mismatch=call(1,'accept',target,'--code',different)
 assert.ok(locationWarnings(mismatch).some(w=>w.includes(page.source)))
 assert.equal(mismatch.levels.discovery.scope.checkoutReferences,undefined)
 assert.equal(project(target).model.screens[0].id,page.id)
 assert.equal(project(target).model.schemaVersion,1)
 assert.equal(project(source).model.schemaVersion,undefined)
 assert.deepEqual(bytes(),before)
})
test('structured import respects selected products, isolates test builds and catches new missing source on recheck',t=>{
 const {source,target,code,write,call,bytes}=setup(t)
 write(join(source,'INDEX.md'),'# Sample\n'+fence('data',{id:'P',schemaVersion:1,capabilities:['web']}))
 write(join(source,'product.md'),'# Account\n'+fence('data',{features:[{id:'F',name:'Account'}]}))
 write(join(source,'experience.md'),fence('canvas',[{id:'A',name:'Account',featureIds:['F']}]))
 const before=bytes(),plan=call(0,'import',source).importPlan
 call(0,'import',source,'--stage',target,'--confirm',plan.confirm)
 const p=project(target)
 persist(target,inventory(p,p.render()),'P')
 write(join(code,'apps/site/tests/smoke.test.mjs'),"test('start',async()=>{await import('../dist/server/entry.js')})")
 write(join(code,'apps/site/index.js'),"import {a} from '../common/library.js'; import {b} from '../billing/library.js'; a(); b()")
 write(join(code,'apps/common/library.js'),"export function a(){}")
 write(join(code,'apps/billing/library.js'),"export function b(){}")
 const scoped=call(1,'accept',target,'--code',code,'--product','apps/site')
 assert.equal(scoped.status,'review')
 assert.equal(scoped.levels.discovery.scope.dependencies.outsideProduct,1)
 assert.equal(scoped.levels.discovery.scope.dependencies.source,1)
 assert.ok(scoped.levels.architecture.boundaries.includes('apps/common'))
 assert.ok(!scoped.levels.architecture.boundaries.includes('apps/billing'))
 const args=['--code',code,'--product','all']
 const full=call(0,'accept',target,...args)
 assert.equal(full.status,'accepted')
 assert.equal(aspect(full,'build').status,'not verified')
 assert.equal(aspect(full,'runtime').status,'not tested')
 assert.equal(full.levels.discovery.scope.dependencies.missing,0)
 assert.equal(full.revision,scoped.revision)
 write(join(code,'apps/site/index.js'),"import {a} from '../common/gone.js';a()")
 const changed=call(1,'accept',target,...args)
 assert.equal(changed.status,'review')
 assert.equal(changed.levels.discovery.scope.dependencies.missing,1)
 assert.equal(changed.levels.discovery.scope.dependencies.build,1)
 assert.deepEqual(bytes(),before)
})

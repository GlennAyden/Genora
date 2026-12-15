import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,readFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {discover} from './document-sources.mjs'
import {adaptiveDocuments} from './adaptive-documents.mjs'

function sample(t,files){
 const root=mkdtempSync(join(tmpdir(),'genora-docs-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,body] of Object.entries(files)){
  mkdirSync(dirname(join(root,path)),{recursive:true})
  writeFileSync(join(root,path),body)
 }
 const manifest=discover(root)
 const docs=manifest.rows.map(({path},i)=>({id:'DOC-'+i,path}))
 const report=adaptiveDocuments({manifest},{docs})
 for(const [path,body] of Object.entries(files))assert.equal(readFileSync(join(root,path),'utf8'),body)
 return {manifest,...report}
}
test('older foundation slots accept verified aliases, heading and content under their original paths',t=>{
 const files={}
 for(const slug of ['01-brief','02-research','03-scope','04-requirements','05-flows','06-ui','07-content','08-architecture','09-data'])
  files['system/'+slug+'.md']='# Original'
 const {documents,packages,manifest}=sample(t,{...files,
  'system/10-access.md':'# Hak akses dan keamanan',
  'system/connections.md':'# Kontrak API dan Integrasi',
  'system/results.md':'# QA\n## Kasus Uji\n## Hasil Pengujian\nsensitive text'
 })
 assert.equal(packages[0].format,'foundation-12')
 assert.deepEqual(manifest.warnings,[])
 const find=slot=>documents.find(d=>d.expected===slot+'.md')
 assert.equal(find('10-security').basis,'alias')
 assert.equal(find('11-api').basis,'heading')
 assert.equal(find('11-api').domain,'engineering')
 assert.equal(find('12-testing').basis,'content')
 assert.equal(find('12-testing').domain,'validation')
 assert.ok(!JSON.stringify(documents).includes('sensitive text'))
})
test('a duplicate alias requires review, while an exact match takes priority',t=>{
 const common={'foundation/05-flows.md':'# Flows','foundation/06-architecture.md':'# Architecture',
  'foundation/specification.md':'# API Contract','foundation/API.md':'# API'}
 const a=sample(t,common)
 assert.equal(a.packages[0].format,'foundation-14')
 assert.equal(a.packages[0].ambiguous[0].expected,'09-api.md')
 assert.equal(a.packages[0].ambiguous[0].paths.length,2)
 assert.ok(a.manifest.warnings.some(w=>w.includes('ambiguous')))
 const b=sample(t,{...common,'foundation/09-api.md':'# API'})
 assert.deepEqual(b.packages[0].ambiguous,[])
 assert.equal(b.documents.filter(d=>d.expected==='09-api.md').length,1)
 assert.equal(b.documents.find(d=>d.expected==='09-api.md').basis,'exact')
})
test('unknown numbered notes, fenced examples and comments do not fill missing slots',t=>{
 const {packages,manifest}=sample(t,{
  'changes/a/01-proposal.md':'# Feature',
  'changes/a/02-unrelated.md':'# Notes\n~~~md\n# Plan\n~~~\n<!--\n# Review\n-->',
  'changes/a/03-other.md':'# Draft\n## Implementation steps'
 })
 assert.deepEqual(packages[0].missing,['02-plan.md','03-review.md'])
 assert.equal(manifest.rows.find(r=>r.name==='02-unrelated.md').packageRole,'reference')
})
test('legacy change titles can resolve the three-document package without renaming',t=>{
 const a=sample(t,{
  'changes/update/intro.md':'# Usulan Perubahan','changes/update/build.md':'# Implementation plan',
  'changes/update/hasil.md':'# Tinjauan Perubahan'
 })
 assert.equal(a.packages[0].format,'change-3')
 assert.deepEqual(a.manifest.warnings,[])
 assert.ok(a.manifest.rows.every(r=>r.packageRole==='change'))
})
test('modern domain owners never double as legacy files or trigger legacy warnings',t=>{
 const {packages,manifest}=sample(t,{'INDEX.md':'# Project Brief','product.md':'# Scope',
  'engineering.md':'# Architecture','experience.md':'# Sitemap','validation.md':'# Test plan'})
 assert.deepEqual(packages,[])
 assert.deepEqual(manifest.warnings,[])
})

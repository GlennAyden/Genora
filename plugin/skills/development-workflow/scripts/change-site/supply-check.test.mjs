import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {supplyCheck} from './supply-check.mjs'

function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'studio-inventory-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 writeFileSync(join(dir,'package-lock.json'),JSON.stringify({packages:{
  '':{dependencies:{lib:'1.0.0'}},
  'node_modules/lib':{version:'1.0.0',resolved:'file:///PRIVATE_URL',integrity:'sha512-dGVzdA==',hasInstallScript:true},
  'node_modules/lib/node_modules/@other/core':{version:'2.0.0'}
 }}))
 return dir
}
test('runtime inventory stays scoped and distinguishes absent advisory data from a clean report',t=>{
 const summary=supplyCheck(fixture(t))
 assert.equal(summary.total,2)
 assert.equal(summary.direct,1)
 assert.equal(summary.integrity,1)
 assert.deepEqual(summary.scripts,['lib@1.0.0'])
 assert.equal(summary.advisory.status,'missing')
 assert.doesNotMatch(JSON.stringify(summary),/PRIVATE_URL/)
})
test('report requires the same revision, a recent valid timestamp and declared script identities',t=>{
 const dir=fixture(t),file=join(dir,'advisories.json')
 const valid={version:1,lockSha256:supplyCheck(dir).lockSha256,checkedAt:new Date().toISOString(),findings:{critical:0,high:0,moderate:1,low:0},reviewedScripts:['lib@1.0.0'],notes:'PRIVATE_URL'}
 function report(change){
  writeFileSync(file,JSON.stringify({...valid,...change}))
  return supplyCheck(dir,file).advisory
 }
 const result=report({})
 assert.equal(result.status,'reported')
 assert.deepEqual(result.reviewedScripts,valid.reviewedScripts)
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_URL/)
 for(const change of [{checkedAt:new Date(Date.now()+86400000).toISOString()},{reviewedScripts:['unknown']},{findings:{low:-1}}])assert.equal(report(change).status,'invalid')
 for(const change of [{lockSha256:'a'.repeat(64)},{checkedAt:'2020-01-01T00:00:00Z'}]){
  const stale=report(change)
  assert.equal(stale.status,'stale')
  assert.equal(stale.reviewedScripts,undefined)
 }
})

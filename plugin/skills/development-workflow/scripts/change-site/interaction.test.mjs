import test from 'node:test'
import assert from 'node:assert/strict'
import {countLabel} from './ui-status.mjs'
import {coverageHref} from './validation-model.mjs'
import {coverageGapURL} from './testing-view.mjs'
import {assetDefaults,assetReset} from './asset-model.mjs'

test('Review and checklist labels handle zero, singular and plural',()=>{
 assert.deepEqual([0,1,2].map(n=>countLabel(n,'check')),['0 checks','1 check','2 checks'])
 assert.equal(countLabel(1,'checklist item needs changes','checklist items need changes'),'1 checklist item needs changes')
 assert.equal(countLabel(2,'project entry','project entries'),'2 project entries')
})
test('Coverage links preserve IDs and kinds, legacy gaps have a general destination',()=>{
 assert.equal(coverageHref(null),'?view=Testing#coverage')
 const u=new URL(coverageHref({featureId:'id+A / 7',kind:'api',status:'Lulus'}),'https://studio.invalid')
 assert.equal(u.searchParams.get('tc_feature'),'id+A / 7')
 assert.equal(u.searchParams.get('tc_kind'),'api')
 assert.equal(u.hash,'#matrix')
 assert.doesNotMatch(coverageGapURL(u.search),/tc_kind|tc_feature/)
})
test('Asset usage and integrity can recover their own defaults without changing layout',()=>{
 for(const [point,status] of [['11','used'],['12','integrity'],['','']]){
  const reset=assetReset(assetDefaults(point))
  assert.equal(reset.status,status)
  assert.equal(reset.screen,'')
  assert.equal(Object.hasOwn(reset,'layout'),false)
 }
})

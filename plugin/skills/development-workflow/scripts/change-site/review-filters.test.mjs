import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reviewFilters,reviewLocation,groupsFor,matches,reviewCounts,changeNote} from './review-filters.mjs'
import {statuses,pendingReview,reviewState} from './review-state.mjs'

const sample={domains:['Engineering','Delivery'],standards:['Security & Privacy'],library:[{id:'07'}],items:[
 {id:'one',domain:'Engineering',group:'Frontend',text:'Example'},
 {id:'two',domain:'Engineering',group:'Security',text:'Other',standard:'Security & Privacy'},
 {id:'three',domain:'Delivery',group:'Planning',text:'Different'}
]}
test('Review legacy issue links restore the domain and status without losing the return path or fragment',()=>{
 const url=new URL('https://example.org/nested/studio.html?view=Review&domain=Engineering&issues=1&product_from=test#standar')
 const initial=reviewFilters(url.searchParams,sample)
 assert.equal(initial.domain,'Engineering')
 assert.equal(initial.state,statuses[3])
 for(const state of ['',...statuses,pendingReview]){
  const next={...initial,state,topic:'07',standard:'Security & Privacy',group:'Security',q:'x + y & z'}
  const target=reviewLocation(url,next)
  assert.deepEqual(reviewFilters(target.searchParams,sample),next)
  assert.equal(target.hash,'#standar')
  assert.equal(target.searchParams.get('product_from'),'test')
  assert.equal(target.searchParams.has('issues'),false)
  assert.equal(target.pathname,url.pathname)
 }
})
test('Review scopes groups to available rows and rejects obsolete combinations',()=>{
 const params=new URLSearchParams({domain:'Engineering',rv_group:'Planning',rv_topic:'unknown',rv_standard:'Security & Privacy'})
 const filters=reviewFilters(params,sample)
 assert.deepEqual(groupsFor(sample.items,filters),['Security'])
 assert.equal(filters.group,'')
 assert.equal(filters.topic,'')
 assert.deepEqual(sample.items.filter(i=>matches(i,{...filters,q:'TWO'},statuses[0],i.group)).map(i=>i.id),['two'])
 assert.equal(matches(sample.items[1],{...filters,state:statuses[2]},pendingReview,'Security'),false)
})
test('Review only counts approved checks with evidence from the current revision and excludes applicable exemptions',()=>{
 const checks={one:{note:'proof',revision:'x',state:statuses[2]},two:{note:'old',revision:'old',state:statuses[2]},three:{note:'unrelated',revision:'x',state:statuses[4]}}
 const updated=changeNote(checks.two,{note:'new note'},'x')
 assert.equal(reviewState(updated,'x'),pendingReview)
 assert.deepEqual(reviewCounts(sample.items,checks,'x'),{passed:1,total:2,stale:1})
 checks.two=changeNote(updated,{state:statuses[2]},'x')
 assert.deepEqual(reviewCounts(sample.items,checks,'x'),{passed:2,total:2,stale:0})
 assert.equal(changeNote(checks.one,{note:' '},'x').state,statuses[1])
 for(const state of statuses.slice(2))assert.equal(changeNote(undefined,{state},'x'),null)
})

import {readFileSync} from 'node:fs'
import {reviewLabels} from './review-labels.mjs'
test('Every built-in prompt has an English label and original wording remains searchable',()=>{
 const source=readFileSync(new URL('./catalog.json',import.meta.url),'utf8').replace(/^\uFEFF/,'')
 const {items}=JSON.parse(source)
 assert.deepEqual(Object.keys(reviewLabels).sort(),items.map(i=>i.id).sort())
 for(const item of items){
  const label=reviewLabels[item.id]
  assert.ok(label.trim().length>0)
  for(const q of [label,item.text])assert.ok(matches({...item,label},{q},'',item.group))
 }
})

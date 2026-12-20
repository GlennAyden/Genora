import test from 'node:test'
import assert from 'node:assert/strict'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {readReview} from './review.mjs'
import {reviewLabels} from './review-labels.mjs'
import {workspaceData} from './workspace-data.mjs'
import {workspaceReview} from './workspace-data-review.mjs'

test('Quality loads the same checks counted by Overview from the separate Studio catalog',()=>{
 const frontend=dirname(fileURLToPath(import.meta.url))
 const {model,catalog}=readReview({source:join(frontend,'demo'),frontend,documents:[],
  projectId:'QA',content:{revision:'snapshot'}})
 const before=structuredClone(model)
 const {overview,quality}=workspaceData({review:model})
 assert.equal(model.items,undefined)
 assert.equal(workspaceReview(model).state,'pending')
 const items=catalog.items.map(x=>({...x,label:reviewLabels[x.id]||x.text})).reverse()
 const joined=workspaceReview(model,{items})
 assert.equal(joined.state,'ready')
 assert.ok(joined.items.length>0)
 assert.equal(joined.items.length,overview.domains.reduce((n,d)=>n+d.total,0))
 assert.deepEqual(joined.items.map(c=>c.id),quality.review.groups.flatMap(g=>g.items.map(i=>i.id)))
 assert.deepEqual(joined.domains,model.domains)
 for(const check of joined.items){
  assert.ok(model.groups[model.domains.indexOf(check.domain)].includes(check.id))
  assert.ok(check.group&&check.label&&check.text)
 }
 assert.equal(joined.id,model.id)
 assert.equal(joined.revision,model.revision)
 assert.equal(joined.legacyId,model.legacyId)
 assert.deepEqual(model,before)
})

test('Review separates unavailable, pending and empty snapshots and supports inline checklists',()=>{
 const entry={id:'A',domain:'Product',group:'Scope',text:'Tentukan ruang lingkup',label:'Define scope',standard:'QA'}
 const review={domains:['Product'],groups:[['A']]}
 assert.equal(workspaceReview(review,null).state,'unavailable')
 assert.equal(workspaceReview(review,{items:{}}).state,'unavailable')
 assert.equal(workspaceReview({}, {items:[entry]}).state,'unavailable')
 assert.equal(workspaceReview({...review,groups:[[]]}, {items:[entry]}).state,'empty')
 assert.equal(workspaceReview(review).state,'pending')
 const loaded=workspaceReview(review,{items:[entry]})
 assert.deepEqual(loaded.items,[entry])
 assert.deepEqual(workspaceReview({items:[entry]}).items,loaded.items)
 assert.equal(workspaceReview({items:[entry]},null).state,'unavailable')
 assert.equal(workspaceReview(review,{items:[{...entry,label:null}]}).items[0].label,entry.text)
})

test('Review refuses ambiguous, missing and wrong-domain checks and cannot import foreign items',()=>{
 const review={domains:['Product','Engineering'],groups:[['A','B','C','D','E'],['E']]}
 const entry={id:'A',domain:'Product',text:'Scope'}
 const b={...entry,id:'B'}
 const catalog={items:[{...entry,note:'private'},b,b,{...entry,id:'D',domain:'Engineering'},
  {...entry,id:'E'},{...entry,id:'not-selected'}]}
 const joined=workspaceReview(review,catalog)
 assert.equal(joined.state,'partial')
 assert.deepEqual(joined.items.map(x=>x.id),['A'])
 assert.deepEqual(joined.missingIds.sort(),['B','C','D','E'])
 assert.ok(joined.warning)
 assert.doesNotMatch(JSON.stringify(joined),/private|not-selected/)
})

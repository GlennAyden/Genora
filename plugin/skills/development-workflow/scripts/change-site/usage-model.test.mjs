import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,measurement,readUsage,sourceIndex,sourcePage,usageURL,weeklyQuota} from './usage-model.mjs'
import {usageReturn} from './explore-model.mjs'
import {report} from './context-lib.mjs'

test('historical imports never pass as current context and cache counts once',()=>{
 const actual={input:1000,cached:300,output:100,contextId:'before'}
 const t={actual,total:440,selected:300,contextId:'before'}
 assert.deepEqual(measurement(t).numbers,{'New input':700,'Cached input':300,Output:100,Total:1100})
 assert.equal(measurement(t).status,'linked')
 assert.equal(measurement({...t,contextId:'after'}).status,'previous')
 assert.equal(measurement({...t,contextId:null}).status,'unlinked')
 assert.equal(measurement({actual}).status,'standalone')
 assert.equal(measurement({actual:{...actual,cached:1100}}).status,'invalid')
 assert.equal(measurement().status,'missing')
})
test('weekly comparisons need valid readings at both boundaries and a single period',()=>{
 const a={ordinal:2,reset:100,value:1},b={ordinal:9,reset:100,value:20}
 assert.deepEqual(weeklyQuota([a,b],2,9),{status:'comparable',start:1,end:20,reset:100})
 assert.equal(weeklyQuota([a,{...b,reset:200}],2,9).status,'reset')
 for(const records of [[a],[b],[a,{...b,ordinal:8}],[a,{...b,value:0}],[{...a,reset:null},{...b,reset:null}]])
  assert.equal(weeklyQuota(records,2,9).status,'incomplete')
 assert.equal(weeklyQuota([],2,9),undefined)
})
test('reused zero-token rows give no arbitrary recommendation, changed files come first',()=>{
 const files=[{name:'alpha',reused:true,selected:0},{name:'beta',used:false,selected:0}]
 assert.equal(measurement({files}).next,undefined)
 const other={name:'delta',used:true,selected:10}
 assert.equal(measurement({files:[...files,other]}).next,other)
 const newer={name:'gamma',stale:true,selected:0}
 const check=measurement({files:[...files,other,newer],total:0,selected:12})
 assert.equal(check.next,newer)
 assert.equal(check.fileTokens,10)
 assert.equal(check.reduction,null)
})
test('filter denominator includes every matching page, keeps zero and unknown distinct',()=>{
 const sources=Array.from({length:22},(_,i)=>({name:'doc-'+i,domain:i?'Lainnya':'Product',tokens:i}))
 const index=sourceIndex({usage:{sources},docs:[{id:'DOC-A',title:'Widget',path:'doc-6'}]})
 const view=patch=>sourcePage(index,{...defaults,...patch})
 assert.equal(view({filter:'Lainnya',page:3}).total,231)
 assert.equal(view({filter:'Lainnya',page:3}).rows.length,1)
 assert.equal(view({q:'widget'}).rows[0].doc.id,'DOC-A')
 assert.equal(view({q:'Other'}).count,21)
 assert.equal(view({sort:'smallest'}).rows[0].tokens,0)
 assert.equal(view({filter:'Product'}).total,0)
 assert.equal(view({filter:'removed'}).count,0)
 assert.equal(sourceIndex({usage:{sources:[{name:'x'}]}}).total,null)
 assert.equal(sourceIndex({}).total,null)
})
test('usage links relay Explore origin and opaque keys, including legacy state',()=>{
 const p=new URLSearchParams('view=Usage&explore_q=token&explore_group=recent&explore_from=usage')
 const task='abc123'.repeat(4)
 const state={...defaults,tab:'tasks',filter:'Product',q:'foo & bar',task,page:3}
 const params=new URLSearchParams(usageURL(p,state))
 assert.deepEqual(readUsage(params),state)
 assert.equal(usageReturn(params),'?view=Explore&explore_focus=usage&explore_q=token&explore_group=recent')
 assert.equal(readUsage(p,{name:'private label'},[{task:'private label',key:task}]).task,task)
 assert.ok(!usageURL(p,{...state,task:'private label'}).includes('private'))
})
test('static exports skip local history even if local folder cannot be addressed',()=>{
 const output=report('non-existent-project-root',[],null)
 assert.deepEqual(output.tasks,[])
 assert.equal(output.mode,'excluded')
})

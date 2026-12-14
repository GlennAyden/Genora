import test from 'node:test'
import assert from 'node:assert/strict'
import {definition,productAction,productAttention,reviewPrompt} from './product-model.mjs'
import {attention} from './overview-attention.mjs'
import {describeBlock} from './product-blocks.mjs'
import {outgoing,productReturn} from './product-return.mjs'

test('Product reuses Overview attention and does not infer manual failures from a decision conflict',()=>{
 const m={review:{domains:['Product'],docs:[{key:'product',url:'doc-1.html'}]},docs:[{id:'file',url:'doc-1.html'}],
  content:{health:{groups:[
   {name:'Documentation',items:[{id:'file',message:'No description',level:'review'}]},
   {name:'Decisions and operations',items:[{id:'second',message:'Storage',level:'review'}]}]},
   memory:{conflicts:[{from:'second',to:'first',reason:'Storage'}]}}}
 const checks={results:[{issues:[],checked:0,total:30,passed:0}]}
 const items=productAttention(m,checks)
 assert.deepEqual(items.map(x=>x.href),attention(m,checks).map(x=>x.href))
 assert.equal(items.length,2)
 assert.equal(productAction(items,{},false,checks.results[0]).href,'#pb-attention')
 assert.match(reviewPrompt(items[1],{},[]),/second and first/)
 assert.equal(checks.results[0].checked,0)
})
test('Product source counts whitelist known fields and render unique labels without hidden content',()=>{
 const x=describeBlock(JSON.stringify({features:[{name:'Private'}],internal:'Secret'}),1)
 assert.equal(x.label,'Studio data 1 · Features')
 assert.deepEqual(x.counts,[{key:'features',label:'Features',count:1}])
 assert.equal(describeBlock('not valid',2).label,'Studio data 2')
 assert.equal(describeBlock('{"roles":[]}',1).counts.length,0)
})
test('Product displays only recorded facts, preserving zero and distinguishing scope',()=>{
 const data=definition({scope:'Local',outOfScope:'Remote',roles:[{name:'User'}],screens:[{roles:['User']}],
  goals:[{name:'Goal',metric:'Count',target:4,current:0}],content:{features:[{outcome:'Receipt'}]}})
 assert.deepEqual(data.missing,['Problem'])
 assert.deepEqual(Object.fromEntries(data.fields),{'Problem':[],'In scope':['Local'],'Target users':['User'],'Expected outcomes':['Receipt'],'Out of scope':['Remote']})
 assert.equal(data.goals[0].current,0)
 assert.equal(productAction([],{total:1,withoutCriteria:1},false,{}).href,'?view=Requirements&rq_gap=missing')
 assert.equal(productAction([],{total:0},false,{}).href,'#pb-help')
 assert.equal(productAction([],{},true,{}).label,'Browse screens')
 assert.equal(productAction([],{},true,{}).href,'?view=ScreenMap')
})
test('Requirements returns to the right Product section through a Passport and rejects external destinations',()=>{
 const main=new URL('https://example.org/app/studio.html?view=Product&pb_section=topic&external=unknown')
 const first=outgoing('Product',main,'?view=Requirements',4,301)
 const list=new URL(first.destination)
 list.searchParams.set('rq_id','refund & return')
 const passport=new URL(outgoing('Requirements',list,'?view=FeaturePassport&feature=one',5,360).destination)
 const back=productReturn(passport.searchParams)
 const restored=new URL(back.href,main)
 assert.equal(restored.searchParams.get('rq_id'),'refund & return')
 assert.equal(restored.searchParams.get('product_y'),'360')
 assert.equal(productReturn(restored.searchParams).href,'studio.html?view=Product&pb_section=topic&product_focus=4&product_y=301')
 assert.equal(outgoing('Product',main,'https://other.example/app/doc-1.html',0,0),undefined)
 assert.equal(productReturn(new URLSearchParams({product_from:'view=//other.example'})),null)
})

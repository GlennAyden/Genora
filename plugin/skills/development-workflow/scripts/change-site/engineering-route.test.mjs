import test from 'node:test'
import assert from 'node:assert/strict'
import {engineeringTabs,initialTab,readEngineering,integrationLink,screenMapping} from './engineering-route.mjs'
test('Engineering keeps screen and legacy navigation, including escaped IDs',()=>{
 const state=readEngineering('?view=Integrasi&scope=screen&screen=a%2Bb&feature=other')
 const next=readEngineering(integrationLink(state,{tab:'handoff',q:'a & #',id:'x/y'}))
 assert.equal(next.screen,'a+b')
 assert.equal(next.feature,'')
 assert.equal(next.q,'a & #')
 assert.equal(next.id,'x/y')
 assert.equal(readEngineering('?screen=a').screen,'')
 const old={screens:[{}]}
 assert.equal(initialTab(old,{}),'handoff')
 assert.deepEqual(engineeringTabs(old).map(x=>x[0]),['architecture','handoff'])
 assert.equal(initialTab({screens:[],endpoints:[{}]},{}),'contracts')
})
test('implementation source cannot prove a bound action or direct screen source',()=>{
 const m=screenMapping({id:'scan'},[{screenId:'other',handler:'go'}],[{screenIds:['scan'],source:'Loans.kt'}])
 assert.deepEqual(m.sources,['Loans.kt'])
 assert.equal(m.source,'')
 assert.equal(m.handlers,0)
})

test('screen context follows Integration, clearing only the scope removes the variant',()=>{
 const current=readEngineering('?scope=screen&screen=check&device=Tablet&state=Empty&variant=light%2F2&xp_from=source&product_from=sub')
 const data=readEngineering(integrationLink(current,{tab:'data',id:'db'}))
 assert.equal(data.variant,'light/2')
 assert.equal(data.state,'Empty')
 assert.equal(data.device,'Tablet')
 const clear=readEngineering(integrationLink(data,{screen:'',id:''}))
 assert.equal(clear.tab,'data')
 assert.equal(clear.from,'source')
 assert.equal(clear.product,'sub')
 for(const field of ['device','state','variant'])assert.ok(!(field in clear))
})
test('deep links select the matching record type without prefix assumptions',()=>{
 const m={screens:[{id:'API-1'}],implementations:[{id:'impl'}],endpoints:[{id:'old'}],services:[{id:'svc'}],entities:[{id:'record'}]}
 for(const [id,expected] of Object.entries({'API-1':'handoff',impl:'implementations',old:'contracts',svc:'data',record:'data'})){
  assert.equal(initialTab(m,{id}),expected)
  assert.equal(initialTab(m,{id,tab:'architecture'}),'architecture')
 }
 assert.equal(initialTab({...m,services:[{id:'old'}]},{id:'old'}),'architecture')
})

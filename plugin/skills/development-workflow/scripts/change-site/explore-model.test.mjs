import test from 'node:test'
import assert from 'node:assert/strict'
import {preferences,remember,storageKey,readExplore,exploreURL,toolURL,signals,summaries,exploreResults,tools} from './explore-model.mjs'
import {searchIndex} from './navigation.mjs'
import {registryURL} from './registry-tools.mjs'
import {featureURL,readFilters} from './feature-model.mjs'

const m={review:{domains:['Product','Experience','Engineering','Delivery','Validation','Operations']},screens:[{name:'Login',id:'SCR-1'}],content:{registry:{entries:[{id:'API-001',type:'endpoints',name:'Loans'}]}}}
const index=searchIndex(m)
const run=(query,group='',p=preferences())=>exploreResults(m,index,{query,group},p)
test('Explore supports all topic IDs, previous labels and shortcuts without duplicate destinations',()=>{
 assert.equal(run('').list.length,37)
 for(const t of tools){
  if(t.point!=='usage')assert.deepEqual(run(t.point).list,[t])
  assert.ok(run(t.name).list.includes(t))
 }
 for(const q of ['data and traceability','memory and decisions','technical checks'])assert.ok(run(q).list.length)
 for(const [q,key] of [['api','02'],['bug','13'],['database','25'],['deploy','34'],['dependency','08'],['security','36']])assert.ok(run(q).list.some(t=>t.point===key))
 assert.ok(run('api').links.some(t=>t.href==='?view=Integration'))
 assert.equal(run('API-001').links[0].href,'?view=Integration&eng_tab=contracts&eng_id=API-001')
 assert.ok(run('login').links.some(x=>x.href==='?view=Design&screen=SCR-1'))
 assert.equal(run('release','5').list[0].point,'30')
 assert.equal(run('release','6').list[0].point,'33')
 assert.equal(run('release','1').list.length,0)
 assert.equal(run('release','1').links.length,0)
})
test('Explore URLs preserve encoded search and filter through catalog, utility and drill-down destinations',()=>{
 const s={query:'a# & +=?',group:'favorites'}
 for(const t of tools){
  const p=new URLSearchParams(toolURL(t,s))
  const {group,query}=readExplore(p)
  assert.deepEqual({group,query},s)
  assert.deepEqual(readExplore(new URLSearchParams(exploreURL(s,t.point))),{...s,focus:t.point})
 }
 const p=new URLSearchParams(toolURL(tools[2],s))
 const rg=new URLSearchParams(registryURL(p,'X'))
 assert.equal(readExplore(rg).group,s.group)
 const ft=new URLSearchParams(featureURL(readFilters(p),'X','09'))
 assert.equal(readExplore(ft).query,s.query)
 assert.ok(ft.has('ft_group'))
 assert.equal(readExplore(new URLSearchParams('explore_group=invalid')).group,'')
})
test('Explore preferences filter untrusted IDs and keep at most eight distinct recent tools per project',()=>{
 assert.deepEqual(preferences('{'),{favorites:[],recent:[]})
 let p=preferences('{"favorites":["01","invalid","01"],"recent":123}')
 assert.deepEqual(p.favorites,['01'])
 for(const t of tools)p=remember(p,'recent',t.point)
 p=remember(p,'recent','35')
 assert.deepEqual(run('','recent',p).list.map(t=>t.point),['35','usage','36','34','33','32','31','30'])
 assert.deepEqual(remember(p,'favorites','01').favorites,[])
 assert.notEqual(storageKey({review:{id:'one'}}),storageKey({review:{id:'two'}}))
})
test('Explore uses coverage policy and actual findings, preserving unavailable legacy data',()=>{
 assert.ok(summaries({})[0].includes('unavailable'))
 assert.deepEqual(signals({}),{})
 assert.deepEqual(signals({content:{testing:{matrix:[{required:true,status:'Belum dibuat'},{required:false,status:'Belum dibuat'}]},findings:[{state:'Open'},{state:'Closed'}],memory:{conflicts:[{}]},technical:[{point:31,items:[{level:'review'},{level:'issue'}]}]}}),{'13':'1 coverage gap','14':'1 open finding','24':'1 potential conflict','31':'1 issue'})
})

import {projectMatchURL} from './explore-model.mjs'
import {experienceOrigin} from './experience-route.mjs'
import {assetURL} from './record-links.mjs'
test('Features & Assets resolves typed record IDs and keeps unrelated records out of category 2',()=>{
 const entries=[{type:'features',id:'A&B'},{type:'assets',id:'old:file'},{type:'tasks',id:'task'}]
 const find=(query,group='2',data={content:{registry:{entries}}})=>exploreResults(data,[],{query,group},preferences()).links
 for(const [id,key,point] of [['A&B','feature','07'],['old:file','as_id','10']]){
  const [hit]=find(id.toLowerCase())
  assert.deepEqual(find(id,''),[hit])
  const url=new URLSearchParams(projectMatchURL(hit.href,{group:'2',query:id}))
  assert.equal(url.get(key),id)
  assert.equal(url.get('point'),point)
  assert.deepEqual(readExplore(url),{query:id,group:'2',focus:''})
 }
 assert.equal(find('task').length,0)
 assert.equal(find('old:file','favorites').length,0)
 assert.equal(find('legacy','2',{content:{assets:[{id:'legacy'}]}})[0].href,assetURL('legacy'))
})
test('Assets and Passport return routes retain only view state and never recursively embed previous pages',()=>{
 for(const query of ['view=Assets&as_id=a&as_feature=X&as_status=&as_group=review&point=12','view=FeaturePassport&feature=F&ft_group=&ft_y=30&point=09']){
  const src=new URLSearchParams(query+'&explore_group=2&explore_q=a%2Bb&xp_focus=12&xp_y=310')
  const actual=experienceOrigin(new URLSearchParams(src+'&xp_from=ignored&private=ignored'))
  assert.equal(actual.toString(),src.toString())
 }
 const scoped=new URLSearchParams(assetURL('file & #','F=1'))
 assert.equal(scoped.get('as_id'),'file & #')
 assert.equal(scoped.get('as_feature'),'F=1')
 assert.equal(assetURL(),'?view=Assets')
})

import {coverageGapURL} from './testing-view.mjs'
import {sectionFor} from './record-links.mjs'
test('Quality search routes by collection, preserves encoded record IDs and supports legacy models',()=>{
 const m={cases:[{id:'old +/#'}],runs:[{id:'R'}],evidence:[{id:'proof'}],content:{findings:[{id:'BUG'}]}}
 for(const [query,anchor] of [['OLD +/#','case-old%20%2B%2F%23'],['R','run-R'],['BUG','finding-BUG'],['proof','proof-proof']]){
  const state={group:'3',query}
  const [hit]=exploreResults(m,[],state,{}).links
  const url=new URL(projectMatchURL(hit.href,state),'https://local.test')
  assert.equal(url.hash,'#'+anchor)
  assert.equal(sectionFor(url.hash),query==='BUG'?'regression':'evidence')
  assert.equal(url.searchParams.get('point'),'13')
  assert.equal(readExplore(url.searchParams).query,query)
 }
 assert.equal(exploreResults({},[],{group:'3',query:'TC-001'},{}).links.length,0)
 assert.equal(coverageGapURL('?view=Testing&point=13&tc_feature=X&explore_group=3&tc_page=2'),'?view=Testing&point=13&explore_group=3&tc_status=gaps#matrix')
})

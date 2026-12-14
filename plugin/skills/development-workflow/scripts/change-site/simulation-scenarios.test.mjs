import test from 'node:test'
import assert from 'node:assert/strict'
import {simulate,traceImpact,pathTo} from './simulation.mjs'
import {declaration,comparison} from './simulation-contract.mjs'
import {blankScenario,scenarioURL,simFocus,readScenario,sensitiveText,findTargets} from './simulation-route.mjs'
import {exploreResults,projectMatchURL,preferences,preferredTopic} from './explore-model.mjs'

const api={id:'API #1',path:'/loans',method:'GET',authentication:'session',serviceId:'svc',entityIds:['E'],secret:'do not offer'}
const entries=[[api.id,'endpoints'],['Web','implementations'],['Test','cases'],['Bug','findings'],['F','features'],['svc','services'],['D','decisions'],['E','entities'],['T','targets']].map(([id,type])=>({id,type,name:id===api.id?'Borrow books':id}))
const m={endpoints:[api],decisions:[{id:'D',value:false}],cases:[{id:'Test',name:'One loan'}],runs:[{id:'R',evidenceIds:['p']}],
 content:{registry:{entries,links:[['Web',api.id,'endpointIds'],['Test',api.id,'targetId'],['Bug',api.id,'targetId'],['Web','T','platformId']].map(([from,to,field])=>({from,to,field}))},
 features:[{id:'F',endpointIds:[api.id],readiness:{done:false,before:[],after:['Pengujian wajib unit · Gagal']}}],
 findings:[{id:'Bug',targetId:api.id,regressionCaseId:'Test'}],
 environmentResults:[{caseId:'Test',platformId:'Web',runId:'R',result:'passed',required:true},{caseId:'Test',platformId:'Android',result:'failed',required:true}],
 evidenceState:{p:'Expired'},testing:{caseInfo:{Test:{featureIds:['F'],regression:true,status:'Gagal'}},matrix:[{featureId:'F',kind:'unit',status:'Gagal',required:true}]}}}
const run=(action='baseline',field='',value='')=>simulate(m,{id:api.id,action,field,value})
test('category and selector find typed IDs, words and platforms without changing target order',()=>{
 const state={query:'api #1',group:'5'}
 const hit=exploreResults(m,[],state,preferences()).links[0]
 const p=new URLSearchParams(projectMatchURL(hit.href,state))
 assert.equal(p.get('point'),'25')
 assert.equal(p.get('id'),api.id)
 assert.equal(p.get('explore_q'),state.query)
 assert.equal(findTargets(entries,'books borrow')[0].id,api.id)
 assert.equal(findTargets(entries,'operations')[0].id,api.id)
 assert.equal(findTargets(entries,'','cases','Web',new Map([['Test',new Set(['Web'])]]))[0].id,'Test')
})
test('safe links retain scenario and origin but never assume removal when private text is absent',()=>{
 const state={action:'change',field:'path',value:'/new?q=1 & #2',omitted:false}
 const p=new URLSearchParams('point=27&explore_group=5&explore_q=breaking')
 const q=new URLSearchParams(scenarioURL('30',api.id,state,p))
 assert.equal(simFocus(q),'27')
 assert.equal(q.get('explore_group'),'5')
 assert.ok(!q.toString().includes('new'))
 assert.equal(readScenario(q).omitted,true)
 assert.deepEqual(readScenario(q,'',{...state,id:api.id}),state)
 assert.equal(readScenario(q,'',{...state,id:'other'}).value,'')
 const shared=new URL(scenarioURL('26',api.id,state,null,true),'http://localhost/')
 assert.deepEqual(readScenario(shared.searchParams,shared.hash),state)
 assert.deepEqual(readScenario(new URLSearchParams('sim_action=oops')),blankScenario)
 assert.equal(readScenario(new URLSearchParams(),'',{action:'add',field:'',value:'legacy'}).value,'legacy')
 assert.equal(sensitiveText('Authorization: Bearer example'),true)
})
test('declared fields and typed changes reject incompatible values and unregistered properties',()=>{
 const {keys}=declaration(m,entries[0])
 assert.ok(keys.includes('authentication'))
 assert.ok(!keys.includes('columns')&&!keys.includes('secret'))
 assert.equal(run('change','columns','X').change.mode,'unknown')
 assert.equal(run('change','serviceId','F').assessment,'Declared type mismatch')
 assert.equal(run('change','serviceId','missing').assessment,'Insufficient mapping')
 assert.equal(run('change','entityIds','oops').change.mode,'invalid')
 assert.equal(run('change','entityIds','[ "E" ]').change.mode,'same')
 assert.equal(comparison(m,{id:'D',action:'change',field:'value',value:'false'},entries[6]).mode,'same')
 assert.equal(run('change','path','').proposed,false)
 assert.equal(run('change','path','loans').change.mode,'invalid')
})
test('baseline and equal inputs cannot create proposed blockers, while real changes retain current gaps',()=>{
 const original=JSON.stringify(m)
 for(const r of [run(),run('change','path','/loans')]){
  assert.equal(r.proposed,false)
  assert.equal(r.breaking.length,0)
  assert.deepEqual(r.gates[0].additional,[])
  assert.equal(r.gates[0].blockers.length,1)
  assert.equal(r.gates[0].targetIssues.length,2)
 }
 assert.equal(run('add','','Client').change.mode,'add')
 assert.equal(run('change','path','/v2').assessment,'Potential incompatibility')
 assert.equal(run('change','serviceId','F').gates[0].additional.length,1)
 assert.equal(JSON.stringify(m),original)
})
test('dependency paths separate product references, regressions and evidence, with per-target results',()=>{
 const r=run('remove')
 assert.deepEqual(r.consumers.map(x=>x.id),['Web'])
 assert.equal(r.chain.length,4)
 assert.deepEqual(pathTo(r.byId.get('T'),r.byId).map(x=>x.id),['Web','T'])
 assert.equal(r.tests.length,1)
 assert.equal(r.tests[0].priority,0)
 assert.deepEqual(r.tests[0].targets.map(t=>t.result),['passed','failed'])
 assert.equal(r.tests[0].targets[0].outdated,true)
 assert.equal(r.tests[0].targets[1].run,undefined)
 assert.deepEqual(r.tests[0].bugIds,['Bug'])
})
test('legacy registry alone supports limited analysis and never infers readiness',()=>{
 const old={content:{registry:{entries}}}
 assert.deepEqual(traceImpact(old,'F').chain,[])
 assert.equal(simulate(old,{id:'F',action:'remove'}).assessment,'Insufficient mapping')
 assert.equal(simulate(old,{id:'F',action:'change',field:'',value:''}).gates.length,0)
})

test('release keyword keeps focus on topic 30 while exact simulation IDs remain reachable',()=>{
 const catalog={content:{registry:{entries:[{type:'releases',id:'REL-1',name:'Release candidate'}]}}}
 const state={group:'5',query:'release'}
 const {list,links}=exploreResults(catalog,[],state,preferences())
 assert.equal(links.length,1)
 assert.equal(preferredTopic('5','release',list,links),'30')
 assert.equal(preferredTopic('5','rel-1',list,links),'')
 assert.equal(preferredTopic('3','release',list,links),'')
})

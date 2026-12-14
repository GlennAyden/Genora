import test from 'node:test'
import assert from 'node:assert/strict'
import {matchReason} from './feature-index.mjs'
import {featureAnchor,featureDefaults,hasFeatureFilters,featureRows,readFilters,featureURL,selectFeatures} from './feature-model.mjs'
const feature=(id,extra={})=>({id,name:'Feature '+id,criteria:[],taskIds:[],screens:[],endpointIds:[],...extra})
function model(){
 return {targets:[{id:'W',name:'Web'},{id:'A',name:'Android'}],roles:[{id:'M',name:'Member'}],
 criteria:[{id:'AC',text:'Issue a loan'}],tasks:[{id:'T',status:'Blocked'}],
 content:{features:[feature('2',{criteria:['AC'],lifecycle:'In Progress',roleIds:['M']}),feature('1',{criteria:['C'],verified:1}),feature('3',{taskIds:['T']})],
 passports:{2:{scope:{targets:['W','A'],findings:['F']},dependsOn:['1']},1:{scope:{},consumers:['2']}},
 testing:{matrix:[{featureId:'2',caseIds:['C2']}]},
 findings:[{id:'F',regressionCaseId:'C2',state:'Open'},{id:'N',state:'Open'}],
 environmentResults:[{caseId:'C2',platformId:'W',result:'passed'},{caseId:'C2',platformId:'A',result:'failed'},{caseId:'other',platformId:'A',result:'failed'}]}}
}
const ids=(rows,s)=>[...selectFeatures(rows,s).values()].flat().map(f=>f.id)
test('feature status uses current per-target results and only mapped findings',()=>{
 const m=model(),rows=featureRows(m)
 assert.deepEqual(rows[0].runs.map(x=>x.result),['passed','failed'])
 assert.deepEqual(rows[0].open.map(x=>x.id),['F'])
 assert.deepEqual(ids(rows,{metric:'attention'}),['2','3'])
 assert.deepEqual(ids(rows,{metric:'verified'}),['1'])
 assert.deepEqual(ids(rows,{metric:'progress'}),['2'])
 assert.deepEqual(ids(rows,{issues:'Failed tests'}),['2'])
 m.content.environmentResults[1].result='unverified'
 m.content.findings[0].state='Resolved'
 assert.equal(featureRows(m,'2')[0].flags.attention,false)
})
test('all filters intersect without assigning missing stages or changing project order',()=>{
 const rows=featureRows(model())
 assert.deepEqual(ids(rows,{platform:'W',role:'Member',stage:'In Progress',verification:'Unverified',issues:'Open findings',dependency:'Depends on',q:'issue a loan'}),['2'])
 assert.deepEqual(ids(rows,{dependency:'Used by'}),['1'])
 assert.deepEqual(ids(rows,{stage:'Not recorded',sort:'id'}),['1','3'])
 assert.deepEqual(ids(rows,{q:'unrelated'}),[])
 assert.equal(selectFeatures(rows,{group:'verification'}).size,3)
 assert.deepEqual(ids(rows,{sort:'attention'}),['2','3','1'])
 assert.deepEqual(ids(rows,{}),['2','1','3'])
 assert.deepEqual(featureRows({screens:[{id:'old'}]}),[])
})
test('list state round trips through a passport without accepting an external return URL',()=>{
 const s={q:'A & 文',role:'Member',preview:'2',group:'stage',sort:'id',platform:'W',metric:'attention'}
 const url=new URL(featureURL(s,'2','09','2',375),'https://example.org')
 url.searchParams.set('return','//invalid.test')
 const back=featureURL(readFilters(url.searchParams),null,'09','2',url.searchParams.get('ft_y'))
 assert.equal(back,featureURL(s,null,'09','2',375))
 assert.match(back,/^\?view=Features&/)
})

test('topic filters reset without treating Explore, preview or inspector origins as filters',()=>{
 const params=new URLSearchParams('point=09&explore_q=loan&explore_group=2&ft_preview=2&xp_from=view%3DAssets%26as_id%3Da')
 const state=readFilters(params)
 assert.equal(state.group,'stage')
 assert.equal(hasFeatureFilters(state,'09'),false)
 assert.equal(hasFeatureFilters({...state,group:''},'09'),true)
 assert.equal(hasFeatureFilters({...state,platform:'W'},'09'),true)
 const reset={...state,...featureDefaults('09')}
 assert.equal(reset.group,'stage')
 assert.equal(reset.preview,'')
 assert.equal(hasFeatureFilters(reset,'09'),false)
 const restored=readFilters(new URLSearchParams(featureURL(reset,'2','09')))
 assert.equal(restored.xp_from,'view=Assets&as_id=a')
 assert.equal(restored.explore_group,'2')
 assert.equal(restored.explore_q,'loan')
 assert.equal(restored.group,'stage')
 assert.equal(readFilters(new URLSearchParams(featureURL({...state,group:''},'2','09'))).group,'')
 assert.equal(featureAnchor('07'),'')
 assert.equal(featureAnchor('08'),'#dependencies')
 assert.equal(featureAnchor('09'),'#lifecycle')
})
test('feature ID beats related matches and dependencies retain direction and unknowns',()=>{
 const m=model(),rows=featureRows(m)
 assert.deepEqual(ids(rows,{q:'1'}),['1','2'])
 assert.equal(matchReason(rows[1],'1'),'Exact ID')
 assert.equal(matchReason(rows[0],'1'),'Depends on · 1 · Feature 1')
 assert.equal(matchReason(rows[1],'2'),'Used by · 2 · Feature 2')
 assert.equal(rows[1].consumers[0].available,true)
 assert.equal(rows[2].needs,null)
 m.content.passports[1].dependsOn=[]
 m.content.passports[1].consumers.push('missing')
 const feature=featureRows(m,'1')[0]
 assert.deepEqual(feature.needs,[])
 assert.equal(feature.consumers[1].available,false)
})
test('lifecycle uses only dated or recorded stage transitions associated with the feature',()=>{
 const m=model()
 m.events=[
  {id:'old',affectedIds:['2'],at:'2026-11-01',fromStage:'Proposed',toStage:'Defined'},
  {id:'new',affectedIds:['2'],at:'2026-11-03',fromStage:'Defined',toStage:'In Progress'},
  {id:'other',affectedIds:['1'],at:'2026-11-05',toStage:'Done'},
  {id:'release',affectedIds:['2'],at:'2026-11-08'}
 ]
 m.content.passports[2].events=['old','other','release','new','unknown']
 const rows=featureRows(m)
 assert.deepEqual(rows[0].stageHistory.map(e=>e.id),['new','old'])
 assert.deepEqual(rows[2].stageHistory,[])
 assert.equal(rows[2].stage,'Not recorded')
 assert.equal(rows[0].stage,'In Progress')
})

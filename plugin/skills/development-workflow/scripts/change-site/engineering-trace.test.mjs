import {test} from 'node:test'
import assert from 'node:assert/strict'
import {engineeringTrace} from './engineering-trace.mjs'
import {healthIndex,readHealth,selectHealth} from './health-model.mjs'

function project(){
 return {
  targets:[{id:'W',name:'Web'},{id:'N',name:'Android'}],
  implementations:[{id:'I',platformId:'N',endpointIds:['op']}],
  cases:[{id:'retry',targetId:'op'},{id:'other',targetId:'elsewhere'}],
  runs:[{id:'n1',revision:'v1',caseId:'retry',platformId:'N',result:'passed',evidenceIds:['expired']},
   {id:'w2',revision:'v2',caseId:'retry',platformId:'W',result:'passed',evidenceIds:['web']}],
  content:{
   registry:{entries:[{id:'op',type:'endpoints'},{id:'op&foo=1',type:'endpoints'}]},
   features:[{id:'f',name:'Book'}],passports:{f:{scope:{endpoints:['op']}}},
   changePages:{items:[{id:'chg',scope:{endpoints:['op']}},{id:'other',scope:{code:['op']}}]},
   findings:[{id:'bug',targetId:'op',state:'Open',platformId:'N',regressionCaseId:'retry'}],
   health:{groups:[{name:'Testing',items:[{id:'bug',level:'issue'}]}]},
   testing:{caseInfo:{retry:{relatedIds:['op','service']}}},
   evidenceState:{expired:'Outdated',web:'Valid'},
   environmentResults:[
    {caseId:'retry',platformId:'N',runId:'n1',result:'unverified',device:'Mobile',environment:'stage'},
    {caseId:'retry',platformId:'W',runId:'w2',result:'passed'}
   ]
  }
 }
}
test('engineering links resolve exact passport, change, finding and health check without duplicates',()=>{
 const m=project(),before=JSON.stringify(m)
 const {links,cases}=engineeringTrace(m,['op','op'])
 const urls=links.map(l=>l.href)
 assert.equal(urls.length,new Set(urls).size)
 for(const url of ['?view=FeaturePassport&feature=f','?view=Changes&change=chg','?view=Testing#finding-bug','?view=Simulation&id=op'])
  assert.ok(urls.includes(url),url)
 const health=urls.find(url=>url.startsWith('?view=Health&'))
 assert.equal(selectHealth(healthIndex(m),readHealth(new URLSearchParams(health))).expanded.id,'bug')
 assert.equal(urls.some(u=>u.includes('other')),false)
 assert.deepEqual(cases.map(t=>t.id),['retry'])
 assert.equal(cases[0].results.length,2)
 assert.equal(JSON.stringify(m),before)
})
test('shared implementation test never borrows another platform’s result or upgrades outdated evidence',()=>{
 const m=project()
 const {cases}=engineeringTrace(m,['I'])
 assert.equal(cases[0].linked,false)
 assert.deepEqual(cases[0].results,[{scope:'Android · Mobile · stage',revision:'v1',result:'unverified',
  proof:['expired · Outdated'],href:'?view=Testing#run-n1'}])
 assert.equal(engineeringTrace(m,['bug']).cases[0].results.length,1)
 const web=engineeringTrace(m,['op'],'W')
 assert.equal(web.links.some(x=>x.href.includes('bug')),false)
 assert.equal(web.cases[0].results[0].result,'passed')
 assert.equal(engineeringTrace(m,['service'],'other').cases[0].results.length,0)
})
test('missing legacy index never simulates another target and control characters stay encoded in IDs',()=>{
 assert.deepEqual(engineeringTrace({},['unknown']).links,[])
 const {links}=engineeringTrace(project(),['op&foo=1'])
 assert.equal(links.length,2)
 for(const {href} of links){
  const params=new URLSearchParams(href)
  assert.equal(params.get('id'),'op&foo=1')
  assert.equal(params.has('foo'),false)
 }
})

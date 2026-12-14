import test from 'node:test'
import assert from 'node:assert/strict'
import {featureRows,selectFeatures,featureURL,readFilters} from './feature-model.mjs'
import {changeActivity,matchReason} from './feature-index.mjs'
import {nextAction,purpose,checklist} from './feature-action.mjs'

function sample(){
 return {content:{features:[{id:'borrow',name:'Borrow',criteria:['ok'],taskIds:['work'],screens:['loan'],verified:1},
   {id:'other',name:'Different'}],
  passports:{borrow:{scope:{cases:['check'],targets:['web','app'],evidence:['proof']},events:['event']}},
  registry:{links:[{from:'asset',to:'borrow'},{from:'borrow',to:'service'},{from:'service',to:'foreign'}]},
  changePages:{items:[{id:'rev',events:['event'],status:'In Progress'}]},
  environmentResults:[{caseId:'check',platformId:'app',result:'failed',runId:'current'},
   {caseId:'check',platformId:'web',result:'passed',runId:'pass'}],
  findings:[{id:'risk',name:'Double loan',platformId:'app',regressionCaseId:'check',state:'Open',severity:'High',blocking:true}]},
  requirements:[{id:'goal',featureId:'borrow',text:'Borrow once'}],tasks:[{id:'work',status:'In Progress'}],
  runs:[{id:'earlier',caseId:'check'},{id:'outside',caseId:'unrelated'}]}
}
test('search includes historical runs, findings, linked events and both registry directions within scope',()=>{
 const rows=featureRows(sample())
 for(const q of ['risk','double loan','current','earlier','asset','proof','service','event','rev']){
  assert.deepEqual(selectFeatures(rows,{q}).get('').map(x=>x.id),['borrow'])
  assert.ok(matchReason(rows[0],q).toLowerCase().includes(q))
 }
 for(const q of ['outside','foreign'])assert.equal(selectFeatures(rows,{q}).get('').length,0)
 assert.equal(rows[0].flags.progress,false)
 assert.equal(rows[0].work[0].status,'In Progress')
})
test('platform action respects blocking, priority, severity, result, work and design',()=>{
 const m=sample(),screens=new Map([['loan',{id:'loan',designPhase:'Awaiting Selection',platformId:'app'}]])
 const action=p=>nextAction(featureRows(m)[0],screens,p,'passport')
 m.content.findings.push({...m.content.findings[0],id:'urgent',severity:'Critical'})
 assert.equal(action().href,'?view=Testing#finding-urgent')
 assert.equal(action('web').href,'passport')
 m.content.findings[0].priority='P0'
 assert.equal(action('app').href,'?view=Testing#finding-risk')
 m.content.findings.forEach(x=>x.state='Resolved')
 m.tasks[0].status='Blocked'
 assert.equal(action().href,'?view=Testing#run-current')
 m.content.environmentResults[0].result='passed'
 assert.equal(action().href,'?view=Tasks&task=work')
 m.tasks[0].status='Done'
 assert.equal(action().href,'?view=Design&screen=loan')
 screens.clear()
 assert.equal(action().href,'passport')
 m.content.features[0].verified=0
 assert.equal(action().href,'?view=Testing&feature=borrow')
 m.content.features[0].readiness={ready:false,before:['Masalah'],after:[]}
 assert.equal(action().panel,'readiness')
})
test('sparse features and missing results never imply completion or invented purpose',()=>{
 const f=featureRows(sample())[1]
 assert.equal(nextAction(f,new Map()).panel,'requirements')
 assert.equal(purpose(f,[]),'Outcome not recorded')
 assert.equal(purpose(f,['Receive proof. Print it.']),'Receive proof.')
 const m=sample()
 m.content.environmentResults=[]
 m.content.findings=[]
 assert.equal(nextAction(featureRows(m)[0],new Map()).label,'Review validation')
})
test('readiness routes actual gaps and preserves unknown diagnostics',()=>{
 const f=featureRows(sample())[0]
 f.readiness={before:['Masalah'],after:['Temuan risk','Pengujian target Mobile · app','Custom check','Temuan risk']}
 const groups=Object.fromEntries(checklist(f))
 assert.equal(groups.Blockers.length,1)
 assert.equal(groups.Blockers[0].href,'?view=Testing#finding-risk')
 assert.equal(groups['Missing evidence'][0].href,'?view=Technical&point=32&target=app')
 assert.equal(groups.Completion[0].label,'Custom check')
 assert.equal(groups.Prerequisites[0].label,'Masalah')
})
test('active and most recent changes are independent and chronological without fallback dates',()=>{
 const rows=[{id:'A',status:'Planned'},{id:'B',at:'2026-02-01',status:'Completed'},{id:'C',at:'2026-01-01',status:'Done'}]
 assert.deepEqual(changeActivity(rows),{latest:rows[1],active:[rows[0]]})
 assert.equal(changeActivity(rows.slice(0,1)).latest,undefined)
 assert.deepEqual(rows.map(x=>x.id),['A','B','C'])
})
test('detail and focus return state roundtrip through the existing feature URL',()=>{
 const p=new URLSearchParams(featureURL({detail:'tests',preview:'borrow',origin:'passport'},'borrow','08','borrow',44).slice(1))
 const state=readFilters(p)
 assert.equal(state.detail,'tests')
 assert.equal(state.preview,'borrow')
 assert.equal(state.origin,'passport')
 assert.equal(p.get('ft_y'),'44')
})

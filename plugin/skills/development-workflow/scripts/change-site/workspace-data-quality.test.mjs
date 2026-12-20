import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceData} from './workspace-data.mjs'

test('Quality separates assessed results, history, required failures and runtime verification',()=>{
 const one={caseId:'invoice',platformId:'desktop',device:'laptop',environment:'staging'}
 const two={caseId:'invoice',platformId:'mobile',device:'phone',environment:'staging'}
 const model={targets:[{id:'desktop',platform:'web'},{id:'mobile',platform:'ios'}],
  cases:[{id:'invoice',kind:'unit',name:'Confirm',targetId:'submit',criterionIds:['paid']}],
  findings:[{id:'refund',state:'Open',blocking:true,targetId:'submit',regressionCaseId:'invoice'}],
  runs:[{...two,id:'old',revision:'v1',result:'passed',at:'2024-01-01'},
   {...one,id:'okay',revision:'v2',result:'passed',at:'2024-01-02',runtime:'browser'},
   {...two,id:'bad',revision:'v2',result:'failed',at:'2024-01-03',runtime:'contract',evidenceIds:['note']}],
  evidence:[{id:'note',targetId:'submit',revision:'v2',ref:'https://example.invalid/private'}],
  content:{environmentResults:[{...one,runId:'okay',result:'passed',required:true},
   {...two,runId:'bad',result:'failed',required:true},{...two,environment:'lab',result:'untested',required:false}],
   technical:[{point:32,items:[{id:'okay',level:'verified'},{id:'bad',level:'issue',reason:'Failed'}]}],
   testing:{caseInfo:{invoice:{status:'Gagal',featureIds:['pay'],regression:true}},
    impact:{items:[{caseId:'invoice',reason:'Changed contract'}]},runIssues:{bad:['Review proof']}}}}
 const before=structuredClone(model)
 const {quality:q,overview}=workspaceData(model)
 assert.equal(q.summary.total,1)
 assert.equal(q.summary.total,overview.snapshot.tests)
 assert.equal(q.summary.passed,overview.passedTests)
 assert.equal(q.summary.failed,1)
 assert.equal(q.summary.status,'Blocked')
 assert.equal(q.summary.executed,1)
 assert.equal(q.summary.runs,3)
 assert.equal(q.summary.retest,1)
 assert.equal(q.cases[0].regression,true)
 assert.deepEqual(q.cases[0].runIds,['bad','okay','old'])
 assert.deepEqual(q.cases[0].featureIds,['pay'])
 assert.deepEqual(q.cases[0].findingIds,['refund'])
 assert.deepEqual(q.results.map(r=>r.result),['passed','failed','untested'])
 assert.deepEqual(q.results[1].issues,['Review proof'])
 assert.deepEqual(q.results[1].evidenceIds,['note'])
 assert.equal(q.results[2].required,false)
 assert.equal(q.results[2].runId,null)
 assert.equal(q.runtimes.find(r=>r.runId==='bad').level,'issue')
 assert.equal(q.platforms.find(p=>p.id==='mobile').state,'Blocked')
 assert.deepEqual(q.platforms,overview.release.platforms)
 assert.deepEqual(q.gates,overview.release.gates)
 assert.ok(q.attention.some(a=>a.id==='refund'))
 assert.ok(!JSON.stringify(q).includes('example.invalid'))
 assert.deepEqual(model,before)
})

test('Quality distinguishes missing, pending, empty and unassessed API inventories',()=>{
 const absent=workspaceData(null).quality
 assert.equal(absent.state,'unavailable')
 assert.equal(absent.summary.total,null)
 assert.equal(absent.summary.runs,null)
 assert.equal(absent.coverage.code,null)
 const empty=workspaceData({cases:[],runs:[],screens:[],content:{hasUI:false}}).quality
 assert.equal(empty.state,'empty')
 assert.equal(empty.summary.total,0)
 assert.equal(empty.summary.executed,0)
 const m={capabilities:['api'],cases:[{id:'only',kind:'api'}],screens:[],content:{hasUI:false},studioDetails:{registry:'later'}}
 const q=workspaceData(m).quality
 assert.equal(q.availability.integrity,'pending')
 assert.equal(q.availability.cases,'partial')
 assert.equal(q.summary.passed,null)
 assert.deepEqual(q.visual,[])
 m.content.registry={revision:'r2',previous:'r1',issues:['Mapping incomplete']}
 m.content.referenceWarnings=['See mapping']
 const updated=workspaceData(m).quality
 assert.equal(updated.integrity.previous,'r1')
 assert.equal(updated.availability.integrity,'ready')
 assert.deepEqual(updated.integrity.warnings,['See mapping'])
})

test('Quality uses scoped impact and current tool metrics without extrapolating code coverage',()=>{
 const metric={name:'branches',covered:3,total:4,pct:75}
 const m={cases:[{id:'check',kind:'api'}],testing:{revision:'code2'},content:{revision:'doc2',
  reviewedImpact:{revision:'doc1',items:[{caseId:'other'}]},
  testing:{caseInfo:{check:{status:'Belum dijalankan'}},files:[{path:'spec/test.ts',caseIds:[]}],
   reports:[{tool:'istanbul',revision:'code1',state:'current',metrics:[metric]},{tool:'jest',revision:'code2',state:'current'}],
   matrix:[{featureId:'pay',kind:'api',required:true,status:'Pemetaan belum lengkap',caseIds:[]},
    {featureId:'pay',kind:'database',required:false,status:'Tidak berlaku',caseIds:[]}],
   impact:{items:[{caseId:'check',reason:'API change'}],limits:['Unmapped consumer']}}}}
 const q=workspaceData(m).quality
 assert.equal(q.summary.gaps,1)
 assert.equal(q.retest.source,'proposed')
 assert.equal(q.retest.items[0].reason,'API change')
 assert.equal(q.coverage.code,null)
 assert.deepEqual(q.coverage.reports[0].metrics,[])
 m.content.reviewedImpact={revision:'doc2',items:[{caseId:'check',reason:'Changed endpoint'}],regression:{status:'review'}}
 m.content.testing.reports.push({tool:'istanbul',revision:'code2',state:'current',metrics:[metric]})
 const updated=workspaceData(m).quality
 assert.equal(updated.retest.source,'reviewed')
 assert.equal(updated.retest.regression.status,'review')
 assert.deepEqual(updated.coverage.code[0].metrics,[metric])
})

test('Quality retains saved review history, bounded health and incompatible visual variants',()=>{
 const saved={schema:1,project:'project',revision:'old',checks:{check:{state:'Lulus',note:'Reviewed',revision:'old'}}}
 const model={screens:[{id:'form',platformId:'app',views:[{id:'dark',device:'tablet',theme:'dark',orientation:'portrait',
  design:'assets/design.png',actual:'assets/capture.png',comparison:{state:'incompatible',reason:'Theme mismatch',percent:91}}]}],
  review:{id:'project',revision:'new',domains:['Validation'],groups:[['check']],saved},
  content:{health:{groups:[{name:'Documentation',items:[{id:'doc',level:'unknown'}]}]},
   projectQuality:{total:5,issues:[{status:'review'}]},sourceScope:{revision:'new',active:3,root:'C:/Users/hidden'},
   phaseReviews:[{milestone:'Build',status:'review',checks:[{code:'required'}]}]}}
 const before=structuredClone(saved)
 const {quality:q,overview}=workspaceData(model)
 assert.deepEqual(q.review.domains,overview.domains)
 assert.equal(q.review.stale,1)
 assert.ok(q.review.warning)
 assert.equal(q.review.groups[0].items[0].status,'Perlu ditinjau ulang')
 assert.equal(q.health.counts.unknown,1)
 assert.equal(q.health.projectQuality.truncated,true)
 assert.equal(q.visual[0].comparison.percent,null)
 assert.equal(q.visual[0].comparison.verified,false)
 assert.equal(q.visual[0].platformId,'app')
 assert.equal(q.scope.phaseReviews[0].milestone,'Build')
 assert.ok(!JSON.stringify(q).includes('C:/Users'))
 assert.deepEqual(saved,before)
})

test('Quality feature filters reach the same mapped cases as each unambiguous passport',()=>{
 const model={features:[{id:'record'},{id:'send'},{id:'duplicate'},{id:'duplicate'}],
  requirements:[{id:'req',featureId:'record'}],criteria:[{id:'criterion',requirementId:'req'}],
  cases:[{id:'via-criterion',criterionIds:['criterion']},{id:'direct',targetId:'record'},
   {id:'via-passport'},{id:'via-matrix',featureIds:['send','duplicate']},{id:'other'}],
  content:{passports:{send:{scope:{cases:['via-passport']}},duplicate:{scope:{cases:['other']}}},
   testing:{caseInfo:{'via-matrix':{featureIds:['send']}},matrix:[{kind:'api',featureId:'record',caseIds:['via-matrix']}]}}}
 const {quality,features}=workspaceData(model)
 for(const id of ['record','send']){
  const expected=features.items.find(f=>f.id===id).caseIds
  const filtered=quality.cases.filter(c=>c.featureIds.includes(id)).map(c=>c.id)
  assert.deepEqual(filtered.sort(),[...expected].sort())
 }
 assert.deepEqual(quality.cases.find(c=>c.id==='via-matrix').featureIds,['send','record'])
 assert.deepEqual(quality.cases.find(c=>c.id==='other').featureIds,[])
})

test('Quality keeps a mislinked run in history without attributing its evidence to another target',()=>{
 const m={targets:[{id:'web',platform:'web'},{id:'ios',platform:'ios'}],cases:[{id:'save'}],
  runs:[{id:'browser',caseId:'save',platformId:'web',runtime:'browser',result:'passed',evidenceIds:['image']}],
  evidence:[{id:'image',platformId:'web'}],content:{evidenceState:{image:'Outdated'},
   environmentResults:[{caseId:'save',runId:'browser',platformId:'ios',result:'unverified',evidenceIds:['image']}]}}
 const q=workspaceData(m).quality
 assert.equal(q.availability.results,'partial')
 assert.equal(q.availability.evidence,'partial')
 assert.equal(q.results[0].runId,null)
 assert.equal(q.results[0].conflictingRunId,'browser')
 assert.deepEqual(q.results[0].evidenceIds,[])
 assert.deepEqual(q.runs[0].evidenceIds,['image'])
 assert.ok(q.runtimes.some(row=>row.history&&row.runId==='browser'&&row.platformId==='web'))
 assert.equal(q.runtimes.find(row=>row.platformId==='ios').level,'unknown')
})

test('Quality preserves deferred targets, missing references and normalized review group owners',()=>{
 const m={review:{domains:[null,'Validation'],groups:[['unused'],['quality']]},
  cases:[{id:'inspect',evidenceIds:['absent']}],targets:[{id:'device'}],studioDetails:{technical:'later'},
  content:{testing:{reports:[{tool:'istanbul',state:'current',revision:'old',
   metrics:[{name:'branches',covered:1,total:2,pct:50}]}]}}}
 const {quality:q,overview}=workspaceData(m)
 assert.equal(q.availability.platforms,'pending')
 assert.equal(q.availability.platforms,overview.availability.platforms)
 assert.equal(q.availability.evidence,'partial')
 assert.equal(q.coverage.code,null)
 assert.equal(q.review.groups[0].domain,'Validation')
 assert.equal(q.review.groups[0].items[0].id,'quality')
})

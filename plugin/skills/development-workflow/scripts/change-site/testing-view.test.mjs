import test from 'node:test'
import assert from 'node:assert/strict'
import {coveragePage,matchesCase,runtimeLabel} from './testing-view.mjs'

test('coverage and readiness stay aligned through a final partial page and feature filter',()=>{
 const features=Array.from({length:24},(_,i)=>({id:'F'+i}))
 const rows=features.flatMap(f=>['unit','api'].map(kind=>({kind,featureId:f.id})))
 const last=coveragePage(features,rows,'','900')
 assert.equal(last.page,3)
 assert.equal(last.features.length,4)
 assert.equal(last.rows.length,8)
 assert.equal(coveragePage(features,rows,'','-2').page,1)
 const selected=coveragePage(features,rows,'F23','2')
 assert.deepEqual(selected.features,[features[23]])
 assert.deepEqual(selected.rows,rows.slice(-2))
 assert.deepEqual(coveragePage(features,rows,'missing').rows,[])
 assert.equal(coveragePage([],[]).pages,1)
})
test('case queries match displayed labels, evidence IDs and unrun targets, never private schema keys',()=>{
 const testCase={id:'T',info:{status:'Gagal',regression:true,relatedIds:['ACT-1']},
  latest:[{platformId:'web'}],runs:[{id:'R',runtime:'contract',evidenceIds:['E-2'],revision:'rev-2'}]}
 const display={target:r=>r.platformId==='web'?'Portal':'',features:'Borrow',kind:'Unit',status:'Failed'}
 for(const term of ['E-2','failed','REGRESSION','Portal','contract only','rev-2','Borrow'])assert.ok(matchesCase(testCase,term,display))
 for(const term of ['criterionIds','evidenceIds','relatedIds','platformId','Gagal'])assert.ok(!matchesCase(testCase,term,display))
 assert.equal(runtimeLabel({}),'Runtime not recorded')
 assert.equal(runtimeLabel({runtime:'device'}),'device')
})

import {caseURL,pickedCases,matrixPage} from './testing-view.mjs'
import {sectionFor} from './record-links.mjs'
import {validationModel} from './validation-model.mjs'
import {searchIndex} from './navigation.mjs'

test('case and group links keep the original scope, escaped IDs and matrix filters',()=>{
 const page='https://test.invalid/studio.html?view=Changes&change=old&section=validation&tc_feature=X&tc_query=old#matrix'
 for(const ids of [['a / +?#'],['old','legacy/a','old']]){
  const url=caseURL(page,ids)
  assert.deepEqual(pickedCases(url),[...new Set(ids)])
  assert.equal(url.searchParams.get('tc_feature'),'X')
  assert.equal(url.searchParams.get('change'),'old')
  assert.equal(url.searchParams.has('tc_query'),false)
  assert.equal(sectionFor(url.hash),'evidence')
  assert.deepEqual(pickedCases(caseURL(url,[])),[])
  url.hash='run-old'
  assert.deepEqual(pickedCases(url),[])
 }
 assert.equal(sectionFor('#finding-a'),'regression')
 assert.deepEqual(pickedCases(new URL('https://test.invalid/#case-%ZZ')),[])
})
test('case totals count unique cases, with target failures and previous runs kept separate',()=>{
 const data=validationModel({cases:[{id:'A'},{id:'B'},{id:'C'}],runs:[1,2,3].map(id=>({id,caseId:'A',runtime:'contract'})),
  content:{testing:{caseInfo:{A:{status:'Gagal'},B:{status:'Belum dijalankan'},C:{status:'Belum dijalankan'}},
   matrix:[{featureId:'old X',kind:'api',required:true,status:'Belum dibuat'}],files:[{path:'lib',caseIds:[]}]},
   findings:[{state:'Open',id:'Z',regressionCaseId:'A',blocking:true}],
   environmentResults:[{caseId:'A',runId:2,result:'passed'},{caseId:'A',runId:3,result:'failed'}]}})
 assert.deepEqual([data.total,data.runs,data.executed],[3,3,1])
 assert.deepEqual(data.metrics.map(m=>m.ids.length),[0,1,2,0])
 assert.deepEqual(data.results.map(r=>r.status),['Passed','Failed'])
 assert.deepEqual(data.actions.map(x=>x.badge),['Blocking','Not run','Not created','Unmapped'])
 assert.match(data.actions[2].href,/tc_status=not-created#matrix/)
 assert.equal(validationModel({}).total,0)
})
test('status filter paginates matching features once and keeps changes scoped',()=>{
 const features=Array.from({length:21},(_,id)=>({id:String(id)}))
 const rows=features.flatMap(f=>['a','b'].map(kind=>({featureId:f.id,kind,status:kind==='a'?'Lulus':'Gagal'})))
 const view=matrixPage(features,rows,'','Gagal',2)
 assert.equal(view.pages,3)
 assert.equal(view.groups.length,10)
 assert.ok(view.groups.every(x=>x.items.length===1&&x.items[0].kind==='b'))
 assert.equal(matrixPage(features,rows,'4','',3).groups[0].items.length,2)
 assert.equal(matrixPage([],rows,'','',1).total,0)
})
test('quick jump resolves regression and an empty matrix without advertising missing screens',()=>{
 const items=searchIndex({review:{domains:['Product','Experience','Engineering','Delivery','Validation','Operations']},screens:[],content:{testing:{}}})
 assert.equal(items.find(x=>x.keywords.includes('regression')).href,'?view=Testing#regression')
 assert.equal(items.find(x=>x.name==='Feature coverage').href,'?view=Testing#matrix')
 assert.ok(!items.some(x=>x.href.endsWith('#visual-check')))
})

import {testingTab,testingTabs,testSections} from './record-links.mjs'
import {readSelection,searchURL,runGroup} from './testing-view.mjs'
test('testing groups cover each old route once including history links',()=>{
 const anchors=testingTabs.flatMap(t=>t.sections)
 assert.deepEqual([...anchors].sort(),Object.keys(testSections).sort())
 for(const h of ['#case-legacy','#run-id','#finding-any'])assert.equal(testingTab(h).key,'cases')
 assert.equal(testingTab('#sources').key,'retest')
 assert.equal(testingTab('#matrix').key,'coverage')
 assert.equal(testingTab('#visual-check').key,'visual')
})
test('group query and label survive sharing and Show all cases keeps the evidence address',()=>{
 const start='https://studio.invalid/?view=Testing&tc_feature=old&tc_view=detail#matrix'
 const group=caseURL(start,['TC-002','TC-003'],'old · Integration')
 const shared=new URL(searchURL(group,'TC-002').href)
 assert.equal(shared.searchParams.get('tc_query'),'TC-002')
 assert.deepEqual(readSelection(shared),{ids:new Set(['TC-002','TC-003']),label:'old · Integration'})
 const all=caseURL(shared,[])
 assert.equal(all.hash,'#evidence')
 assert.equal(readSelection(all),null)
 assert.equal(all.searchParams.get('tc_group'),null)
 assert.equal(all.searchParams.get('tc_query'),null)
 assert.equal(all.searchParams.get('tc_feature'),'old')
 assert.deepEqual(pickedCases(searchURL(caseURL(start,['a / b']),'abc')),['a / b'])
})
test('required coverage gaps are distinct from unknown or failed cases and historical runs stay on target',()=>{
 const rows=['Belum dibuat','Pemetaan belum lengkap','Gagal','Belum diketahui'].map(status=>({featureId:'f',required:true,status}))
 rows.push({featureId:'f',required:false,status:'Belum dibuat'})
 assert.deepEqual(matrixPage([{id:'f'}],rows,'','gaps').rows,rows.slice(0,2))
 const web={platformId:'web',device:'mobile',environment:'staging'}
 for(const field of Object.keys(web))assert.notEqual(runGroup(web),runGroup({...web,[field]:'other'}))
})


import test from 'node:test'
import assert from 'node:assert/strict'
import {readRequirements,requirementsURL,requirementsModel,selectRequirements} from './requirements-model.mjs'

function sample(){
 return {
  roles:[{id:'reader',name:'Reader'}],
  requirements:[{id:'need',featureId:'borrow',text:'Check out'},{id:'extra',featureId:'borrow',text:'Check in'}],
  criteria:[{id:'one',requirementId:'need',text:'No duplicate loans'},{id:'two',requirementId:'need',text:'Issue receipt'}],
  cases:[{id:'case1',criterionIds:['one'],name:'Retry'},{id:'case2',criterionIds:['two'],name:'Receipt'}],
  runs:[{id:'old',caseId:'case1',evidenceIds:['old-proof']},{id:'web',caseId:'case1',evidenceIds:['receipt-web']},
   {id:'mobile',caseId:'case1',evidenceIds:['proof-phone']}],
  content:{features:[{id:'borrow',name:'Borrow',roleIds:['reader']}],verifiedCriteria:['two'],
   environmentResults:[{caseId:'case1',platformId:'site',runId:'web',result:'passed'},
    {caseId:'case1',platformId:'app',runId:'mobile',result:'failed'}],
   findings:[{id:'defect',targetId:'service',regressionCaseId:'case1'},{id:'foreign',targetId:'service'}]}
 }
}
const ids=selection=>[...selection.groups.values()].flat().map(row=>row.req.id)

test('Requirements counts and filters separate missing criteria from mixed verification',()=>{
 const m=sample(),before=JSON.stringify(m)
 const data=requirementsModel(m)
 assert.deepEqual([data.total,data.withoutCriteria,data.totalCriteria,data.verified,data.unverified,data.unmapped],[2,1,2,1,1,0])
 assert.deepEqual(ids(selectRequirements(data,{gap:'missing'})),['extra'])
 assert.deepEqual(ids(selectRequirements(data)),['need','extra'])
 for(const [gap,id] of [['verified','two'],['unverified','one']]){
  const selected=selectRequirements(data,{gap,feature:'borrow',role:'reader'})
  assert.deepEqual(ids(selected),['need'])
  assert.deepEqual(selected.groups.get('borrow')[0].visible.map(ac=>ac.id),[id])
 }
 assert.equal(JSON.stringify(m),before)
})

test('Requirements trace only current results, proof and mapped findings for each target',()=>{
 const data=requirementsModel(sample())
 const test=data.rows[0].items[0].tests[0]
 assert.deepEqual(test.current.map(row=>[row.platformId,row.result,row.evidence]),[
  ['site','passed',['receipt-web']],['app','failed',['proof-phone']]])
 assert.deepEqual(test.issues.map(x=>x.id),['defect'])
 for(const q of ['duplicate','MOBILE','proof-phone','case1','defect'])assert.deepEqual(ids(selectRequirements(data,{q})),['need'])
 for(const q of ['foreign','old-proof'])assert.deepEqual(ids(selectRequirements(data,{q})),[])
 assert.deepEqual(ids(selectRequirements(data,{q:'proof-phone',gap:'verified'})),[])
 assert.deepEqual(ids(selectRequirements(data,{q:'proof-phone',role:'unknown'})),[])
})

test('Unowned records stay visible but never inherit a feature, role, test result or current run',()=>{
 const m=sample()
 m.requirements.push({id:'orphan',featureId:'unknown'})
 m.criteria.push({id:'detached',requirementId:'unknown'})
 m.cases.push({id:'loose',criterionIds:['unknown']})
 m.runs[1].caseId='loose'
 const data=requirementsModel(m)
 assert.deepEqual(data.rows[0].items[0].tests[0].current[0].evidence,[])
 const rows=selectRequirements(data,{gap:'unmapped'})
 assert.equal(data.unmapped,3)
 assert.deepEqual(ids(rows),['orphan'])
 assert.equal(rows.orphanCriteria[0].id,'detached')
 assert.equal(rows.unlinkedCases[0].test.id,'loose')
 const scoped=selectRequirements(data,{feature:'borrow'})
 assert.equal(scoped.orphanCriteria.length+scoped.unlinkedCases.length,0)
 assert.deepEqual(ids(scoped),['need','extra'])
 assert.deepEqual(ids(selectRequirements(requirementsModel({}))),[])
})

test('Requirements URLs retain explicit filters, expanded IDs and a valid Product origin only',()=>{
 const state={feature:'f',q:'one & two',role:'role-1',gap:'verified',id:'req.1',orphans:'0'}
 const parent={view:'Product',query:'view=Product&pb_doc=a'}
 const params=new URLSearchParams(requirementsURL({...state,return:'//invalid.test'},parent).slice(1))
 assert.equal(params.get('view'),'Requirements')
 assert.equal(params.get('product_from'),parent.query)
 assert.equal(params.has('return'),false)
 assert.deepEqual(readRequirements(params),state)
 assert.equal(readRequirements(new URLSearchParams('rq_gap=typo')).gap,'')
})

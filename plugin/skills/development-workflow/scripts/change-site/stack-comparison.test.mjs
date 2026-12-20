import test from 'node:test'
import assert from 'node:assert/strict'
import {stackComparison} from './stack-comparison.mjs'

const node={recordId:'API-1',record:{type:'endpoints'},confidence:'recorded',source:'shared.ts',kind:'api'}
function fixture(){
 const scope={device:'phone',environment:'QA',platformId:'WEB'}
 return {
  testing:{revision:'r2'},targets:[{id:'WEB'},{id:'APP'}],
  requirements:[{id:'REQ-1',featureId:'F'}],criteria:[{id:'AC-1',requirementId:'REQ-1'}],
  tasks:[{id:'TASK-1',status:'Planned',featureIds:['F']}],
  cases:[{id:'CASE-1',targetId:'API-1',kind:'api'}],
  runs:[{id:'RUN-1',caseId:'CASE-1',revision:'r2',...scope,result:'passed',evidenceIds:['E']}],
  evidence:[{id:'E',...scope,targetId:'API-1',revision:'r2',ref:'run.log',kind:'api'},
   {id:'S',targetId:'API-1',revision:'r2',ref:'shared.ts#handle',kind:'source'}],
  content:{
   registry:{previous:'snapshot-1',entries:[{id:'API-1'}],delta:{changed:['API-1'],added:[],
    semantic:[{id:'API-1',field:'path',before:'/v1',after:'/v2'}]}},
   changePages:{items:[{id:'CH-1',directIds:['API-1','AC-1','TASK-1'],status:'Agreed'}]},
   evidenceState:{E:'Valid',S:'Valid'},
   environmentResults:[{...scope,caseId:'CASE-1',runId:'RUN-1',result:'passed'},
    {...scope,caseId:'CASE-1',platformId:'APP',result:'untested'}]
  }
 }
}

test('compare an explicit plan to a baseline, source and scoped results without changing the model',()=>{
 const m=fixture(),before=structuredClone(m)
 const c=stackComparison(m,node)
 assert.deepEqual(c.baseline,['snapshot-1'])
 assert.deepEqual(c.changes,['path · /v1 → /v2'])
 assert.equal(c.plans[0].requirementId,'REQ-1')
 assert.equal(c.plans[0].taskId,'TASK-1')
 assert.deepEqual(c.actual,['S · r2 · shared.ts#handle'])
 assert.deepEqual(c.results.map(x=>x.state),['Verified','Untested'])
 assert.deepEqual(m,before)
})
test('no verification by association, outside scope, from a stale run, or with incomplete proof',()=>{
 for(const alter of [
  m=>{m.cases[0].targetId='API-2'},
  m=>{m.evidence[0].targetId='API-2'},
  m=>{m.evidence[0].environment='prod'},
  m=>{m.evidence[0].kind='manual'},
  m=>{m.evidence[0].revision='old'},
  m=>{m.runs[0].revision='old'},
  m=>{m.runs[0].platformId='APP'},
  m=>{m.runs[0].device='tablet'},
  m=>{m.runs[0].evidenceIds=[]},
  m=>{m.content.evidenceState.E='Outdated'},
  m=>{m.content.testing={runIssues:{'RUN-1':['scope']}}},
  m=>{delete m.testing}
 ]){
  const m=fixture()
  alter(m)
  assert.equal(stackComparison(m,node).results.some(r=>r.state==='Verified'),false,String(alter))
 }
})
test('only explicit record-level blockers and plan references are projected',()=>{
 const m=fixture()
 m.content.findings=[{id:'BUG-1',targetId:'API-1',state:'Open',blocking:true,reason:'Missing access'},
  {id:'BUG-2',targetId:'API-2',state:'Open',blocking:true},{id:'BUG-3',targetId:'API-1',state:'Resolved',blocking:true}]
 m.tasks[0].status='Blocked'
 assert.equal(stackComparison(m,node).blockers.length,2)
 m.content.changePages.items[0].status='Draft'
 assert.equal(stackComparison(m,node).plans.length,0)
 m.content.changePages.items[0].status='Planned'
 m.tasks[0].featureIds=['Other']
 assert.equal(stackComparison(m,node).plans.length,0)
 m.content.registry.delta.added=['API-1']
 assert.deepEqual(stackComparison(m,node).baseline,[])
})
test('unknown legacy records and candidate paths do not borrow a matching proof',()=>{
 for(const c of [stackComparison({},node),stackComparison(fixture(),{...node,confidence:'candidate'})]){
  for(const k of ['baseline','plans','actual','changes','blockers','results'])assert.deepEqual(c[k],[])
 }
 const m=fixture()
 m.content.evidenceState.S='Missing'
 assert.deepEqual(stackComparison(m,node).actual,[])
 const to={kind:'handler',confidence:'observed',source:'shared.ts:17'}
 assert.deepEqual(stackComparison(m,{...node,outgoing:[{confidence:'observed',to}]}).actual,['shared.ts:17'])
 assert.deepEqual(stackComparison(m,{...node,outgoing:[{confidence:'candidate',to}]}).actual,[])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {regressionPlan} from './regression-plan.mjs'
import {evaluate} from './evaluation.mjs'

function fixture(){
 const targets=[{targetId:'WEB',device:'mobile',environment:'staging'},{targetId:'APP',device:'mobile',environment:'staging'}]
 const cases=[
  {id:'REG',kind:'unit',targetId:'API',criterionIds:[],targets},
  {id:'OTHER',kind:'integration',targetId:'API',criterionIds:[],environments:['local']}
 ]
 const bug={targetId:'API',state:'Resolved',severity:'High',priority:'P1',regressionCaseId:'REG'}
 const m={schemaVersion:1,testing:{revision:'r2'},features:[{id:'F',docId:'PRODUCT'}],cases,
  targets:[{id:'WEB',platform:'web'},{id:'APP',platform:'android'}],
  findings:[{...bug,id:'BUG-A'},{...bug,id:'BUG-B',severity:'Critical'},
   {...bug,id:'ELSEWHERE',targetId:'OUTSIDE',regressionCaseId:'FOREIGN',state:'Open',blocking:true}],
  evidence:[],runs:[]}
 for(const c of cases)for(const {targetId:platformId,device,environment} of c.targets||[{environment:'local'}]){
  const tag=platformId||'LOCAL',id='E-'+tag
  const scope={platformId,device,environment,revision:'r2',at:'2025-01-01T00:00:00Z'}
  m.evidence.push({id,kind:c.kind,targetId:'API',fingerprint:'current',...scope})
  m.runs.push({id:'R-'+tag,caseId:c.id,result:'passed',evidenceIds:[id],...scope})
 }
 const docs=[['PRODUCT','product.md'],['ENGINEERING','engineering.md'],['VALIDATION','validation.md'],['OTHERDOC','other.md']]
 const inv={owned:new Map(),fingerprints:{API:'current'},nodes:new Map([...cases,...m.evidence].map(item=>[item.id,{item}])),
  docs:docs.map(([id,path])=>({id,path,hash:'internal'})),
  entries:[{id:'API',source:'engineering.md'},{id:'REG',source:'validation.md'},{id:'OUTSIDE',source:'other.md'}]}
 const impact={featureIds:['F'],ids:['API'],items:[
  {caseId:'OTHER',reason:'Caller'},{caseId:'REG',reason:'Changed API'},{caseId:'REG',reason:'Column path'}
 ]}
 const caseInfo={REG:{featureIds:['F'],regression:true},OTHER:{featureIds:['F']}}
 const plan=(extra={})=>regressionPlan(m,inv,impact,{caseInfo,...evaluate(m,inv),...extra})
 return {m,inv,impact,plan}
}

test('regression order keeps multiple bug links, paths and exact document owners without duplicate cases',()=>{
 const {m,impact,plan}=fixture()
 const before=structuredClone({m,impact})
 const report=plan()
 assert.equal(report.status,'ready')
 assert.deepEqual(report.cases.map(c=>[c.caseId,c.priority]),[['REG',1],['OTHER',2]])
 assert.deepEqual(report.cases[0].findingIds,['BUG-A','BUG-B'])
 assert.match(report.cases[0].reason,/Changed API.*Column path/)
 assert.deepEqual(report.risks.map(r=>r.severity),['Critical','High'])
 assert.deepEqual(report.documents,[{id:'PRODUCT',path:'product.md'},{id:'ENGINEERING',path:'engineering.md'},{id:'VALIDATION',path:'validation.md'}])
 assert.deepEqual(report.platforms,['WEB','APP'])
 assert.equal(report.coverage.passed,3)
 assert.deepEqual({m,impact},before)
})

test('a current browser result cannot satisfy a failed, untested, stale or missing native result',()=>{
 const {m,inv,plan}=fixture()
 const app=m.runs[1]
 app.result='failed'
 const failed=plan()
 assert.equal(failed.status,'blocked')
 assert.equal(failed.coverage.failed,1)
 assert.equal(failed.cases[0].targets[0].result,'passed')
 assert.equal(failed.cases[0].targets[1].result,'failed')
 app.result='passed'
 app.revision='r1'
 assert.equal(plan().coverage.stale,1)
 app.revision='r2'
 inv.owned.set('E-APP',[['ref',null]])
 assert.equal(plan().cases[0].targets[1].evidence,'missing')
 inv.owned.clear()
 m.evidence[1].fingerprint='earlier'
 assert.equal(plan().cases[0].targets[1].evidence,'stale')
 m.runs.splice(1,1)
 const pending=plan()
 assert.equal(pending.status,'review')
 assert.equal(pending.coverage.required,3)
 assert.equal(pending.cases[0].targets[1].result,'untested')
})

test('unknown coverage differs from explicit missing cases and not-applicable policies',()=>{
 const {m,plan,impact}=fixture()
 impact.items=[]
 assert.equal(plan().status,'unknown')
 m.testing.needs=[{featureId:'F',kind:'database',state:'not-created'},{featureId:'F',kind:'e2e',state:'not-applicable'}]
 const matrix=[{featureId:'F',kind:'database',required:true,caseIds:[]},{featureId:'F',kind:'e2e',required:false,caseIds:[]},
  {featureId:'F',kind:'unit',required:true,caseIds:[]}]
 assert.deepEqual(plan({matrix}).gaps.map(x=>x.code),['not-created','required-unmapped'])
 impact.findingIds=['BUG-A']
 delete m.findings[0].regressionCaseId
 assert.ok(plan({matrix}).gaps.some(g=>g.code==='regression-unmapped'&&g.findingId==='BUG-A'))
})

test('scoped conflicts block without rewriting run history, unrelated conflicts and indirect coverage never certify a pass',()=>{
 const {m,plan,impact}=fixture()
 const contracts={findings:[{ids:['OUTSIDE'],code:'request-type',level:'conflict'}]}
 const runs=structuredClone(m.runs)
 assert.equal(plan({contracts}).status,'ready')
 contracts.findings.push({ids:['API'],code:'response-type',level:'conflict'})
 assert.equal(plan({contracts}).status,'blocked')
 assert.deepEqual(m.runs,runs)
 impact.items[0].indirect=true
 assert.equal(plan().status,'review')
 assert.ok(plan().gaps.some(g=>g.code==='indirect-candidate'))
 impact.items[0].indirect=false
 impact.limits=['Source mapping incomplete']
 assert.equal(plan().status,'review')
 m.findings[0].blocking=true
 m.findings[0].state='Open'
 assert.equal(plan().status,'blocked')
})

test('a shared service keeps its web regression first and preserves a separate native testing gap',()=>{
 const {m,impact,plan}=fixture()
 impact.ids.push('SVC')
 m.implementations=['WEB','APP','APP'].map((platformId,i)=>({id:'I'+i,featureId:'F',platformId,serviceIds:['SVC']}))
 m.cases[0].targets=m.cases[0].targets.slice(0,1)
 m.runs=m.runs.filter(r=>r.platformId!=='APP')
 const report=plan()
 assert.equal(report.status,'review')
 assert.deepEqual(report.cases.map(x=>x.caseId),['REG','OTHER'])
 assert.match(report.cases[0].orderReason,/Regression.*Critical/)
 assert.match(report.cases[0].reason,/Changed API/)
 assert.deepEqual(report.cases[0].findingIds,['BUG-A','BUG-B'])
 assert.deepEqual(report.cases[0].targets.map(r=>r.platformId),['WEB'])
 assert.deepEqual(report.gaps.filter(x=>x.code==='target-unmapped'),[{code:'target-unmapped',featureId:'F',platformId:'APP'}])
})

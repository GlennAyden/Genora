import test from 'node:test'
import assert from 'node:assert/strict'
import {developmentData,developmentDemo,selectImpactRisk} from './development-data.mjs'

const data=(m,options={})=>developmentData(m,{page:'impact-risk',change:'CHG-001',...options})
const demo=options=>data(developmentDemo(),{mode:'demo',...options}).impactRisk
const real=(m,options)=>data(m,options).impactRisk
const risk=(page,id)=>page.risks.find(r=>r.id===id)
const group=m=>m.content.changePages.items[0]
function service(){
 return {id:'server',targets:[{id:'web',name:'Web'},{id:'mobile',name:'Phone'}],
  tasks:[{id:'preserve',name:'Keep the contract stable',caseIds:['C'],status:'Planned'}],
  cases:[{id:'C',name:'Compatibility',targetId:'op',kind:'integration'}],runs:[],evidence:[],
  content:{revision:'r1',changePages:{items:[{id:'CHG-001',title:'API format',stage:'Impact analysis',status:'Planned',
   taskIds:['preserve'],directIds:['op']}]},flow:{revision:'r1',nodes:['one','two','op'].map(id=>({
    id,kind:id==='op'?'api':'feature',label:id,confidence:'recorded'})),
    edges:['one','two'].map(from=>({from,to:'op',kind:'consumer',confidence:'recorded'}))}}}
}

test('D06-A-T01 five estimates, one finding and the original graph remain separate',()=>{
 const m=developmentDemo(),before=structuredClone(m)
 const result=data(m,{mode:'demo'}),d=result.impactRisk
 assert.equal(d.example,true)
 assert.deepEqual(d.risks.map(r=>[r.id,r.assessment,r.severity]),[
  ['R1','Watch','High'],['R2','Watch','Review'],['R3','Watch','High'],['R4','Unknown',null],['R5','Unknown',null]])
 assert.equal(d.findings.length,1)
 assert.equal(d.findings[0].id,'SIM-CONV-01')
 assert.equal(d.findings[0].assessment,'Finding')
 assert.equal(result.impactAnalysis.nodes.length,8)
 assert.equal(result.impactAnalysis.nodes.some(n=>n.id==='FEAT-002'),false)
 assert.equal(d.active.progress.done,6)
 assert.equal(d.canExecute,false)
 assert.deepEqual(m,before)
 assert.equal(real(m).example,false)
 assert.ok(!real(m).findings.some(f=>f.id==='SIM-CONV-01'))
})

test('D06-A-T02 a confirmed feature remains distinct from an indirect navigation candidate',()=>{
 const d=demo(),chain=d.impact.find(r=>r.root.id==='API-PROG')
 assert.deepEqual(chain.features.map(f=>[f.id,f.direct,f.confirmed]),[['FEAT-001',true,true],['FEAT-002',false,false]])
 assert.equal(chain.features[1].destination,null)
 assert.ok(chain.paths.some(p=>p.map(r=>r.id).join('/')==='FEAT-001/SCR-LP/API-PROG'))
 assert.ok(chain.paths.every(p=>p.every(r=>r.id!=='FEAT-002')))
 assert.equal(d.actions.api.page,'Architecture')
 assert.deepEqual(d.actions.api.params,{tab:'Impact',item:'API-PROG'})
 assert.equal(risk(d,'R1').mitigation[0].tasks[0].destination.params.attempt,'02')
})

test('D06-A-T03 a proposed field cannot provide evidence of an offline queue',()=>{
 const r=risk(demo(),'R5')
 assert.equal(r.assessment,'Unknown')
 assert.deepEqual(r.impactIds,['GAP-08','REL-07'])
 assert.equal(r.source.some(s=>s.id==='GAP-08'||s.id==='REL-07'),false)
 assert.ok(r.limits.some(l=>l.code==='source-gap'&&l.refs.some(o=>o.id==='GAP-08')))
 assert.ok(r.links.every(l=>l.destination==null))
})

test('D06-A-T04 unmeasured performance and an unassigned mitigation create no score, completion or ownership',()=>{
 const r=risk(demo(),'R4')
 assert.equal(r.assessment,'Unknown')
 assert.equal(r.severity,null)
 assert.equal(r.score,undefined)
 assert.equal(r.mitigation[0].state,null)
 assert.deepEqual(r.mitigation[0].taskIds,[])
 assert.ok(r.limits.some(l=>l.code==='mitigation-task'))
})

test('D06-A-T05 retest rows preserve all five reasons with one entry per case and target',()=>{
 const d=demo()
 assert.deepEqual(d.retest.map(t=>[t.caseId,t.riskIds]),[
  ['TC-2',['R1']],['TC-5',['R2']],['TC-3',['R3']],['TC-4',['R4','R5']]])
 assert.equal(d.retest[3].reason.length,2)
 assert.equal(d.retest[3].last,null)
 assert.equal(d.retest[3].destination,null)
 assert.equal(d.retest[0].last.validity,'stale')
 assert.equal(d.retest[0].target.platformId,'mobile')
 assert.equal(d.retest[2].last.ref.id,'ACCESS-PROOF')
 assert.equal(d.actions.retest.params.tab,'Retest')
})

test('D06-A-T06 a documented conversion repair never implies a passed rerun',()=>{
 const d=demo(),f=d.findings[0]
 assert.equal(f.observed,'120,000 seconds')
 assert.equal(f.expected,'120 seconds')
 assert.equal(f.state,'Failed first check')
 assert.ok(f.repair)
 assert.deepEqual(f.proofs,[])
 assert.deepEqual(d.retest[0].findingIds,[f.id])
 assert.equal(d.retest[0].last.result,'failed')
 assert.equal(d.retest[0].validation.params.criterion,'AC-2')
})

test('D06-A scoped dependency paths and rerun reasons reconcile without multiplying consumers or cases',()=>{
 const m=service()
 group(m).testImpact={items:[{caseId:'C',reason:'Payload format'},{caseId:'C',reason:'Linked clients'}],
  regression:{cases:[{caseId:'C',reason:'Payload format',targets:[{platformId:'web'},{platformId:'web'}]}]}}
 const d=real(m)
 assert.equal(d.impact.length,1)
 assert.deepEqual(d.impact[0].consumers.map(r=>r.id),['one','two'])
 assert.ok(d.impact[0].paths.some(path=>path[0].id==='C'&&path.at(-1).id==='op'))
 assert.equal(d.risks.length,1)
 assert.equal(d.risks[0].ref,null)
 assert.equal(d.risks[0].assessment,'Watch')
 assert.deepEqual(d.risks[0].impactIds,['op'])
 assert.equal(d.retest.length,1)
 assert.equal(d.retest[0].caseId,'C')
 assert.deepEqual(d.retest[0].reason,['Payload format','Linked clients'])
 assert.deepEqual(d.retest[0].taskIds,['preserve'])
 assert.equal(d.retest[0].last,null)
 assert.equal(d.actions.task,null)
})

test('D06-A a path through verification records never creates a second product consumer',()=>{
 const m=service()
 const flow=m.content.flow
 flow.nodes.push({id:'proof',kind:'evidence',confidence:'recorded'})
 flow.edges=flow.edges.filter(e=>e.from!=='two')
 flow.edges.push({from:'two',to:'proof',kind:'verified-by',confidence:'recorded'},
  {from:'proof',to:'C',kind:'result-of',confidence:'recorded'})
 const d=real(m)
 assert.deepEqual(d.impact[0].consumers.map(r=>r.id),['one'])
 assert.deepEqual(d.impact[0].features.map(f=>f.id),['one'])
 assert.ok(d.impact[0].paths.some(path=>path.map(r=>r.id).join('/')==='two/proof/C/op'))
 assert.equal(d.risks.length,0)
})

test('D06-A one historical finding across two affected paths never borrows evidence from a different target',()=>{
 const m=developmentDemo()
 const g=group(m)
 g.testImpact={items:[{caseId:'TC-1',reason:'Recheck'}],findingIds:['old','old'],
  regression:{risks:[{findingId:'old',caseId:'TC-1'},{findingId:'old',caseId:'TC-1'}],
   cases:[{caseId:'TC-1',findingIds:['old'],targets:[{platformId:'mobile',device:'Phone'}]}]}}
 m.content.findings=[{id:'old',name:'Position mismatch',platformId:'mobile',state:'Fixed',fix:'Corrected conversion',
  regressionCaseId:'TC-1',evidenceIds:['WEB-PROOF'],taskIds:['T07']}]
 const d=real(m)
 assert.equal(d.findings.length,1)
 assert.equal(d.findings[0].repair,'Corrected conversion')
 assert.equal(d.findings[0].state,'Fixed')
 assert.deepEqual(d.findings[0].proofs,[])
 assert.equal(d.retest.length,2)
 const mobile=d.retest.find(t=>t.target.platformId==='mobile')
 const web=d.retest.find(t=>t.target.platformId==='web')
 assert.equal(mobile.last,null)
 assert.deepEqual(mobile.findingIds,['old'])
 assert.equal(web.last.validity,'current')
 assert.deepEqual(web.findingIds,[])
 assert.ok(web.reason.every(s=>!s.includes('old')))
})

test('D06-A unavailable sources, denied evidence and stale risk reviews do not leak a record or approve access',()=>{
 const m=service()
 group(m).impactRisk={risks:[{id:'retry',category:'Performance',assessment:'Unknown',
  reason:'Timing has not been measured.',action:'Gather retry duration.',caseIds:['C']}]}
 m.content.findings=[{id:'secret-finding',name:'Hidden observation',private:true,fix:'token=example'}]
 group(m).findingIds=['secret-finding']
 const page=real(m,{canReadEvidence:false})
 assert.equal(page.actions.retest,null)
 assert.equal(page.risks[0].assessment,'Unknown')
 assert.equal(page.retest[0].destination,null)
 assert.doesNotMatch(JSON.stringify(page),/Hidden observation|secret-finding|token=example/)
 assert.equal(real(m).findings.length,0)
 group(m).impactRisk.revision='r0'
 assert.equal(real(m).state,'unavailable')
 assert.deepEqual(real(m).risks,[])
 assert.equal(real(m,{change:'missing'}).work,null)
})

test('D06-A returns to the filtered list, keeps focus offline and clears stale selections',()=>{
 const d=demo({impactFilters:{focus:'TC-2',filter:'mobile',viewMode:'list'},offline:true})
 assert.equal(d.selection.viewMode,'list')
 assert.equal(d.selection.filter,'mobile')
 assert.equal(d.selection.focus.id,'TC-2')
 assert.equal(d.selection.target,'mobile')
 assert.equal(d.actions.map.params.change,'CHG-001')
 const selected=selectImpactRisk(d,{riskId:'R4',target:'mobile'})
 assert.equal(selected.selection.riskId,'R4')
 assert.equal(d.selection.riskId,null)
 assert.equal(selectImpactRisk(selected,{riskId:'R4',target:'web'}).selection.riskId,null)
 const stale=selectImpactRisk(selected,{baseRevision:'outdated'})
 assert.equal(stale.selection.riskId,null)
 assert.equal(stale.selection.focus,null)
 assert.equal(stale.actions.map.page,'impact-analysis')
 assert.ok(d.issues.some(i=>i.code==='offline'))
})

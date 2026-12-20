// Adapted from Graphify 0.9.130 affected.py (affected_nodes) and analyze.py
// (god_nodes). Copyright 2026 Safi Shamsi and the Graphify contributors.
// Apache-2.0. See SCANNER-NOTICES.md. Modified for Genora: explicit direction,
// bounded witnesses, separate technical reach and recorded regression plans.
import {testImpact} from './test-impact.mjs'
import {regressionPlan} from './regression-plan.mjs'

import {consumerWalk} from './code-consumers.mjs'
export {traceIncoming} from './code-consumers.mjs'
export function queryImpact(index,scan,selected,loaded,page=0){
 const {byId,degree,reached,queue,limits,files}=consumerWalk(index,selected)
 const ids=[...reached.keys()],nodes=ids.map(id=>byId.get(id)),roles=new Set()
 const affected=nodes.filter(n=>n.kind==='feature').map(n=>n.id)
 const code=new Map(nodes.filter(n=>n.path).map(n=>[n.path,n]))
 const suites=[],candidateCases=new Set()
 const branch=selected.kind==='branch'&&Number.isInteger(selected.status)
 const controls=branch?nodes.filter(n=>n.role==='handler'&&n.path===selected.path):[]
 const exactHits=[],relatedHits=[]
 for(const n of nodes){
  if(n.action)roles.add(n.action)
  if(n.kind==='api')roles.add('API contract')
 }
 for(const t of scan.tests||[]){
  const caller=code.get(t.path)
  if(branch&&(t.assertionsTruncated||t.assertionLimit))limits.add('Some test assertions could not be mapped. Inspect the full suite before claiming a gap.')
  if(branch)for(const a of t.assertions||[]){
   const fn=controls.find(n=>n.label===a.symbol&&n.path===a.source)
   if(!fn||!a.status||!['asserted call','asserted dependency'].includes(a.basis))continue
   const exact=a.status===selected.status
   // A changed rejection code may invalidate a previous negative test.
   // Keep it for review, never count a neighboring assertion as coverage.
   if(!exact&&!(selected.status>=400&&a.status>=400))continue
   const hits=exact?exactHits:relatedHits
   if(exactHits.length+relatedHits.length>=256)limits.add('Additional branch checks omitted at 256 assertions.')
   if(hits.length<256)hits.push({path:t.path,line:a.assertionLine,via:fn.id,status:a.status,exact,
    reason:exact?'Same handler and HTTP status':'Different rejection on the same handler. Check the prior contract.'})
  }
  const feature=[...t.confirmedFeatureIds||[],...(t.basis==='candidate'?[]:t.featureIds||[])].find(id=>affected.includes(id))
  const hint=[...t.candidateIds||[],...(t.basis==='candidate'?t.featureIds||[]:[])].find(id=>affected.includes(id))
  if(caller)for(const id of t.caseIds||[])candidateCases.add(id)
  if(caller||feature||hint)suites.push({path:t.path,reason:caller?'Static consumer':feature?'Related feature':'Unconfirmed feature',
   via:caller?.id||feature||hint,candidate:true})
 }
 if(scan.syntax?.unresolved?.length)limits.add('Some calls have no unique local target.')
 const m=loaded?.m||{},inv=loaded?.inv||{}
 const mapped=ids.filter(id=>inv.nodes?.has(id)&&(id===selected.id||!['feature','screen'].includes(byId.get(id).kind)))
 const testPaths=new Set(suites.filter(s=>s.reason==='Static consumer').map(s=>s.path))
 for(const c of m.cases||[]){
  const file=c.testFile?.replaceAll('\\','/').replace(/^\.\//,'')
  if((testPaths.has(file)||candidateCases.has(c.id))&&inv.nodes?.has(c.id)){
   mapped.push(c.id)
   limits.add('Test file matches are rerun candidates. Verify individual assertions.')
  }
 }
 if(!mapped.length&&!files)limits.add('No recorded IDs linked to these consumers.')
 const impact=testImpact(m,inv,mapped,files?[selected.path]:[])
 const plan=regressionPlan(m,inv,impact)
 if(branch){
  limits.add('An assertion on the same handler and status cannot establish that a specific condition ran.')
  if(!exactHits.length)limits.add('No linked assertion for HTTP '+selected.status+'. Verify mapping or add a regression.')
 }
 if(!loaded)limits.add('No project records. Validate test coverage, target and bug history separately.')
 if(!plan.cases.length&&!suites.length&&!exactHits.length&&!relatedHits.length)limits.add('No linked rerun found. Check test mapping.')
 const hubs=[...degree].map(([id,set])=>({id,neighbors:set.size})).filter(h=>reached.has(h.id))
  .sort((a,b)=>b.neighbors-a.neighbors||(a.id<b.id?-1:1)).slice(0,10)
 const start=page*240
 if(queue.length>240)limits.add('Up to 240 consumers are shown per page.')
 return {basis:'Static consumers only. Connectivity does not establish failure or severity.',execution:'not run',
  reached:queue.slice(start,start+240).map(r=>({...r,node:byId.get(r.id)})),total:queue.length,hubs,
  ...branch?{branchReruns:[...exactHits,...relatedHits].slice(0,256)}:{},roles:[...roles],features:affected,suites,plan,limits:[...limits]}
}

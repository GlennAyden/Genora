import {pageRelations} from './graph-pages.mjs'
import {graphEnvelope} from './graph-format.mjs'

// A local index serves code queries only. The room owns acceptance, history,
// test results and handoff. Never cache a decision-bearing scan as a baseline.
export function graphProjection(identity,index,scan){
 const report=scan.relationshipReview
 if(scan.flow?.observations||report?.unmatched?.length||report?.items?.some(r=>r.status!=='pending')||
    scan.tests?.some(t=>t.confirmedFeatureIds?.length))return
 const {nodes,edges,unresolved,limits,analysis,revision}=index
 if(!analysis)return
 const tests=(scan.tests||[]).map(t=>{
  const {path,caseIds,basis,featureIds,candidateIds,assertionsTruncated}=t
  const assertions=(t.assertions||[]).filter(x=>x.status).map(({source,symbol,status,basis,assertionLine})=>({source,symbol,status,basis,assertionLine}))
  return {path,caseIds,basis,featureIds,candidateIds,assertionsTruncated,assertionLimit:!!t.assertionLimit,assertions}
 })
 const relationships=[]
 for(const row of scan.relationships||[]){
  const proposals=(row.proposals||[]).filter(p=>p.journey).map(({featureId,journey})=>{
   const {journeys,data,reason,alternative}=journey
   return {featureId,journey:{journeys,data,reason,alternative}}
  })
  if(proposals.length)relationships.push({id:row.id,proposals})
 }
 const impact={tests,relationships,relationshipReview:{items:(report?.items||[]).map(({featureId,id,status})=>({featureId,id,status}))},
  flow:{nodes:(scan.flow?.nodes||[]).map(({id,label})=>({id,label}))},
  syntax:{unresolved:{length:scan.syntax?.unresolved?.length||0}}}
 return graphEnvelope(identity,revision,analysis,{catalog:{nodes,limits,analysis},relations:pageRelations(edges,unresolved),impact})
}

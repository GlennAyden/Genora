import {regressionPlan} from './regression-plan.mjs'

// A feature route supplies a filtered list of candidates, not the project
// readiness verdict. Recompute from those cases only, without a second graph.
export function scopedRetests(m,filter){
 const scoped=filter?.testImpact
 if(!scoped)return scoped
 const ids=new Set([filter.id,...Object.values(filter.scope||{}).flat()])
 const items=(scoped.items||[]).filter(x=>ids.has(x.caseId))
 if(filter.kind==='screen'||!m.schemaVersion||!items.length)return {items}
 const content=m.content,registry=content.registry||{}
 const chains=(content.testing?.impact?.chains||[]).filter(c=>ids.has(c.rootId)&&ids.has(c.id)&&
  c.steps.every(edge=>ids.has(edge.from)&&ids.has(edge.to)))
 const report={items,chains,ids:[filter.id,...items.map(x=>x.caseId)],featureIds:[filter.id],
  limits:['Feature scope covers mapped retest candidates only. Review the project queue for shared dependencies.']}
 report.regression=regressionPlan(m,registry,report,{contracts:null})
 return report
}

export function retestQueue(impact,cases){
 const index=new Map((impact?.items||[]).map(item=>[item.caseId,item]))
 const queue=[]
 for(const row of impact?.regression?.cases||[]){
  if(index.has(row.caseId)||cases.has(row.caseId))queue.push({...index.get(row.caseId),...row})
  index.delete(row.caseId)
 }
 return queue.concat([...index.values()])
}

export function directedPaths(impact,query=''){
 const term=query.trim().toLowerCase()
 return (impact?.chains||[]).filter(c=>c.steps?.length&&(!term||
  c.rootId.toLowerCase().includes(term)||c.steps.some(x=>x.to.toLowerCase().includes(term))))
}

export function scopedDiff(m,impact){
 const {previous,delta}=m.content?.registry||{}
 if(!previous||delta?.newProject)return []
 const touched=new Set([...(impact?.ids||[]),...(impact?.featureIds||[])])
 return (delta?.semantic||[]).filter(x=>touched.has(x.id))
}

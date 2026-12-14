import {caption,featuresOf,groupBy,records} from './product-data.mjs'
import {distinct} from './feature-model.mjs'

const gaps=['missing','unverified','verified','unmapped']
const fields=['q','feature','role','gap','id','orphans']
export function readRequirements(params){
 const state=Object.fromEntries(fields.map(key=>[key,params.get('rq_'+key)||'']))
 if(!gaps.includes(state.gap))state.gap=''
 return state
}
export function requirementsURL(state={},parent){
 const params=new URLSearchParams({view:'Requirements'})
 for(const key of fields)if(state[key])params.set('rq_'+key,state[key])
 if(parent?.view==='Product')params.set('product_from',parent.query)
 return '?'+params
}

const searchable=(...xs)=>xs.flat(Infinity).filter(Boolean).join(' ').toLowerCase()
const names=items=>items.map(x=>[x.id,caption(x)])
const byId=items=>[...records(items).values()]

// Reuse evaluated rows. Raw runs are only used to resolve the evidence attached to
// that exact run. A historical pass or a test of the same feature cannot verify an AC.
export function requirementsModel(m){
 const content=m.content||{},features=records(featuresOf(m)),roles=records(m.roles)
 const requirements=records(m.requirements),criteria=records(m.criteria),runs=records(m.runs)
 const verifiedIds=new Set(content.verifiedCriteria||[])
 const results=groupBy(content.environmentResults,'caseId')
 const findings=content.findings||m.findings||[]
 const regressions=groupBy(findings,'regressionCaseId'),targets=groupBy(findings,'targetId')
 const casesByCriterion=new Map(),unlinkedCases=[]
 for(const test of m.cases||[]){
  const ids=distinct(test.criterionIds||[]).filter(id=>criteria.has(id))
  const current=(results.get(test.id)||[]).map(result=>{
   const run=runs.get(result.runId)
   return {...result,evidence:run&&run.caseId===test.id?(run.evidenceIds||[]):[]}
  })
  const issues=byId([...(regressions.get(test.id)||[]),...(targets.get(test.id)||[])])
  const index=searchable(test.id,caption(test),current.map(x=>[x.runId,x.evidence,x.platformId,x.environment]),names(issues))
  const entry={test,current,issues,index,status:content.testing?.caseInfo?.[test.id]?.status}
  if(!ids.length)unlinkedCases.push(entry)
  for(const id of ids){
   if(!casesByCriterion.has(id))casesByCriterion.set(id,[])
   casesByCriterion.get(id).push(entry)
  }
 }
 const allCriteria=[...criteria.values()].map(ac=>{
  const tests=casesByCriterion.get(ac.id)||[],issues=targets.get(ac.id)||[]
  return {...ac,tests,issues,verified:verifiedIds.has(ac.id),
   index:searchable(ac.id,ac.text,ac.name,names(issues),tests.map(test=>test.index))}
 })
 const byReq=groupBy(allCriteria,'requirementId')
 const orphanCriteria=allCriteria.filter(ac=>!requirements.has(ac.requirementId))
 const rows=[...requirements.values()].map(req=>{
  const feature=features.get(req.featureId),items=byReq.get(req.id)||[]
  const roleIds=distinct([...(feature?.roleIds||[]),...(req.roleIds||[])])
  const issues=targets.get(req.id)||[]
  return {req,feature,roleIds,items,issues,
   index:searchable(req.id,req.name,req.text,req.featureId,caption(feature),feature?.rules,roleIds,
    roleIds.map(id=>caption(roles.get(id))),names(issues))}
 })
 const verified=allCriteria.filter(ac=>ac.verified).length
 return {features,roles,rows,orphanCriteria,unlinkedCases,
  total:rows.length,totalCriteria:allCriteria.length,verified,unverified:allCriteria.length-verified,
  withoutCriteria:rows.filter(row=>!row.items.length).length,
  unmapped:rows.filter(row=>!row.feature).length+orphanCriteria.length+unlinkedCases.length}
}

// Keep mixed requirements in both criterion filters, but show only matching criteria.
// Never attach unowned records to whichever feature is currently selected.
export function selectRequirements(data,{feature,role,gap,q}={}){
 const term=q?.trim().toLowerCase()
 const matches=x=>!term||x.index.includes(term)
 const criterionFilter=gap==='verified'||gap==='unverified'
 const eligible=ac=>!criterionFilter||ac.verified===(gap==='verified')
 const groups=new Map()
 let total=0,criteria=0
 for(const row of data.rows){
  if(feature&&feature!==row.feature?.id||role&&!row.roleIds.includes(role))continue
  if(gap==='missing'&&row.items.length||gap==='unmapped'&&row.feature)continue
  const full=matches(row)
  const items=row.items.filter(ac=>eligible(ac)&&(full||matches(ac)))
  if(!items.length&&(criterionFilter||!full))continue
  const id=row.feature?.id||null
  if(!groups.has(id))groups.set(id,[])
  groups.get(id).push({...row,visible:items})
  total++
  criteria+=items.length
 }
 const includeOrphans=!feature&&!role&&gap!=='missing'
 const orphanCriteria=includeOrphans?data.orphanCriteria.filter(ac=>eligible(ac)&&matches(ac)):[]
 const unlinkedCases=includeOrphans&&!criterionFilter?data.unlinkedCases.filter(matches):[]
 return {groups,total,criteria:criteria+orphanCriteria.length,orphanCriteria,unlinkedCases}
}

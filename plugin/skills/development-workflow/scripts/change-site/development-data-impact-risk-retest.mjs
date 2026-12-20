import {rows,list,safeText,uniqueIndex,groupIds} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref,targetFor} from './development-data-context.mjs'
import {caseIntent} from './development-data-task-links.mjs'
import {shareable} from './development-data-discovery-sources.mjs'
import {validationIntent} from './development-data-requirements-checks.mjs'

const usable=row=>row&&row.shared!==false&&row.private!==true&&row.canReadEvidence!==false
const gap=(code,reason,refs=[])=>({code,reason,refs})
const strings=values=>[...new Set(values.map(shareable).filter(Boolean))]
const keyOf=t=>JSON.stringify([t.platformId??null,t.device??null,t.environment??null,t.build??null])
const includes=(target,t)=>['platformId','device','environment','build'].every(k=>target[k]==null||target[k]===t?.[k])

function findingRecords(ctx,map,config,plan,road,proofs,gaps){
 const group=ctx.groups.get(map.work.id)
 const requested=cleanIds(group.findingIds,group.scope?.findings,plan.findingIds,
  rows(plan.regression?.risks).map(r=>r.findingId),rows(plan.regression?.cases).flatMap(r=>list(r.findingIds)))
 const all=uniqueIndex(ctx.input.content?.findings??ctx.input.findings)
 const quality=uniqueIndex(ctx.workspace.quality.findings),tasks=uniqueIndex(road.tasks)
 const projected=[]
 for(const id of requested){
  const f=all.get(id),item=quality.get(id)
  if(!usable(f)||!item){
   gaps.push(gap('finding-source','A referenced finding is unavailable or restricted.'))
   continue
  }
  const evidence=new Set(cleanIds(item.evidenceIds))
  const caseIds=cleanIds([item.regressionCaseId,f.caseId],f.caseIds,
   rows(plan.regression?.risks).filter(r=>r.findingId===id).map(r=>r.caseId),
   rows(plan.regression?.cases).filter(r=>list(r.findingIds).includes(id)).map(r=>r.caseId))
  const recorded=proofs.filter(p=>evidence.has(p.ref.id)&&(!item.platformId||p.target?.platformId===item.platformId)&&
   (!item.device||p.target?.device===item.device)&&(!caseIds.length||caseIds.includes(p.caseId)))
  const limits=[]
  if(!recorded.length||recorded.length<evidence.size)
   limits.push(gap('finding-evidence','Some finding evidence is unavailable for the recorded scope.',[ref('finding',id)]))
  const taskIds=cleanIds([f.fixTaskId],f.taskIds).filter(k=>tasks.has(k))
  projected.push({id,title:shareable(item.name)||id,source:ref('finding',id),assessment:'Finding',
   state:safeText(item.state),severity:safeText(item.severity),summary:shareable(item.reason),
   observed:shareable(f.observed),expected:shareable(f.expected),repair:shareable(item.fix),
   fix:taskIds.includes(f.fixTaskId)?ref('task',f.fixTaskId):null,caseIds,taskIds,proofs:recorded,
   platformId:safeText(item.platformId),limits,destination:intent('Quality',{tab:'Retest',item:id},'workspace')})
  gaps.push(...limits)
 }
 if(map.example&&config.finding){
  const f=config.finding
  projected.push({...f,source:ref('demo',f.id),assessment:'Finding',severity:null,fix:null,
   limits:[gap('simulation','Illustration only. A correction is not a passing retest.')],proofs:[],destination:null})
 }
 return projected
}

function latestProof(proofs,runs,caseId,target){
 const history=runs.filter(r=>r.caseId===caseId&&includes(target,r))
 if(!history.length||!history[0].at)return null
 const row=history[0]
 if(history.slice(1).some(r=>!r.at||Date.parse(r.at)===Date.parse(row.at)))return null
 const linked=proofs.filter(p=>p.runId===row.id&&p.caseId===caseId&&includes(target,p.target))
 return linked.length===1?linked[0]:null
}

// Select cases once, then fan out only to declared targets and environments.
// An unscoped reason does not add a duplicate row beside exact target records.
export function riskRetest(ctx,map,config,road,risks,proofs,gaps){
 const work=map.work,group=ctx.groups.get(work.id)
 const plan=group.testImpact||{}
 const regression=plan.regression||{}
 const cases=uniqueIndex(ctx.input.cases),quality=ctx.workspace.quality
 const runs=uniqueIndex(ctx.input.runs),artifacts=uniqueIndex(ctx.input.evidence)
 const allowed=ctx.options.canReadEvidence!==false&&ctx.input.content?.development?.canReadEvidence!==false
 const permitted=allowed?proofs.filter(p=>usable(runs.get(p.runId))&&usable(artifacts.get(p.ref.id))&&usable(cases.get(p.caseId))):[]
 const findings=allowed?findingRecords(ctx,map,config,plan,road,permitted,gaps):[]
 if(!allowed)gaps.push(gap('restricted','Evidence access is restricted.'))
 const requests=new Map()
 function request(id){
  if(!safeText(id))return null
  if(!requests.has(id))requests.set(id,{reasons:[],risks:[],findings:[],targets:[]})
  return requests.get(id)
 }
 for(const r of risks)for(const id of r.caseIds){
  const entry=request(id)
  entry.risks.push(r)
  entry.reasons.push(r.reason??r.summary)
 }
 for(const item of [...rows(plan.items),...rows(regression.cases)]){
  if(!usable(item))continue
  const entry=request(item.caseId)
  if(!entry)continue
  entry.reasons.push(item.reason,...list(item.reasons))
  entry.targets.push(...rows(item.targets).filter(t=>t.required!==false))
  if(item.platformId)entry.targets.push(item)
 }
 for(const f of findings)for(const id of f.caseIds){
  const entry=request(id)
  entry.findings.push(f)
 }
 const tasks=groupIds(road.tasks,t=>t.caseIds)
 const retest=[]
 for(const [caseId,entry] of requests){
  const known=usable(cases.get(caseId))
  const manual=map.example?config.manual.find(row=>row.caseId===caseId):null
  if(!known&&!manual){
   gaps.push(gap('case-missing','A requested test case is unavailable or ambiguous.'))
   continue
  }
  const declared=quality.results.filter(r=>r.required&&r.caseId===caseId)
  const seeds=[...entry.targets,...declared]
  if(!seeds.length)seeds.push(...rows(cases.get(caseId)?.targets))
  if(!seeds.length&&manual)seeds.push(manual)
  if(!seeds.length)seeds.push(...entry.findings.filter(f=>f.platformId))
  if(!seeds.length)seeds.push({})
  const unique=new Map()
  for(const t of seeds){
   const platformId=safeText(t.platformId)
   const platform=targetFor(ctx.targets,platformId)
   if(platformId&&!platform)gaps.push(gap('target-missing','A target cannot be resolved.',[ref('case',caseId)]))
   const target={...platform,platformId,device:safeText(t.device),environment:safeText(t.environment),build:safeText(t.build)}
   unique.set(keyOf(target),target)
  }
  const scopes=[...unique.values()]
  for(const target of scopes){
   if(scopes.some(other=>other!==target&&includes(target,other)))continue
   const findingIds=entry.findings.filter(f=>!f.platformId||f.platformId===target.platformId).map(f=>f.id)
   const taskIds=cleanIds(tasks.get(caseId),entry.risks.flatMap(r=>r.taskIds),
    entry.findings.filter(f=>findingIds.includes(f.id)).flatMap(f=>f.taskIds))
   const mapped=!target.platformId||ctx.targets.has(target.platformId)
   const last=mapped&&known?latestProof(permitted,quality.runs,caseId,target):null
   if(!last||last.validity!=='current')
    gaps.push(gap('retest-evidence','Current evidence is missing for a requested check.',[ref('case',caseId)]))
   const criteria=cleanIds(cases.get(caseId)?.criterionIds)
   retest.push({caseId,target,title:shareable(cases.get(caseId)?.name)||manual?.title||caseId,
    reason:strings([...entry.reasons,...findingIds.map(id=>'Regression for '+id)]),
    riskIds:cleanIds(entry.risks.map(r=>r.id)),findingIds,last,taskIds,
    destination:allowed&&known&&mapped?caseIntent(caseId,target.platformId,target.environment):null,
    validation:known&&mapped?validationIntent(work.id,criteria.length===1?criteria[0]:null,target.platformId):null})
  }
 }
 for(const row of rows(regression.gaps)){
  const code=safeText(row.code)
  if(code)gaps.push(gap(code,'The regression plan records a coverage limitation.',
   cleanIds([row.caseId]).filter(id=>cases.has(id)).map(id=>ref('case',id))))
 }
 return {findings,retest}
}

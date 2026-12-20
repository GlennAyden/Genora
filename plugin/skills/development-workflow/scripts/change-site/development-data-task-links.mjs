import {taskTrace} from './task-trace.mjs'
import {list,rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref,targetFor} from './development-data-context.mjs'

const sources={
 endpoints:['endpoint','Architecture','Full-stack'],entities:['entity','Architecture','Full-stack'],
 services:['service','Architecture','Full-stack'],implementations:['implementation','Architecture','Full-stack'],
 modules:['module','Architecture','Full-stack'],components:['component','Architecture','Full-stack'],
 screens:['screen','Design','Screens'],features:['feature','Features'],
 criteria:['criterion','Product','Requirements'],requirements:['requirement','Product','Requirements'],
 cases:['case','Quality','Cases & evidence'],docs:['document','Knowledge','Library']
}
export function caseIntent(id,platformId,environment){
 return intent('Quality',{tab:'Cases & evidence',item:id,target:platformId,environment},'workspace')
}

function caseDestination(ctx,task,test,reproduction){
 const explicit=reproduction?.caseId===test.id?reproduction.platformId:null
 const platforms=new Set(task.targets.map(t=>t.platformId))
 const declared=rows(test.targets)
 const matrix=declared.length?declared:ctx.workspace.quality.results.filter(r=>r.caseId===test.id&&r.required)
 const matches=matrix.filter(r=>{
  const id=declared.length?r.targetId??r.platformId:r.platformId
  return id&&ctx.targets.has(id)&&(explicit?explicit===id:!platforms.size||platforms.has(id))
 })
 const ids=cleanIds(matches.map(r=>declared.length?r.targetId??r.platformId:r.platformId))
 const platform=ids.length===1?ids[0]:!matrix.length?explicit:null
 const environments=cleanIds(matches.map(r=>r.environment))
 const env=platform&&environments.length===1&&matches.every(r=>r.environment===environments[0])?environments[0]:null
 return caseIntent(test.id,platform,env)
}

export function reproduce(ctx,task,source){
 const r=source.reproduction
 if(!r||!task.caseIds.includes(r.caseId))return null
 const test=uniqueIndex(ctx.input.cases).get(r.caseId)
 const target=targetFor(ctx.targets,r.platformId)
 if(!test||r.platformId!=null&&(!target||!safeText(r.platformId)))return null
 if(r.criterionId!=null&&(!task.criterionIds.includes(r.criterionId)||
  !list(test.criterionIds).includes(r.criterionId)||!uniqueIndex(ctx.input.criteria).has(r.criterionId)))return null
 return {caseId:test.id,label:safeText(r.label)||safeText(test.name)||test.id,criterionId:r.criterionId??null,
  platformId:target?.platformId??null,target:target?.name??null,instructions:safeText(r.instructions),
  destination:caseDestination(ctx,task,test,r)}
}

// Trace only the requested task. Classic URLs never leave this adapter. A
// record ID shared by different kinds cannot be used as a unique destination.
export function taskLinks(ctx,task,source,reproduction,issues){
 const records=new Map(),model={tasks:[source]}
 for(const [key,type] of Object.entries(sources)){
  model[key]=rows(key==='features'?ctx.input.content?.features??ctx.input.features:ctx.input[key])
  for(const row of model[key]){
   if(!safeText(row.id))continue
   records.set(row.id,records.has(row.id)?null:{type,row})
  }
 }
 const trace=taskTrace(model).byTask.get(task.id)||[]
 for(const node of rows(ctx.workspace.architecture.nodes)){
  if(!safeText(node.id)||records.has(node.id)||node.ambiguous)continue
  if(['function','code','file'].includes(node.kind))records.set(node.id,{type:[node.kind,'Architecture','Full-stack'],row:node})
 }
 const selected=cleanIds(source.relatedIds,task.caseIds,task.criterionIds,task.featureIds,
  source.functionIds,source.codeIds,source.endpointIds,source.entityIds,source.requirementIds,[source.docId],
  rows(source.steps).map(step=>step.sourceId??step.source?.id),trace.map(r=>r.id))
 const links=[]
 for(const id of selected){
  const record=records.get(id)
  if(!record){
   issues.push({code:'task-link',reason:'A related record is missing or ambiguous.',refs:[ref('record',id)]})
   continue
  }
  const {type:[kind,page,tab],row}=record
  const title=safeText(row.linkTitle)||safeText(row.name)||safeText(row.title)||safeText(row.label)||safeText(row.text)||id
  const endpoint=kind==='endpoint'&&safeText(row.method)&&safeText(row.path)&&/^\/[\w./:{}-]+$/.test(row.path)
  const summary=endpoint?row.method+' '+row.path:safeText(row.summary)
  const destination=kind==='case'?caseDestination(ctx,task,row,reproduction):
   intent(page,{tab,item:id},'workspace')
  links.push({kind,id,title,summary,destination})
 }
 return links
}

export function taskRelations(ctx,road,ids){
 const local=new Map(road.tasks.map(t=>[t.id,t]))
 return ids.map(id=>{
  const t=local.get(id),known=t||ctx.tasks.get(id)
  return {kind:'task',id,title:known?.title??null,status:known?.status??null,label:t?.label??known?.status??null,
   external:!t&&!!known,destination:t&&(road.scope.changeId||t.changeIds.length<=1)?t.destination:null}
 })
}

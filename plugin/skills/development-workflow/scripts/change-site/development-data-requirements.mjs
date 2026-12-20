import {availability,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref} from './development-data-context.mjs'
import {shareable} from './development-data-discovery-sources.mjs'
import {sharedRequest} from './development-data-request-source.mjs'
import {assessmentIndex,validationIntent} from './development-data-requirements-checks.mjs'
import {changePreview,requirementRules,traceRequirements} from './development-data-requirements-trace.mjs'

function empty(ctx,discovery){
 const {draft,request,reason,title,revision}=discovery
 const available=!!discovery.actions.requirements
 const state=available?'empty':discovery.state==='pending'?'pending':'unavailable'
 return {state,reason:reason||(available?'No recorded requirements are linked to this draft.':'Choose a valid development.'),
  revision,work:null,title,draft,request,active:null,features:[],roles:[],permissions:[],requirements:[],criteria:[],
  trace:[],decisions:[],rules:[],issues:[],canPreview:false,proposal:null,preview:null,previewReason:null,
  selection:{criterion:null,target:null},coverage:{total:null,passed:null,count:null,linkedCases:null,unmappedIds:[],assessments:[],unresolved:[]},
  scope:{included:[],excluded:[],deferred:[],decisions:[],summary:discovery.scope?.summary??null,targets:draft?.targets??[]},
  actions:{discovery:request?intent('discovery'):null,path:discovery.actions.path,handoff:null,roadmap:null,
   task:null,product:null,feature:null,validation:null},availability:{requirements:state,criteria:state,coverage:state}}
}

function requirementScope(ctx,group,work){
 const tasks=work.taskIds.map(id=>ctx.tasks.get(id)).filter(Boolean)
 const requirementIds=cleanIds(group.requirementIds,group.scope?.requirements)
 const criterionIds=cleanIds(group.criterionIds,group.scope?.criteria,tasks.flatMap(t=>t.criterionIds))
 const docs=new Set(work.source.map(r=>r.id))
 const direct=new Set(cleanIds(group.directIds))
 const {product}=ctx.workspace
 for(const r of product.requirements)if(direct.has(r.id)||docs.has(r.docId))requirementIds.push(r.id)
 for(const c of product.criteria)if(direct.has(c.id)||docs.has(c.docId))criterionIds.push(c.id)
 const req=new Set(requirementIds),ac=new Set(criterionIds)
 const raw=uniqueIndex(ctx.input.requirements)
 for(const id of req)for(const key of cleanIds(raw.get(id)?.criterionIds))ac.add(key)
 // A single referenced criterion can show its parent, but does not pull all
 // siblings into scope unless the requirement itself was selected.
 for(const item of product.criteria)if(req.has(item.requirementId)&&safeText(item.id))ac.add(item.id)
 const parent=new Set(req)
 for(const c of product.criteria)if(ac.has(c.id)&&safeText(c.requirementId))parent.add(c.requirementId)
 return {req:parent,ac,raw,known:req.size>0||ac.size>0||
  [group.requirementIds,group.criterionIds,group.scope?.requirements,group.scope?.criteria].some(Array.isArray)}
}

function selected(ctx,criteria,issues){
 const {criterion,target}=ctx.options
 if(criterion==null)return {criterion:null,target:null}
 const c=criteria.find(row=>row.id===criterion)
 const confirmed=c?.targets.filter(t=>!t.unavailable)??[]
 const id=target??(confirmed.length===1?confirmed[0].platformId:null)
 const match=confirmed.find(t=>t.platformId===id)
 if(!c||id!=null&&!match)issues.push({code:'selection',reason:'The requested criterion or target is outside this scope.',refs:[]})
 return {criterion:c?.id??null,target:match?.platformId??null}
}

export function requirementsData(ctx,discovery,road,proofs){
 const {work,request,active,title,revision,draft}=discovery
 if(!work)return empty(ctx,discovery)
 const group=ctx.groups.get(work.id)
 const {product,quality}=ctx.workspace
 const {req,ac,raw,known}=requirementScope(ctx,group,work)
 const issues=[],unresolved=[]
 const missing=(kind,id)=>unresolved.push(ref(kind,id))
 const reqIndex=uniqueIndex(product.requirements),acIndex=uniqueIndex(product.criteria),original=uniqueIndex(ctx.input.criteria)
 const featureIds=new Set(),roleIds=new Set(),requirements=[],criteria=[]
 const docs=uniqueIndex(ctx.input.docs)
 const origins=id=>id&&docs.has(id)&&sharedRequest(docs.get(id),ctx.project.id)?[ref('document',id)]:[]
 const featuresById=uniqueIndex(ctx.input.content?.features??ctx.input.features)
 for(const id of req){
  const row=reqIndex.get(id),source=raw.get(id)
  if(!row||!source||!sharedRequest(source,ctx.project.id)){missing('requirement',id);continue}
  const feature=row.linked?featuresById.get(row.featureId):null
  if(feature)featureIds.add(feature.id)
  else if(row.featureId)missing('feature',row.featureId)
  for(const key of row.roleIds)roleIds.add(key)
  requirements.push({id,title:shareable(row.name)||id,text:shareable(row.text),kind:safeText(source.kind),
   featureId:row.featureId,featureName:shareable(feature?.name??feature?.title),
   priority:Number.isFinite(row.priority)?String(row.priority):safeText(row.priority),
   roleIds:cleanIds(source.roleIds),targetIds:cleanIds(source.targetIds),
   featureRoleIds:cleanIds(feature?.roleIds),featureTargetIds:cleanIds(feature?.targetIds),
   criterionIds:row.criterionIds.filter(key=>ac.has(key)),origin:origins(row.docId),
   destination:intent('Product',{tab:'Requirements',item:id},'workspace')})
 }
 const assess=assessmentIndex(ctx,road,proofs,work,issues)
 const gaps=new Set(quality.coverage.unmappedCriteriaIds)
 const accepted=quality.summary.unmappedCriteria!=null
 for(const item of product.criteria){
  if(!ac.has(item.id))continue
  ac.delete(item.id)
  const id=item.id,source=original.get(id)
  if(!acIndex.has(id)||!source||!sharedRequest(source,ctx.project.id)){missing('criterion',id);continue}
  const linked=item.linked&&requirements.some(r=>r.id===item.requirementId)
  if(!linked)issues.push({code:'orphan',reason:'A criterion has no verified parent in this development.',refs:[ref('criterion',id)]})
  const details=assess(item,source,accepted&&gaps.has(id))
  criteria.push({id,text:shareable(item.text)||shareable(item.name),requirementId:item.requirementId,linked,
   expected:shareable(source.expected),measure:shareable(source.measure),given:shareable(source.given),when:shareable(source.when),
   origin:origins(item.docId),...details})
 }
 for(const id of ac)missing('criterion',id)
 if(unresolved.length)issues.push({code:'identity',reason:'Some records are missing or ambiguous in this scope.',refs:unresolved})
 if(!known)issues.push({code:'scope',reason:'This change has no recorded requirements scope.',refs:[]})
 const features=[...featureIds].map(id=>({id,name:shareable(featuresById.get(id).name)||id,
  destination:intent('Features',{item:id},'workspace')}))
 const roles=[...uniqueIndex(product.roles).values()].filter(r=>roleIds.has(r.id))
 const permissions=product.permissions.filter(p=>roles.some(r=>r.id===p.roleId))
 const rules=requirementRules(requirements,raw,roleIds,permissions)
 const trace=traceRequirements(ctx,discovery,group,requirements,criteria)
 const uncertain=!known||unresolved.some(r=>r.kind!=='feature')||issues.some(i=>i.code==='case-link')
 const complete=accepted&&!uncertain
 const unmappedIds=criteria.filter(c=>gaps.has(c.id)).map(c=>c.id)
 const cases=cleanIds(criteria.flatMap(c=>c.caseIds))
 const coverage={total:uncertain||!Array.isArray(ctx.input.criteria)?null:criteria.length,
  passed:complete?criteria.filter(c=>c.status==='Passed').length:null,linkedCases:complete?cases.length:null,
  count:complete?unmappedIds.length:null,unmappedIds,assessments:cases.map(id=>ref('case',id)),unresolved}
 const selection=selected(ctx,criteria,issues)
 const proposal=complete?changePreview(ctx,group,criteria,requirements):null
 const actions={path:discovery.actions.path,handoff:discovery.actions.handoff,roadmap:discovery.actions.roadmap,
  discovery:intent('discovery',{change:work.id,criterion:selection.criterion,target:selection.target}),
  task:discovery.actions.task,feature:features.length===1?features[0].destination:null,
  product:requirements.length===1?requirements[0].destination:null,
  validation:validationIntent(work.id,selection.criterion,selection.target)}
 const waiting=[product.availability.requirements,product.availability.criteria,quality.availability.acceptance].includes('pending')
 const state=waiting?'pending':issues.length||!complete?'partial':criteria.length||requirements.length?'ready':'empty'
 return {state,reason:issues[0]?.reason??null,work,request,active,title,revision,draft,requirements,criteria,
  roles,permissions,features,rules,coverage,...trace,actions,issues,selection,proposal,canPreview:!!proposal,preview:null,previewReason:null,
  availability:{requirements:product.availability.requirements==='pending'?'pending':availability(requirements),
   criteria:product.availability.criteria==='pending'?'pending':availability(criteria),
   coverage:complete?'ready':uncertain?'partial':quality.availability.acceptance}}
}

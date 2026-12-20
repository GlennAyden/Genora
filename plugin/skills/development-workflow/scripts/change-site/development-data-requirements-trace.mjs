import {rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {sharedRequest} from './development-data-request-source.mjs'
import {cleanIds,ref,targetFor} from './development-data-context.mjs'
import {refs} from './development-data-path-stages.mjs'
import {shareable} from './development-data-discovery-sources.mjs'

export function requirementRules(requirements,raw,roleIds,permissions){
 const rules=[]
 for(const r of requirements){
  const source=raw.get(r.id)
  if(r.text)rules.push({ref:ref('requirement',r.id),category:'functional',title:'Functional requirements',
   summary:r.text,roleIds:r.roleIds,action:null,condition:null,recovery:null})
  for(const row of rows(source.rules)){
   if(!safeText(row.category)||row.private===true||row.shared===false)continue
   rules.push({ref:row.id&&safeText(row.id)?ref('rule',row.id):ref('requirement',r.id),
    category:row.category,title:shareable(row.title),summary:shareable(row.summary),
    roleIds:cleanIds(row.roleIds).filter(k=>roleIds.has(k)),action:shareable(row.action),
    condition:shareable(row.condition),recovery:shareable(row.recovery)})
  }
 }
 for(const row of permissions){
  if(rules.some(r=>r.category==='access'&&r.action===row.action&&r.roleIds.includes(row.roleId)))continue
  rules.push({ref:row.id?ref('permission',row.id):ref('role',row.roleId),category:'access',title:'Roles & permissions',
   roleIds:[row.roleId],action:row.action,condition:row.reason,summary:row.action,recovery:null,allowed:row.allowed})
 }
 return rules
}

export function traceRequirements(ctx,discovery,group,requirements,criteria){
 const scope=group.requirementScope||{}
 const req=new Set(requirements.map(r=>r.id)),ac=new Set(criteria.map(c=>c.id))
 const related=new Map()
 for(const c of criteria){
  for(const id of c.caseIds)related.set(id,ref('case',id))
  for(const id of c.taskIds)related.set(id,ref('task',id))
 }
 const screens=uniqueIndex(ctx.input.screens)
 for(const id of cleanIds(group.scope?.screens,group.screenIds))if(screens.has(id))related.set(id,ref('screen',id))
 const chosen=new Set(cleanIds(group.decisionIds,scope.decisionIds,discovery.decisions.map(r=>r.id)))
 const decisions=[],trace=[]
 const original=uniqueIndex(ctx.input.decisions)
 for(const [id,d] of uniqueIndex(ctx.workspace.product.decisions)){
  if(!original.has(id)||!sharedRequest(original.get(id),ctx.project.id))continue
  const ids=cleanIds(d.affectedIds)
  if(!safeText(id)||!chosen.has(id)&&!ids.some(k=>req.has(k)||ac.has(k)))continue
  const decision=ref('decision',id)
  const reason=shareable(d.reason)||shareable(d.rationale)
  decisions.push({...decision,title:shareable(d.name),reason,status:d.status})
  trace.push({decision,reason,requirements:ids.filter(k=>req.has(k)),criteria:ids.filter(k=>ac.has(k)),
   related:ids.map(k=>related.get(k)).filter(Boolean),state:reason?d.status||'Recorded':'Needs review'})
 }
 const included=refs([...requirements.map(r=>ref('requirement',r.id)),...rows(scope.included)])
 return {trace,decisions,scope:{included,excluded:refs(scope.excluded),deferred:refs(scope.deferred),
  decisions:trace.map(t=>t.decision),summary:shareable(scope.summary)||discovery.scope?.summary||null,
  targets:discovery.scope?.targets??[]}}
}

// The proposed change is data from the isolated example, never a mutation
// or a second assessment of the approved criteria.
export function changePreview(ctx,group,criteria,requirements){
 const proposal=group.requirementScope?.preview
 if(!proposal||ctx.snapshot.mode!=='demo'||ctx.input.id!=='development-demo'||ctx.snapshot.offline||
  ctx.options.readOnly||ctx.options.canEdit===false||ctx.input.readOnly||!ctx.snapshot.revision)return null
 const selected=new Set(cleanIds(proposal.criterionIds))
 const req=new Set(cleanIds(proposal.requirementIds))
 const affected=criteria.filter(c=>selected.has(c.id)||req.has(c.requirementId))
 if(!affected.length)return null
 const deferred=new Set(affected)
 return {affected:refs([...requirements.filter(r=>req.has(r.id)).map(r=>ref('requirement',r.id)),
  ...affected.map(c=>ref('criterion',c.id))]),
  unchanged:criteria.filter(c=>!deferred.has(c)).map(c=>ref('criterion',c.id)),
  recheck:refs(affected.flatMap(c=>[...c.taskIds.map(id=>ref('task',id)),...c.caseIds.map(id=>ref('case',id)),
   ...c.proofs.map(p=>p.ref)])),
  targets:cleanIds(proposal.targetIds).map(id=>targetFor(ctx.targets,id)).filter(Boolean),reason:shareable(proposal.reason)}
}

export function selectRequirements(page,{action,baseRevision}={}){
 const stale=baseRevision!=null&&baseRevision!==page.revision
 return {...page,preview:!stale&&action==='preview'&&page.canPreview?page.proposal:null,
  previewReason:stale?'The requirements changed. Review the current revision.':null}
}

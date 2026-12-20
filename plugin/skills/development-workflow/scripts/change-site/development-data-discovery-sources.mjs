import {list,rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref,targetFor} from './development-data-context.mjs'
import {operationReturn,sharedRequest} from './development-data-request-source.mjs'
import {selectNewDevelopment} from './development-data-new-development.mjs'
import {refs} from './development-data-path-stages.mjs'

// These are local route identifiers, never instructions to open a remote system.
export function operationDiscovery(model,{workspace,kind,id}={}){
 if(!model||!['incident','control'].includes(kind)||!cleanIds([id]).length||
  id.length>256||/[\u0000-\u001f]/.test(id))return null
 const collection=kind==='incident'?'incidents':'controls'
 const row=uniqueIndex(model[collection]).get(id)
 if(!row||!sharedRequest(row,model.id))return null
 const unique=uniqueIndex([...rows(model.incidents),...rows(model.controls),...rows(model.monitors)])
 if(!unique.has(id))return null
 if(workspace){
  const revision=model.content?.revision??model.content?.registry?.revision
  if(model.id&&workspace.project?.id!==model.id||revision&&workspace.project?.revision!==revision||
   !uniqueIndex(workspace.operations?.[collection]).has(id))return null
 }
 return {originKind:kind,originId:id}
}

export function operationContext(ctx,requests){
 const {originKind:kind,originId:id}=ctx.options
 if(!operationDiscovery(ctx.input,{workspace:ctx.workspace,kind,id}))return null
 const source=uniqueIndex(ctx.workspace.operations[kind==='incident'?'incidents':'controls']).get(id)
 const target=targetFor(ctx.targets,source.platformId)
 const back=operationReturn(kind,id,source)
 const scope={area:'Operations',ref:ref(kind,id),returnTo:back,related:[],
  target:{...target,platformId:source.platformId??null,build:source.build??null,
   environment:source.environmentId??null,revision:source.revision??null}}
 const matching=requests.entries.filter(e=>e.origin.area==='Operations'&&e.origin.ref?.kind===kind&&e.origin.ref.id===id)
 const match=matching.length===1?matching[0]:null
 const request=match&&!match.origin.missing&&['audit','investigation'].includes(match.request.intent)&&
  ['platformId','build','revision'].every(k=>!source[k]||!match.origin.target?.[k]||source[k]===match.origin.target[k])?
   selectNewDevelopment(requests,{requestId:match.request.id}):null
 return {source,scope,request,ambiguous:!!matching.length&&!request}
}

export function requestRecord(ctx,id){
 const d=ctx.input.content?.development
 const found=rows(d?.requests??[d?.request]).filter(row=>(row.id??null)===id&&sharedRequest(row,ctx.project.id))
 return found.length===1?found[0]:null
}

const contact=/(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:\+?\d[ .()-]?){10,16}\b)/i
export function shareable(value){
 return safeText(value)&&!contact.test(value)?value:null
}

export function changeSources(ctx,work,group,origin,issues){
 const docs=uniqueIndex(ctx.input.docs)
 const declared=new Set(work?.source.map(r=>r.id))
 const proposal=rows(group?.parts).filter(p=>declared.has(p.docId)&&p.section==='proposal')
 const sources=[]
 for(const id of declared){
  const doc=docs.get(id)
  if(!doc||!sharedRequest(doc,ctx.project.id)){
   issues.push({code:'document',refs:[],reason:'A source document is unavailable.'})
   continue
  }
  const section=safeText(proposal.find(p=>p.docId===id)?.anchor)
  sources.push({...ref('document',id),title:shareable(doc.title)||id,section,
   destination:intent('Knowledge',{tab:'Library',item:id,section},'workspace')})
 }
 for(const id of work?.eventIds??[]){
  const event=ctx.events.get(id)
  if(event&&sharedRequest(event,ctx.project.id))sources.push({...ref('event',id),
   title:shareable(event.name)||id,destination:intent('change-history',{change:work.id})})
 }
 if(origin?.ref&&!sources.some(r=>r.id===origin.ref.id&&r.kind===origin.ref.kind))
  sources.push({...origin.ref,title:origin.ref.id,destination:origin.missing?null:origin.returnTo})
 return sources
}

export function discoveryRecords(ctx,work,path,raw,issues){
 const product=ctx.workspace.product
 function linked(records,kind,ids){
  const index=uniqueIndex(records),requested=new Set(ids)
  const originals=uniqueIndex(ctx.input[kind==='decision'?'decisions':'constraints'])
  if(work)for(const entry of index.values())if(list(entry.affectedIds).includes(work.id))requested.add(entry.id)
  const selected=[]
  for(const id of requested){
   const item=index.get(id)
   const original=originals.get(id)
   if(!item||!safeText(id)||!original||!sharedRequest(original,ctx.project.id)){
    issues.push({code:kind,refs:[],reason:'A referenced '+kind+' is unavailable.'})
    continue
   }
   selected.push({...ref(kind,id),title:shareable(item.name)||id,status:shareable(item.status),
    key:shareable(item.key),value:shareable(item.value),reason:shareable(item.reason??item.rationale),
    supersedes:safeText(item.supersedes)})
  }
  return selected
 }
 const decisionIds=cleanIds(raw.decisionIds,work?path.scope?.decisionIds:null,
  rows(raw.questions).map(q=>q.decisionId??q.decision?.id))
 const decisions=linked(product.decisions,'decision',decisionIds)
 const limits=linked(product.constraints,'constraint',cleanIds(raw.constraintIds,raw.scope?.constraintIds,
  refs(raw.scope?.limits).filter(l=>l.kind==='constraint').map(l=>l.id)))
 const choices=new Map()
 const accepted=decisions.filter(d=>['accepted','approved','disetujui'].includes(d.status?.toLowerCase()))
 const replaced=new Set(accepted.map(d=>d.supersedes).filter(Boolean))
 for(const d of accepted){
  if(!d.key||d.value==null||replaced.has(d.id))continue
  const prior=choices.get(d.key)
  if(prior&&prior.value!==d.value)issues.push({code:'decision-conflict',
   reason:'Recorded decisions disagree. Review their sources before adopting either answer.',
   refs:[ref('decision',prior.id),ref('decision',d.id)]})
  else choices.set(d.key,d)
 }
 return {decisions,limits}
}

import {availability,list,rows,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'
import {intent,ref,targetFor} from './development-data-context.mjs'
import {demoRequests} from './development-data-request-demo.mjs'

const labels=items=>list(items).map(safeText).filter(Boolean)
const identity=value=>safeText(value)&&/^[\p{L}\p{N}._-]{1,160}$/u.test(value)?value:null
const safeRef=value=>identity(value?.kind)&&identity(value?.id)?ref(value.kind,value.id):null
const references=items=>rows(items).map(safeRef).filter(Boolean)
const allowed=new Set(['new','follow-up','clarification','discussion','investigation','audit'])
const opsSections={incident:['Incidents','Investigation'],control:['Security','Checks'],monitor:['Monitoring','Services']}

export function operationReturn(kind,id,record,section){
 const route=Object.hasOwn(opsSections,kind)?opsSections[kind]:null
 if(!route||!safeText(id))return null
 const area=safeText(record?.area)?.toLowerCase()
 const selected=kind!=='control'?route[1]:area==='access'?'Access control':area==='privacy'?'Privacy':
  ['Privacy','Access control'].includes(section)?section:route[1]
 return intent('Operations',{tab:route[0],section:selected,item:id},'workspace')
}

function requestOrigin(raw,ctx,lookups){
 const source=raw.origin??{}
 const reference=safeRef(source.ref??raw.source)
 const area=source.area==='Operations'?'Operations':safeText(source.area)||'AI tool'
 const target=source.target
 const platformId=identity(target?.platformId)
 const platform=targetFor(ctx.targets,platformId)
 const targetId=identity(target?.targetId)??platformId
 const scope=target?{targetId,platformId,name:platform?.name??safeText(target.name),
  device:safeText(target.device),environment:safeText(target.environment),build:safeText(target.build),revision:identity(target.revision)}:null
 let returnTo=intent('all-developments'),missing=!!target?.platformId&&!platform
 if(area==='Operations'){
  const record=lookups.get(reference?.kind)?.get(reference?.id)
  const route=reference&&operationReturn(reference.kind,reference.id,record,source.section)
  const valid=route&&(record||ctx.demo)&&(!record?.platformId||!platformId||record.platformId===platformId)
  if(valid)returnTo=route
  else{
   missing=true
   returnTo=intent('Operations',{},'workspace')
  }
 }
 return {area,ref:reference,related:references(source.related),target:scope,returnTo,missing}
}

function draftData(raw,ctx,changeId,baseRevision){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const targets=new Map()
 const targetIds=[...labels(raw.targetIds),...rows(raw.targets).map(t=>t.platformId??t.targetId)]
 for(const id of targetIds){
  const entry=targetFor(ctx.targets,id)
  if(entry)targets.set(id,entry)
 }
 return {draftId:identity(raw.draftId),changeId,baseRevision,title:safeText(raw.title),kind:safeText(raw.kind),
  goal:safeText(raw.goal),scope:labels(raw.scope),excluded:labels(raw.excluded),assumptions:labels(raw.assumptions),
  targets:[...targets.values()],reasons:labels(raw.reasons),proposedStages:labels(raw.proposedStages),
  proposedTasks:labels(raw.proposedTasks),incompleteTargets:targetIds.some(id=>!targets.has(id))}
}

function proposal(raw,ctx,lookups,byWork){
 const id=identity(raw.id),origin=requestOrigin(raw,ctx,lookups)
 const kind=allowed.has(raw.intent)?raw.intent:null
 const request={id,label:safeText(raw.label)||safeText(raw.draft?.title)||id||'Request without an ID',
  detail:safeText(raw.detail),summary:safeText(raw.summary),intent:kind,receivedAt:validDate(raw.receivedAt),source:origin.ref}
 const draftId=raw.draft?.changeId??raw.changeId
 const baseRevision=safeText(raw.draft?.baseRevision??raw.baseRevision??raw.revision)??ctx.snapshot.revision
 const candidates=new Map()
 let unresolved=false
 for(const row of rows(raw.matches)){
  const work=ctx.work.get(row.workId)
  if(!work||work.conflict){unresolved=true;continue}
  const match={workId:work.id,title:work.title,reason:safeText(row.reason),refs:references(row.refs),
   confirmed:row.confirmed===true,destination:work.destination}
  if(candidates.has(work.id)&&candidates.get(work.id).confirmed!==match.confirmed)unresolved=true
  candidates.set(work.id,match)
 }
 const matches=[...candidates.values()]
 const confirmed=matches.filter(m=>m.confirmed)
 const link=kind==='follow-up'&&confirmed.length===1&&!unresolved?confirmed[0]:null
 const work=ctx.work.get(link?.workId)
 const conflict=!!(draftId&&draftId!==work?.id||unresolved||work&&['other','completed','cancelled'].includes(work.bucket))
 const draft=['discussion',null].includes(kind)||conflict||!link&&matches.length?null:draftData(raw.draft,ctx,work?.id??null,baseRevision)
 const restricted=kind==='audit'||kind==='investigation'
 if(draft&&restricted)draft.proposedTasks=[]
 const state=conflict?'conflict':!kind?'clarification':kind==='discussion'?'discussion':
  !link&&matches.length?'ambiguous':kind==='follow-up'&&!link?'clarification':kind
 const decision={state,question:safeText(raw.question),options:labels(raw.options),affected:references(raw.affected)}
 const variants={}
 if(ctx.demo&&draft&&!restricted){
  if(raw.correction)variants.corrected=draftData({...raw.draft,...raw.correction},ctx,work?.id??null,baseRevision)
  for(const answer of ['private','shared']){
   const proposal=raw.answers?.[answer]
   if(proposal)variants[answer]=draftData({...raw.draft,...proposal},ctx,null,baseRevision)
  }
 }
 const changes={added:references(raw.correction?.added),removed:references(raw.correction?.removed),
  recheck:references(raw.correction?.recheck),revisit:labels(raw.correction?.revisit)}
 return {origin,request,draft,decision,matches,baseRevision,variants,changes,
  continuation:work?byWork.get(work.id)?.next??null:null,readonly:raw.readOnly===true}
}

export const sharedRequest=(row,projectId)=>(!row.projectId||row.projectId===projectId)&&row.shared!==false&&row.private!==true

// Only an explicit project handoff or the isolated fixture may supply requests.
// Drop foreign records before constructing the picker or serializable page output.
export function requestSource(ctx,register){
 const {input,workspace,snapshot,options}=ctx
 const demo=snapshot.mode==='demo'&&input.id==='development-demo'
 const source=input.content?.development
 const supplied=source?.requests??(source?.request?[source.request]:null)
 const raw=demo?demoRequests():supplied
 const lookups=new Map([['incident',uniqueIndex(workspace.operations.incidents)],
  ['control',uniqueIndex(workspace.operations.controls)],['monitor',uniqueIndex(workspace.operations.monitors)]])
 const byWork=new Map(register.meta.map(row=>[row.changeId,row]))
 const index=new Map(),conflicts=new Set(),anonymous=[]
 const context={demo,snapshot,targets:ctx.targets,work:ctx.work}
 let partial=false
 for(const row of rows(raw)){
  if(!sharedRequest(row,snapshot.projectId))continue
  const record=proposal(row,context,lookups,byWork)
  const key=record.request.id
  if(!key){
   if(!row.id)anonymous.push(record)
   else partial=true
   continue
  }
  if(index.has(key)&&JSON.stringify(index.get(key))!==JSON.stringify(record))conflicts.add(key)
  else index.set(key,record)
 }
 for(const key of conflicts)index.delete(key)
 const entries=[...index.values()]
 if(anonymous.length===1)entries.push(anonymous[0])
 partial||=anonymous.length>1||conflicts.size>0||raw!=null&&(!Array.isArray(raw)||list(raw).length!==rows(raw).length)
 const state=raw==null&&input.studioDetails?.development?'pending':availability(raw==null?null:entries,partial)
 const requests=entries.map(({request,origin})=>({id:request.id,label:request.label,kind:request.intent,
  detail:request.detail,origin:origin.ref,area:origin.area}))
 return {requests,entries,revision:snapshot.revision,projectId:snapshot.projectId,demo,sourceState:state,
  offline:snapshot.offline,readOnly:!demo||options.readOnly===true||input.readOnly===true||options.canEdit===false}
}

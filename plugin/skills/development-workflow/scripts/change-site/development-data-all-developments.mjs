import {page,rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,inBucket,intent,ref} from './development-data-context.mjs'
import {nextWorkIntent} from './development-data-focus.mjs'
import {developmentExamples} from './development-data-demo.mjs'

const priorities=new Map([
 ['critical',0],['kritis',0],['high',1],['tinggi',1],['medium',2],['sedang',2],['low',3],['rendah',3]
])
const natural=new Intl.Collator('en',{numeric:true,sensitivity:'base'})
const fold=value=>typeof value==='string'?value.trim().normalize('NFKC').toLowerCase():''
const rank=m=>priorities.get(fold(m?.priority))??4
const positive=value=>Number.isSafeInteger(value)&&value>0
function compare(sort,meta){
 return (a,b)=>{
  let primary=0
  if(sort==='title')primary=natural.compare(a.title,b.title)
  if(sort==='priority')primary=rank(meta.get(a.id))-rank(meta.get(b.id))
  if(sort==='progress')primary=(b.progress?.percent??-1)-(a.progress?.percent??-1)
  return primary||natural.compare(a.id,b.id)||a.id.localeCompare(b.id,'en')
 }
}

// Re-select from the full, sanitized register. Never search or sort the source model.
export function selectDevelopments(register,options={}){
 const base=register.filters
 const requested=fold(options.bucket??options.status??base.bucket)
 const bucket=Object.hasOwn(register.counts,requested)?requested:'all'
 const query=typeof options.query==='string'?options.query:base.query
 const kind=Object.hasOwn(options,'kind')?safeText(options.kind):base.kind
 const targetId=Object.hasOwn(options,'targetId')?safeText(options.targetId):base.targetId
 const order=options.sort??base.sort
 const sort=['id','title','priority','progress'].includes(order)?order:'id'
 const size=Object.hasOwn(options,'pageSize')?options.pageSize:base.pageSize
 const pageSize=positive(size)?size:null
 const needle=fold(query),meta=new Map(register.meta.map(m=>[m.changeId,m]))
 const matches=register.items.filter(w=>{
  if(!inBucket(w,bucket)||kind&&fold(w.kind)!==fold(kind)||targetId&&!w.targets.some(t=>t.targetId===targetId))return false
  return !needle||[w.id,w.title,w.kind,w.goal,meta.get(w.id)?.summary].some(v=>fold(v).includes(needle))
 }).sort(compare(sort,meta))
 const changed=base.bucket!==bucket||base.kind!==kind||base.targetId!==targetId||base.query!==query||base.sort!==sort
 const requestedPage=positive(options.page)?options.page:changed?1:base.page
 const pageCount=matches.length?Math.ceil(matches.length/(pageSize||matches.length)):0
 const pageNumber=Math.max(1,Math.min(requestedPage,pageCount))
 const start=pageSize?(pageNumber-1)*pageSize:0
 const selected=pageSize?matches.slice(start,start+pageSize):matches
 const known=register.counts.all!=null
 const visible={ids:selected.map(w=>w.id),matched:known?matches.length:null,total:register.counts.all,
  pageCount:known?pageCount:null,clamped:known&&requestedPage!==pageNumber}
 const state=register.availability.items
 return {...register,filters:{bucket,query,kind,targetId,sort,page:pageNumber,pageSize},visible,
  availability:{...register.availability,visible:state==='ready'&&!matches.length?'empty':state}}
}

const issue=(code,reason,work)=>({code,reason,refs:work?[ref('change',work.id)]:[]})
function metadata(ctx,work,issues,docs,services){
 const group=ctx.groups.get(work.id)
 const events=work.eventIds.map(key=>ctx.events.get(key))
 const followUp=group.followUp===true||events.some(e=>e.followUp===true)
 const history=new Set((Array.isArray(group.history)?group.history:[]).filter(i=>
  Number.isInteger(i)&&i>=0&&Array.isArray(ctx.input.history)&&i<ctx.input.history.length))
 if(history.size!==new Set(Array.isArray(group.history)?group.history:[]).size)
  issues.push(issue('unresolved-history','Some history entries are unavailable.',work))
 const historyCount=Array.isArray(group.history)||Array.isArray(group.events)||events.length?events.length+history.size:null
 const declared=cleanIds(group.dependsOn,rows(group.dependencies).filter(d=>d.kind==='change').map(d=>d.id))
 const dependsOn=declared.filter(key=>key!==work.id&&ctx.work.has(key)).map(key=>ref('change',key))
 if(dependsOn.length!==declared.length)issues.push(issue('unresolved-dependency','Review the referenced developments.',work))
 const serviceIds=cleanIds(group.serviceIds,group.scope?.services)
 const serviceNames=serviceIds.map(id=>services.get(id)).filter(s=>s&&!s.ambiguous).map(s=>safeText(s.name)).filter(Boolean)
 if(serviceNames.length!==serviceIds.length)issues.push(issue('unresolved-service','Some service names are unavailable.',work))
 const origin=work.source.find(s=>docs.has(s.id))??(work.eventIds.length?ref('event',work.eventIds[0]):null)
 if(work.bucket==='other'&&!work.conflict&&!['archived','rejected','ditolak'].includes(fold(work.status)))
  issues.push(issue('unknown-status','The recorded status has no matching category.',work))
 const next=nextWorkIntent(ctx,work)
 const task=ctx.tasks.get(next?.params.task)
 const fallback=next?.page==='development-path'?'View development path':
  next?.page==='design-decision'?'Review decision':task?.title||work.stage
 return {changeId:work.id,goal:work.goal,summary:safeText(group.summary),reason:safeText(group.blockReason)||
  safeText(group.reason)||safeText(events.find(e=>e.at===work.at)?.reason),
  stageLabel:safeText(group.stageLabel)||work.stage,priority:safeText(group.priority),scale:safeText(group.scale),
  version:safeText(group.version),origin,dependsOn,serviceNames,followUp,historyCount,eventIds:work.eventIds,
  history:intent('change-history',{change:work.id}),roadmap:intent('roadmap',{change:work.id}),
  next,nextLabel:next?safeText(group.nextLabel)||fallback:null}
}

export function allDevelopments(ctx){
 const {input,workState,work,options}=ctx
 const items=[...work.values()],issues=[...ctx.issues],docs=uniqueIndex(input.docs)
 const services=uniqueIndex(ctx.workspace.architecture.services)
 const meta=items.map(item=>metadata(ctx,item,issues,docs,services))
 const linkedDocs=new Set(items.flatMap(w=>w.source.map(s=>s.id)))
 for(const [key,doc] of docs)if(doc.change&&safeText(key)&&!linkedDocs.has(key))
  issues.push({code:'unassigned-document',reason:'A change document has no confirmed group.',refs:[ref('document',key)]})
 if(input.content?.changePages?.unassigned?.length)issues.push(issue('unassigned-history','Some history has no confirmed development.'))
 const state=issues.length&&workState==='ready'?'partial':workState
 const register=page({items:state,meta:state,counts:workState},{
  items,meta,issues,counts:ctx.workSummary.summary,examples:developmentExamples(input,ctx.snapshot.mode),
  filters:{bucket:'all',query:'',kind:null,targetId:null,sort:'id',page:1,pageSize:null}})
 return selectDevelopments(register,{bucket:options.status,...options.filters})
}

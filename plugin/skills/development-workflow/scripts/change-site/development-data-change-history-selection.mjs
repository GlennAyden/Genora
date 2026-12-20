import {shareText} from './development-data-completion-handoff-sources.mjs'
import {ref} from './development-data-context.mjs'

const tabs=['timeline','decisions','activity','evidence','notes']
const contexts=new WeakMap(),local=new WeakMap()
const initial={timeline:'H03',decisions:'H03',activity:'H06',evidence:'H07',notes:'N01'}
const same=(item,focus)=>typeof focus==='string'?item.key===focus||item.id===focus:
 !!focus&&item.ref?.kind===focus.kind&&item.id===focus.id
const searchable=item=>[item.id,item.title,item.summary,item.reason,item.detail,item.label,item.status,item.stage,
 item.meta,item.actorKind,item.revision,item.taskId,item.attemptId,...item.source.map(x=>x.id)].filter(Boolean).join(' ').toLowerCase()
const compare=(category,order)=>(a,b)=>{
 const direction=order==='oldest'?-1:1
 if(a.positions&&b.positions)return direction*(a.positions[category]-b.positions[category])
 if(a.at&&!b.at)return -1
 if(!a.at&&b.at)return 1
 if(a.at&&b.at)return direction*(Date.parse(b.at)-Date.parse(a.at))||a.key.localeCompare(b.key)
 return direction*(b.order-a.order)
}

function render(ctx,options,session,message=null){
 const {base}=ctx
 const category=tabs.includes(options.category)?options.category:'timeline'
 const query=shareText(options.query)?.trim().slice(0,200)??''
 const order=options.order==='oldest'?'oldest':'newest'
 const counts=Object.fromEntries(tabs.map(tab=>[tab,0]))
 const visible=[]
 for(const item of base.items){
  if(query&&!searchable(item).includes(query.toLowerCase()))continue
  for(const tab of item.categories)counts[tab]++
  if(item.categories.includes(category))visible.push(item)
 }
 visible.sort(compare(category,order))
 const hits=options.focus!=null?visible.filter(i=>same(i,options.focus)):[]
 const selected=options.focus!=null?hits.length===1?hits[0]:null:
  visible.find(i=>i.example&&i.id===initial[category])??visible[0]??null
 const focus=selected?.ref??selected?.key??null
 const selection=Object.freeze({category,query,order,focus,projectId:ctx.projectId,changeId:base.work?.id??null,
  revision:base.revision,origin:base.actions.origin,returnStage:base.actions.origin?.page??null})
 local.set(selection,{session,stamp:ctx.stamp})
 const comparison=options.kind?base.items.find(i=>i.comparison?.kind===options.kind)?.comparison??null:
  selected?.comparison??base.comparison
 const summary={...base.summary,visible:visible.length}
 const page={...base,selection,visible,counts,summary,selected,comparison,notes:session.notes,draft:session.draft,
  actions:{...base.actions,task:selected?.task??base.actions.task},actionReason:message,
  reason:options.focus!=null&&!selected?'The selected event is not available in this scope.':base.reason}
 contexts.set(page,{ctx,session})
 return page
}

export function historySelection(base,ctx,sessionKey){
 const saved=ctx.options.changeHistorySelection
 const stamp=JSON.stringify([ctx.snapshot.projectId,base.work?.id,base.revision,base.example])
 const state=local.get(saved)
 const restore=state?.stamp===stamp&&state.session.key===sessionKey
 const previous=restore?state.session:{key:sessionKey,notes:base.notes,draft:null}
 const context={base,stamp,projectId:ctx.snapshot.projectId}
 const valid=saved&&saved.changeId===base.work?.id&&saved.projectId===ctx.snapshot.projectId&&saved.revision===base.revision
 return render(context,valid?saved:{},previous)
}

export function selectChangeHistory(page,options={}){
 const state=contexts.get(page)
 if(!state)return page
 const {ctx,session}=state
 const {action,category,query,focus,order,kind,baseRevision}=options
 const choice={...page.selection,category:category??page.selection.category,order:order??page.selection.order,
  query:query??page.selection.query,focus:focus!==undefined?focus:
   category!=null||query!=null?null:page.selection.focus,kind:action==='compare'?kind:null}
 const update=(s,message)=>render(ctx,choice,s,message)
 if(action==='cancel')return update({...session,draft:null})
 if(action==='edit'||action==='save'){
  if(!page.canEdit)return update(session,'Notes are read only for this scope.')
  const original=session.notes.filter(n=>n.id==='N01').at(-1)
  if(!original||options.id!=null&&options.id!==original.id)return update(session,'The selected note is unavailable.')
  const value=options.text??session.draft?.text??original.text
  const text=shareText(value)
  if(!text||text.length>1000)return update(session,'Use a short note without private details or links.')
  const version=baseRevision===page.revision||baseRevision==null?session.draft?.baseRevision??original.revision:baseRevision
  const conflict=version!==original.revision||!!session.draft&&session.draft.baseRevision!==original.revision
  const reason=conflict?'The note changed. Review the latest revision before saving.':null
  const draft={id:'N01',baseRevision:original.revision,text,conflict,reason}
  if(action==='edit'||conflict)return update({...session,draft},reason)
  if(!session.draft||session.draft.conflict)return update(session,'Review the draft before saving it.')
  const note={id:'N01',text,revision:'v'+(session.notes.filter(n=>n.id==='N01').length+1),
   prior:{...ref('note','N01'),revision:original.revision},state:'Preview',at:null}
  return update({...session,notes:[...session.notes,note],draft:null})
 }
 return update(session)
}

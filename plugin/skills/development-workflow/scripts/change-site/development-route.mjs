import {pages,link,classicURL,classic} from './workspace-route.mjs'

export const titles={
 "overview": "Overview",
 "all-developments": "All Developments",
 "new-development": "New Development",
 "development-path": "Development Path",
 "roadmap": "Roadmap",
 "board-list": "Board & List",
 "task-detail": "Task Detail",
 "discovery": "Discovery",
 "requirements": "Requirements",
 "impact-analysis": "Impact analysis",
 "impact-risk": "Impact analysis · Risks",
 "design": "Design",
 "design-decision": "Design · Decision",
 "planning": "Planning",
 "implementation": "Implementation",
 "final-validation": "Final validation",
 "completion-handoff": "Completion & handoff",
 "change-history": "Change history"
}
const permitted=['change','stage','task','attempt','mode','status','originKind','originId']
const taskViews=new Set(['roadmap','board-list'])
// Only retain navigation keys, never the selected work or its proof data.
export function taskLayer(parent,route,entry,tab){
 const direct=route.page==='task-detail'
 const origin=direct?{route:{page:'roadmap',demo:route.demo,change:route.change},entry:'direct-'+entry}:{route,entry}
 return {
  origin:parent?.origin??origin,
  depth:(parent?.depth??0)+1,
  hasParentTask:direct,
  taskTab:['evidence','links'].includes(tab)?tab:'steps',
  direct:parent?.direct??direct
 }
}
export function transferRoadmap(store,from,to,entry,next,reset=false){
 if(reset||from.invalid||to.invalid||from.demo!==to.demo||
    !taskViews.has(from.page)||!taskViews.has(to.page))return
 const prefix=entry+'|roadmap:'
 for(const [k,value] of [...store]){
  if(!k.startsWith(prefix))continue
  if(from.change!==to.change&&k!==prefix+'filters')continue
  store.set(next+k.slice(entry.length),structuredClone(value))
 }
}
// A planning preview survives the scoped trip through Roadmap. It never becomes the execution plan.
export function transferPlanning(store,from,to,entry,next,revision){
 if(!from.demo||!to.demo||from.invalid||to.invalid||!from.change||from.change!==to.change)return
 if(!['planning','roadmap','board-list'].includes(from.page)||!['planning','roadmap','board-list'].includes(to.page))return
 const preview=store.get(entry+'|planning')
 if(preview?.action!=='preview'||!revision||preview.baseRevision!==revision)return
 store.set(next+'|planning',{action:'preview',baseRevision:revision,phaseId:preview.phaseId})
}
export function draftSelection(input,route,allowed){
 if(!input||route.invalid||!['discovery','new-development','development-path','requirements'].includes(route.page))return null
 if(!Array.isArray(allowed)||!allowed.some(row=>row.id===input.requestId))return null
 const {requestId,corrected,withdrawn,answer,baseRevision}=input
 if(!valid(requestId))return null
 return {requestId,corrected:corrected===true,withdrawn:withdrawn===true,
  answer:['private','shared','later'].includes(answer)?answer:null,
  baseRevision:valid(baseRevision)?baseRevision:null}
}
const valid=value=>typeof value==='string'&&value.trim()&&value.length<=256&&!/[\x00-\x1f]/.test(value)
const overlayParents=new Map([['impact-risk','impact-analysis'],['design-decision','design']])
export function stageLayer(route,entry,source){
 const parent=overlayParents.get(route.page)
 if(!parent||route.invalid)return null
 const {demo,change}=route
 const matches=source?.route?.page===parent&&!source.route.invalid&&source.route.demo===demo&&source.route.change===change
 return {direct:!matches,origin:matches?source:{route:{page:parent,demo,change},entry:'parent-'+entry}}
}
// Only a view selection may accompany a panel. Proofs, notes and simulations stay with the page.
export function stageSelection(source,target,store,input){
 if(stageLayer(target,'',source)?.direct!==false)return null
 if(target.page==='design-decision'){
  const stored=store.get(source.entry+'|design')
  const selected=stored?.key||stored?.screenId?stored:input
  if(!valid(selected?.screenId))return null
  const designSelection={screenId:selected.screenId,excludeLibrary:stored?.excludeLibrary===true}
  const revision=selected.baseRevision??selected.revision
  if(valid(revision))designSelection.baseRevision=revision
  for(const k of ['key','viewId','platformId','device','state','theme','orientation']){
   if(valid(selected[k]))designSelection[k]=selected[k]
  }
  return {designSelection}
 }
 if(target.page==='impact-risk'){
  const chosen=store.get(source.entry+'|impact')
  if(!chosen)return null
  const {focus,filter,viewMode}=chosen
  const ref=valid(focus?.id)&&valid(focus?.kind)?{id:focus.id,kind:focus.kind}:null
  return {impactFilters:{filter:valid(filter)?filter:'all',viewMode:viewMode==='list'?'list':'map',focus:ref}}
 }
 return null
}
export function criterionFocus(route,target,input){
 if(!valid(input?.criterion)||!target.change||route.change!==target.change||route.demo!==target.demo||
    target.invalid||!['requirements','discovery','final-validation','completion-handoff','change-history'].includes(target.page))return null
 return {criterion:input.criterion,target:valid(input.target)?input.target:null}
}
export function readDevelopment(search){
 const p=new URLSearchParams(search), slug=p.get('development')
 const invalid=!Object.hasOwn(titles,slug)||p.has('view')||p.has('workspace')||
  ['development','demo',...permitted].some(k=>p.getAll(k).length>1)
 const route={page:invalid?'overview':slug,invalid,demo:p.get('demo')==='1'}
 if(invalid)return route
 for(const k of permitted){
  const v=p.get(k)
  if(v===null)continue
  if(!valid(v)||(k==='mode'&&(slug!=='board-list'||!['board','list'].includes(v))))return {...route,invalid:true}
  route[k]=v
 }
 if(route.attempt&&!route.task)route.invalid=true
 if(p.has('screen')||p.has('variant')){
  if(slug!=='design'||route.demo||!route.change||p.getAll('screen').length!==1||
     !valid(p.get('screen'))||p.getAll('variant').length>1||p.has('variant')&&!valid(p.get('variant')))return {...route,invalid:true}
  route.designSelection={screenId:p.get('screen')}
  if(p.has('variant'))route.designSelection.viewId=p.get('variant')
 }
 if(route.originKind||route.originId){
  if(route.page!=='discovery'||route.demo||route.change||route.task||
     !['incident','control'].includes(route.originKind)||!route.originId)route.invalid=true
 }
 if(slug==='board-list')route.mode??='board'
 return route
}
export function developmentURL(page,params={},demo=false){
 if(!Object.hasOwn(titles,page))return null
 const p=new URLSearchParams({development:page})
 if(demo)p.set('demo','1')
 for(const k of permitted){
  const v=params?.[k]
  if(v!=null&&v!==''&&valid(String(v)))p.set(k,String(v))
 }
 const url='?'+p
 return readDevelopment(url).invalid?null:url
}
// Only navigate to a specific record when the Workspace projection identified it.
export function workspaceTaskURL(id){
 return valid(id)?developmentURL('task-detail',{task:id}):null
}
export function designFromWorkspace(screen,view,missing=false){
 const choose=developmentURL('all-developments')
 if(missing||screen?.ambiguous||!valid(screen?.id)||!valid(screen.changeId))return choose
 if(view&&(!valid(view.id)||view.ambiguous))return choose
 const p=new URLSearchParams({development:'design',change:screen.changeId,screen:screen.id})
 if(view)p.set('variant',view.id)
 return '?'+p
}
export function intentURL(intent,demo=false){
 if(!intent||intent.enabled===false)return null
 const {area,page,params={}}=intent
 if(area==='development')return developmentURL(page,params,demo)
 if(area==='classic'&&Object.hasOwn(classic,page))return classicURL(page)
 if(area!=='workspace'||typeof page!=='string')return null
 const name=pages.find(n=>n.toLowerCase()===page.toLowerCase())
 if(!name)return null
 const {tab,item,section,target,platform,environment}=params||{}
 const extra={}
 if(name==='Design'&&item&&['Preview','Screens','Exploration','Compare','Prototype'].includes(tab)){
  if(tab==='Exploration'&&valid(params.option))extra.option=params.option
  for(const k of ['variant','device','state'])if(valid(params[k]))extra[k]=params[k]
 }
 return link(name,tab,item,{section,target,platform,environment,...extra})
}

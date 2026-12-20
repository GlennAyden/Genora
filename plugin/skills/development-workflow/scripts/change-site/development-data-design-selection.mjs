import {ref,intent} from './development-data-context.mjs'

const filters=['key','viewId','platformId','device','state','theme','orientation','width','height']
function choose(variants,options,prior){
 const by=filters.filter(k=>options[k]!=null)
 const matches=variants.filter(v=>by.every(k=>v[k]===options[k])&&
  (options.screenId==null||v.screenId===options.screenId))
 if(by.length)return matches.length===1&&!matches[0].ambiguous?matches[0]:null
 if(options.screenId!=null)return matches.find(v=>!v.ambiguous)??null
 if(prior?.key)return matches.find(v=>v.key===prior.key&&!v.ambiguous)??null
 return matches.find(v=>!v.ambiguous)??null
}

function detail(screen,variant,page){
 if(!screen)return null
 const limitations=page.issues.filter(i=>i.key?i.key===variant?.key:i.refs.some(r=>r.kind==='screen'&&r.id===screen.id))
 return {screenId:screen.id,layerIds:screen.layerIds,componentIds:screen.componentIds,
  layers:screen.layers,components:screen.components,states:screen.states,documents:screen.documents,limitations,
  imagedStates:[...new Set(page.inventory.variants.filter(v=>v.screenId===screen.id&&!v.missing).map(v=>v.state).filter(Boolean))]}
}

function destinations(page,screen,variant,reference){
 const screenId=screen?.screenId
 const {actions,work}=page
 const params={item:screenId,variant:variant?.viewId,device:variant?.device,state:variant?.state,platform:variant?.platformId}
 const external=(tab,extra={})=>intent('Design',{...params,tab,...extra},'workspace')
 const doc=screen?.documents.find(r=>r.kind==='document')
 const canOpen=!!screen&&!screen.proposed&&!screen.ambiguous
 // Workspace can address a legacy device + state only if it identifies one view.
 const precise=variant&&(variant.viewId||page.inventory.variants.filter(v=>v.screenId===screenId&&
  v.device===variant.device&&v.state===variant.state).length===1)
 const actionable=canOpen&&precise&&page.applicability.applies!==false
 const design=actionable?external('Screens'):null
 const preview=actionable&&(reference?.preview||page.example)?external('Preview'):null
 const source=doc?intent('Knowledge',{tab:'Library',item:doc.id},'workspace'):design
 const decision=actionable&&work?intent('design-decision',{change:work.id,screenId,viewId:variant.viewId,
  platformId:variant.platformId,device:variant.device,state:variant.state,theme:variant.theme,
  orientation:variant.orientation,revision:page.revision}):null
 return {...actions,workspace:design??intent('Design',{tab:'Gallery'},'workspace'),design,preview,source,
  catalog:canOpen?external('Library',{section:'Components'}):null,decision}
}

// Re-select from the immutable scoped inventory. Never fall back from an
// explicitly requested mobile state to the first frame of a different device.
export function selectDesign(page,options={}){
 const {inventory}=page
 const prior=options.reset?null:page.selection
 const stale=options.baseRevision!=null&&options.baseRevision!==page.revision
 const excludeLibrary=!!(page.canCorrect&&!stale&&(options.excludeLibrary??prior?.excludeLibrary))
 const removed=excludeLibrary?inventory.library:null
 const screens=removed?inventory.screens.filter(s=>s.id!==removed):inventory.screens
 const variants=removed?inventory.variants.filter(v=>v.screenId!==removed):inventory.variants
 const references=removed?inventory.references.filter(r=>r.screenId!==removed):inventory.references
 const variant=stale?null:choose(variants,options,prior)
 const screenId=variant?.screenId??options.screenId??prior?.screenId??null
 const screen=screens.find(s=>s.id===screenId)??null
 const selected=variant?references.filter(r=>r.key===variant.key):[]
 const usable=r=>r.preview||page.example&&r.kind==='archive'
 const reference=selected.find(r=>r.kind==='design'&&usable(r))??selected.find(r=>r.kind==='archive'&&usable(r))??
  selected.find(r=>['prototype','capture'].includes(r.kind)&&usable(r))??selected[0]??null
 const explicit=filters.some(k=>options[k]!=null)||options.screenId!=null
 const reason=stale?'The design revision changed. Choose a current view.':
  !variant&&(explicit||prior?.key)?'The requested screen or variant is unavailable or ambiguous.':
  variant?.missing?'No matching preview is available for this variant.':null
 const selection={screenId:screen?.id??null,viewId:variant?.viewId??null,key:variant?.key??null,
  screen,variant,reference,references:selected,excludeLibrary,reason}
 const counts=inventory.known?{screens:screens.length,variants:variants.length,missing:variants.filter(v=>v.missing).length}:
  {screens:null,variants:null,missing:null}
 const scopeChange=removed?{added:[],removed:[ref('screen',removed)],decision:null,
  revisit:inventory.variants.filter(v=>v.screenId===removed&&v.viewId).map(v=>ref('view',v.viewId))}:null
 return {...page,screens,variants,references,counts,scopeChange,selection,inspector:detail(screen,variant,page),
  actions:destinations(page,screen,variant,reference)}
}

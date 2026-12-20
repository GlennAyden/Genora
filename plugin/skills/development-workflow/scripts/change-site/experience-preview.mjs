import {photo,prototypeMessage,states,unique,views} from './canvas-model.mjs'
import {preferredVariant} from './experience-model.mjs'

// A state may exist only as an action, or have multiple themes and orientations.
export function previewStates(screen,device,state,view){
 const groups=new Map()
 for(const row of views(screen)){
  if(row.device!==device)continue
  if(!groups.has(row.state))groups.set(row.state,[])
  groups.get(row.state).push(row)
 }
 return unique([...states(screen,device),state]).map(name=>{
  const variants=groups.get(name)||[]
  const selected=variants.includes(view)?view:preferredVariant(variants,view)
  return {state:name,variants,view:selected||{device,state:name}}
 })
}

export const previewSources=view=>['design','prototypeImage','actual','before'].filter(field=>view[field])

// A general image is only the default for options without a variant matrix.
export function optionPreview(option,device,state,view){
 const mapped=!!option.views?.length
 const variant=mapped?photo(option,device,state,view?.device?view:undefined):undefined
 return {variant,image:mapped?variant?.design:option.image}
}

export function viewedOption(screen,params){
 const requested=params.get('screen')===screen.id?params.get('xp_option'):null
 return screen.options?.find(option=>option.id===requested)||screen.options?.[0]
}

// Scale the pan offset by the actual zoom change, including at the limits.
export const zoomLimits=fit=>[Math.min(.03,fit),Math.max(8,fit*2)]
export function zoomImage(position,fit,factor){
 const scale=position.zoom??fit
 const [lower,upper]=zoomLimits(fit)
 const zoom=Math.min(upper,Math.max(lower,scale*factor))
 if(zoom===scale||scale<=0)return position
 return {zoom,x:position.x*(zoom/scale),y:position.y*(zoom/scale)}
}

export function prototypeFrame(view,live){
 const field=live?'prototypeImage':view.design?'design':view.actual?'actual':'prototypeImage'
 const title={design:'Design',actual:'Implementation capture',prototypeImage:'Saved prototype'}[field]
 return {field,src:view[field],title}
}

export function guidance(a,v,hybrid){
 if(!v.design)return a.options?.length?
  'Select a design option to establish the reference for this screen.':
  'Add a reference design for this variant to compare it with the implementation.'
 if(hybrid&&!v.prototypeImage&&!v.actual)return a.prototypeReason?prototypeMessage(a.prototypeReason):'Register the code prototype and its image for this variant before reviewing implementation.'
 if(!v.actual)return 'Add an implementation capture for the same variant to compare the images.'
 return v.comparison?.reason||'No comparison for this variant yet.'
}

// Projection only. Approval, image integrity and verification belong to the build.
export function reviewFrames(view){
 const frames=['design','prototypeImage','actual'].filter(key=>view[key])
 const diffs=[]
 if(view.actual&&view.design&&view.diff)diffs.push('diff')
 if(view.actual&&view.prototypeImage&&view.prototypeDiff)diffs.push('prototypeDiff')
 return {frames,diffs}
}

import {unmappedAction} from './prototype-player.mjs'
export function journeyStop(screen,flow,actions,all){
 if(actions.length)return ''
 // Only a recorded end may be presented as completion. No outgoing edges is ambiguous.
 if(screen.terminal===true||!!screen.id&&(flow?.endId===screen.id||Array.isArray(flow?.endIds)&&flow.endIds.includes(screen.id)))
  return 'End of journey.'
 if(all&&unmappedAction(screen,flow,all))return 'Destination not mapped. Check the action in Screens.'
 if(flow)return 'No further actions in this flow. Check the screen map to confirm the endpoint.'
 if(screen.actions?.length)return 'No actions match this selection. Check the role, device or state.'
 return 'No actions mapped. Check the screen map for missing transitions.'
}

// Resolve usage by ID and compare only corresponding sources within this screen.
export function sharedFrames(screen,view,assets){
 if(!view.id||!assets.length||!screen.views?.length)return []
 const rows=assets.filter(a=>!a.missing&&a.hash&&a.contexts?.some(c=>c.screenId===screen.id))
 const match=(v,field)=>rows.find(a=>a.preview===v[field]&&a.contexts.some(c=>c.viewId===v.id&&c.screenId===screen.id))
 return reviewFrames(view).frames.flatMap(field=>{
  const source=match(view,field)
  if(!source)return []
  const others=screen.views.filter(v=>{
   if(!v.id||v.id===view.id||!v[field])return false
   const row=match(v,field)
   return row&&(row.id===source.id||source.duplicates?.includes(row.id))
  })
  return others.length?[{field,others}]:[]
 })
}

export const variantName=t=>[t.device,t.state,t.orientation,t.theme].filter(Boolean).join(' · ')

export function designSearch(screens,text){
 const q=text.trim().toLowerCase()
 return screens.filter(x=>[x.id,x.route,x.name].some(s=>typeof s==='string'&&s.toLowerCase().includes(q)))
}

export function designTab(requested,screen,view){
 if(['Preview','Exploration','Compare'].includes(requested))return requested
 if(screen.options?.length)return 'Exploration'
 return reviewFrames(view).frames.length>1?'Compare':'Preview'
}

export function designPairs(view){
 const {diffs}=reviewFrames(view)
 return diffs.map(field=>{
  const prototype=field==='prototypeDiff'
  const metrics=prototype?view.prototypeComparison||{}:view
  const evidence=prototype?metrics:view.comparison
  const measured=Number.isFinite(metrics.pixelCount)&&metrics.pixelCount>0
  return {field,reference:prototype?'prototypeImage':'design',metrics,
   ratio:measured&&Number.isFinite(metrics.delta)?metrics.delta*100/metrics.pixelCount:null,
   overlay:!!evidence&&['ready','provisional'].includes(evidence.state)}
 })
}

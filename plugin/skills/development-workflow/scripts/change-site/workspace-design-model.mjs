import {label,labels,link,matches,safeMedia,unique} from './workspace-route.mjs'

export const designLink=(tab,item,params)=>link('Design',tab,item,params)
const conflicts=s=>s.views.some(v=>v.mismatch||[v.comparison,v.prototypeComparison].some(r=>['incompatible','stale'].includes(r?.state)))
export const phase=s=>s.ambiguous?'Ambiguous screen':conflicts(s)?'Needs review':s.designPhase==='Awaiting Selection'?'Awaiting selection':s.designPhase||s.designStatus||'Not assessed'
export const isPending=s=>!s.ambiguous&&!s.approval?.optionId&&s.designStatus!=='Approved'&&phase(s)!=='Verified'&&!!(s.options.length||s.designStatus==='In Review'||s.decision)
export const selectable=s=>!!s?.id&&!s.ambiguous
export function assetsFirst({design,project}){
 if(design.screens.length||design.hasUI===true)return false
 const kinds=project.capabilities||[]
 return design.hasUI===false||kinds.includes('api')&&kinds.every(k=>['api','database','backend','cli'].includes(k))
}
export function requirementLink(s,product){
 const ids=unique([...(s.requirementIds||[]),...(s.criterionIds||[]).flatMap(id=>product.criteria.filter(c=>c.linked&&c.id===id).map(c=>c.requirementId))])
 const matches=ids.length===1?product.requirements.filter(r=>r.id===ids[0]&&!r.ambiguous):[]
 return link('Product','Requirements',matches.length===1?matches[0].id:null)
}
// Explicit null means the adapter could not prove that the variant matches.
export function optionImage(option,view){
 if(option?.id)return Object.hasOwn(view?.optionImages||{},option.id)?safeMedia(view.optionImages[option.id]):null
 if(!view)return null
 if(!option?.views?.length)return null
 const matches=option.views.filter(o=>['device','state','platformId','theme','orientation','width','height'].every(k=>o[k]===view[k]))
 return matches.length===1?safeMedia(matches[0].design):null
}
export const metrics=[
 ['Reference designs',s=>s.views.some(v=>v.design),'Available','Missing'],
 ['Live prototypes',s=>s.views.some(v=>v.prototypeImage),'Available','Missing'],
 ['Captures',s=>s.views.some(v=>v.actual),'On file','Missing'],
 ['Verified screens',s=>s.designPhase==='Verified'&&phase(s)==='Verified','Verified','Pending']
]

export function thumbnail(screen,components){
 const {componentId,crop}=screen?.thumbnail||{}
 if(!componentId||!Array.isArray(crop)||crop.length!==4||!crop.every(Number.isFinite))return null
 const [x,y,w,h]=crop
 if(x<0||y<0||w<=0||h<=0||x+w>1||y+h>1)return null
 const src=safeMedia(components.get(componentId)?.image)
 return src?{src,style:{width:100/w+'%',height:100/h+'%',left:-100*x/w+'%',top:-100*y/h+'%'}}:null
}

export function inventory(screens,params,features){
 const q=params.get('q')||'',device=params.get('device')||'',group=params.get('group')||'',filter=params.get('filter')||''
 const test=metrics.find(([name])=>name===filter)?.[1]
 const feature=s=>labels(s.featureIds.map(id=>label(features.get(id))||id))
 const groupOf=s=>group==='Stage'?phase(s):group==='Roles'?labels(s.roles):group==='Feature'?feature(s):''
 const rows=screens.filter(s=>matches(q,s.name,s.route,s.id,feature(s))&&(!device||s.devices.includes(device))&&(!test||test(s))&&(filter!=='Pending decisions'||isPending(s))&&(filter!=='Unverified'||!metrics[3][1](s)))
 if(group||params.get('sort')==='name')rows.sort((a,b)=>groupOf(a).localeCompare(groupOf(b))||(params.get('sort')==='name'?label(a).localeCompare(label(b)):0))
 return {rows,q,device,group,filter,groupOf,feature,devices:unique(screens.flatMap(s=>s.devices))}
}

// A missing variant must never silently select a different device, orientation or state.
export function selection(screen,params){
 const variant=params.get('variant')
 const requested=variant?screen.views.filter(v=>v.id===variant):[]
 const device=params.get('device')||(requested.length===1&&requested[0].device)||screen.views[0]?.device||screen.devices[0]||''
 const choices=screen.views.filter(v=>!device||v.device===device)
 const state=params.get('state')
 const current=choices.find(v=>(!state||v.state===state)&&(!variant||requested.length===1&&v.id===variant))
 return {device,choices,current,missing:!!(variant||state||params.get('device'))&&!current}
}

export const variantName=v=>labels([v.state,v.orientation,v.theme])||v.id
export const scope=v=>v?{device:v.device,state:v.state,variant:v.id}:{}
export function nextScope(s,device,state){
 const view=s.views.find(v=>(!device||v.device===device)&&(!state||v.state===state))
 return view?scope(view):{device,state}
}

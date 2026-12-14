import {statuses,pendingReview,reviewState} from './review-state.mjs'
import {statusLabel} from './ui-status.mjs'

const states=[...statuses,pendingReview]
export const statusKey=s=>statusLabel(s).toLowerCase().replaceAll(' ','-')
const fields={domain:'domain',standard:'rv_standard',group:'rv_group',q:'rv_q',state:'rv_status',topic:'rv_topic'}
const include=(array,name)=>array.includes(name)?name:''

export function reviewFilters(params,model){
 const domain=include(model.domains,params.get('domain'))
 const standard=include(model.standards,params.get(fields.standard))
 const group=include(groupsFor(model.items,{domain,standard}),params.get(fields.group))
 const state=params.has('issues')?statuses[3]:states.find(x=>statusKey(x)===params.get(fields.state))||''
 const topic=model.library.find(t=>t.id===params.get(fields.topic))?.id||''
 return {domain,standard,group,state,topic,q:params.get(fields.q)||''}
}
export function reviewLocation(input,filters){
 const url=new URL(input)
 url.searchParams.delete('issues')
 for(const [name,param] of Object.entries(fields)){
  const value=filters[name]
  if(value)url.searchParams.set(param,name==='state'?statusKey(value):value)
  else url.searchParams.delete(param)
 }
 return url
}
const inScope=(item,{domain,standard})=>(!domain||item.domain===domain)&&(!standard||item.standard===standard)
export function groupsFor(items,filters){
 return [...new Set(items.filter(i=>inScope(i,filters)).map(i=>i.group))]
}
export function matches(item,filters,current,groupName){
 const {q,group,state}=filters
 if(!inScope(item,filters)||(group&&group!==item.group)||(state&&state!==current))return false
 return !q||[item.id,item.label,item.text,groupName,item.domain,item.standard].join(' ').toLowerCase().includes(q.trim().toLowerCase())
}
export function reviewCounts(items,checks,revision){
 let passed=0,total=items.length,stale=0
 for(const {id} of items){
  const state=reviewState(checks[id],revision)
  if(state===statuses[2])passed++
  if(state===statuses[4])total--
  if(state===pendingReview)stale++
 }
 return {passed,total,stale}
}
// Updating the text alone never approves a stale check.
export function changeNote(previous,patch,revision){
 const entry={state:statuses[0],note:'',revision,...previous,...patch}
 if(patch.state)entry.revision=revision
 if(statuses.indexOf(entry.state)>=2&&!entry.note.trim()){
  if(patch.state)return null
  entry.state=statuses[1]
 }
 return entry
}

export function checkGroups(items){
 const groups=new Map()
 for(const item of items){
  const key=JSON.stringify([item.domain,item.group])
  if(!groups.has(key))groups.set(key,{key,domain:item.domain,name:item.group,items:[]})
  groups.get(key).items.push(item)
 }
 return [...groups.values()]
}
export function adjacent(items,id,direction,checks,revision){
 const index=items.findIndex(item=>item.id===id)
 if(direction==='unchecked'){
  const ordered=[...items.slice(index+1),...items.slice(0,Math.max(0,index))]
  return ordered.find(x=>reviewState(checks[x.id],revision)===statuses[0])?.id
 }
 return items[index+direction]?.id
}
export function sourceHref(url,filters,id,params){
 const back=reviewLocation('https://studio.invalid/',{...filters,topic:''}).searchParams
 if(id)back.set('rv_check',id)
 for(const k of ['product_from','xp_from'])if(params.has(k))back.set(k,params.get(k))
 return url+(url.includes('?')?'&':'?')+'rv_from='+encodeURIComponent(back.toString())
}

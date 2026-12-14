import {typeOf} from './registry-model.mjs'

export const scenarioNames={baseline:'Current revision',add:'Add a feature that uses the target',change:'Modify the target',remove:'Remove the target'}
export const blankScenario={action:'baseline',field:'',value:'',omitted:false}
export const simPoint=value=>/^(2[5-9]|30)$/.test(value)?value:''
export const simFocus=p=>simPoint(p.get('sim_origin'))||simPoint(p.get('point'))
export function findTargets(entries,query,kind='',platform='',platforms){
 const term=query.trim().toLowerCase(),words=term.split(/\s+/)
 const exact=[],results=[]
 for(const item of entries){
  if(!item.id||(kind&&item.type!==kind)||(platform&&!platforms?.get(item.id)?.has(platform)))continue
  const key=item.id.toLowerCase()
  if(term===key)exact.push(item)
  else if(!term||words.every(w=>[item.id,item.name,item.type,typeOf(item)].join(' ').toLowerCase().includes(w)))results.push(item)
 }
 return exact.concat(results)
}
// User text stays in this tab's history. Only the explicit share dialog can add it to a fragment.
export function scenarioURL(point,id,state=blankScenario,origin,includeText=false){
 const p=new URLSearchParams({view:'Simulation'})
 if(simPoint(point))p.set('point',point)
 if(id)p.set('id',id)
 if(origin){
  const focus=simFocus(origin)
  if(focus&&focus!==point)p.set('sim_origin',focus)
  for(const key of ['explore_group','explore_q'])if(origin.get(key))p.set(key,origin.get(key))
 }
 p.set('sim_action',state.action)
 if(state.action==='change'&&state.field)p.set('sim_field',state.field)
 const hasText=['change','add'].includes(state.action)&&(state.value||state.omitted)
 if(hasText&&!(includeText&&state.value))p.set('sim_private','1')
 return '?'+p+(hasText&&includeText&&state.value?'#'+new URLSearchParams({sim_value:state.value}):'')
}
export function readScenario(p,hash='',historyFields){
 const explicit=p.has('sim_action')
 const requested=explicit?p.get('sim_action'):historyFields?.action
 const action=Object.hasOwn(scenarioNames,requested)?requested:'baseline'
 const field=action==='change'?(explicit?p.get('sim_field'):historyFields?.field)||'':''
 const fragment=new URLSearchParams(hash.slice(1)).get('sim_value')
 const privateText=p.get('sim_private')==='1'
 const local=historyFields?.action===action&&historyFields?.field===field&&(!explicit||historyFields?.id===p.get('id'))
 const value=['add','change'].includes(action)?(privateText||!explicit?local&&historyFields.value||'':fragment||''):''
 return {action,field,value,omitted:privateText&&!value}
}
export const sensitiveText=text=>/-----BEGIN [^\n]+PRIVATE KEY|\b(?:bearer\s+|(?:password|authorization|api[-_]?key|secret|token)["']?\s*[:=])|\b(?:sk-|ghp_|github_pat_)[\w-]{12,}/i.test(text)

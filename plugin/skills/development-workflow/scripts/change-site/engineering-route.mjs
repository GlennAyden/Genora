const keys={tab:'eng_tab',id:'eng_id',feature:'feature',target:'eng_target',kind:'eng_kind',status:'eng_status',q:'eng_q',screen:'screen',from:'xp_from',product:'product_from'}
const context=['device','state','variant']
export function readEngineering(search){
 const p=new URLSearchParams(search)
 const state=Object.fromEntries(Object.entries(keys).map(([k,key])=>[k,p.get(key)||'']))
 if(p.get('scope')!=='screen')state.screen=''
 if(state.screen){
  state.feature=''
  for(const key of context)state[key]=p.get(key)||''
 }
 return state
}
export function integrationLink(state={},patch={}){
 const values={...state,...patch}
 const params=new URLSearchParams({view:'Integration'})
 for(const [key,name] of Object.entries(keys))if(values[key])params.set(name,values[key])
 if(values.screen){
  params.set('scope','screen')
  for(const key of context)if(values[key])params.set(key,values[key])
 }
 return '?'+params
}
export function engineeringTabs(m){
 return Object.entries({
  architecture:'Architecture',
  flow:(m.content?.flow?.nodes?.length||m.content?.codeSummary||m.studioDetails?.flow)&&'Full-stack canvas',
  implementations:m.implementations?.length&&'Implementations',
  contracts:(m.endpoints?.length||!m.screens?.length||m.capabilities?.some(x=>['api','job'].includes(x)))&&'Contracts',
  data:(m.services?.length||m.entities?.length||m.capabilities?.includes('database'))&&'Services & Data',
  handoff:'Handoff'
 }).filter(([,label])=>label)
}
export function initialTab(m,state,tabs=engineeringTabs(m)){
 if(tabs.some(([id])=>id===state.tab))return state.tab
 // A copied record ID can select its own section. Never guess by prefix or
 // override an explicit tab, including an intentionally filtered map.
 if(state.id&&!state.tab){
  const sections={implementations:[m.implementations],contracts:[m.endpoints],data:[m.services,m.entities],handoff:[m.screens]}
  const matches=tabs.filter(([tab])=>sections[tab]?.some(rows=>rows?.some(x=>x.id===state.id)))
  if(matches.length===1)return matches[0][0]
 }
 if(state.screen)return 'handoff'
 if((state.feature||state.q||state.kind||state.status||!m.screens?.length)&&m.endpoints?.length)return 'contracts'
 if(!m.content?.architecture&&!m.endpoints?.length&&m.screens?.length)return 'handoff'
 return 'architecture'
}
export function screenMapping(screen,bindings,implementations){
 const direct=bindings.filter(b=>b.screenId===screen.id)
 const links=implementations.filter(i=>i.screenIds?.includes(screen.id))
 return {direct,links,source:screen.source||'',sources:[...new Set(links.map(i=>i.source).filter(Boolean))],
  handlers:direct.filter(b=>b.actionId&&b.handler).length}
}

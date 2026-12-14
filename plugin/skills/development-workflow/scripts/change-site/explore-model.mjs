import {technicalGroups,technicalURL,techPoint,matchesTechnical} from './technical-model.mjs'
import {findTargets,scenarioURL,simPoint} from './simulation-route.mjs'
import {memoryTypes,memoryPoint,memoryURL} from './memory-model.mjs'
import {points} from './health-model.mjs'
import {testLink} from './record-links.mjs'
import {integrityRows} from './registry-model.mjs'
import {isCoverageGap} from './testing-view.mjs'
import {directory} from './directory.mjs'
import {directResult,searchIndex} from './navigation.mjs'
import {viewLabel} from './ui-labels.mjs'

const usage={point:'usage',name:viewLabel('Usage'),href:'?view=TokenUsage',view:'Usage',detail:'Estimate context size by document and domain.',keywords:'token usage utilities tokens context'}
export const tools=[...directory.flatMap(g=>g.items),usage]
const ids=new Set(tools.map(t=>t.point))
export const categories=directory.map(g=>({key:String(g.i+1),title:g.title}))
const validGroup=key=>categories.some(c=>c.key===key)||['favorites','recent'].includes(key)?key:''
export function readExplore(params){
 return {query:params.get('explore_q')||'',group:validGroup(params.get('explore_group')),focus:params.get('explore_focus')||''}
}
function encode(params,{query,group}){
 if(query)params.set('explore_q',query)
 if(validGroup(group))params.set('explore_group',group)
 return '?'+params
}
export function exploreURL(state,focus){
 const p=new URLSearchParams({view:'Explore'})
 if(ids.has(focus)||focus?.startsWith('record:?view=Technical&'))p.set('explore_focus',focus)
 return encode(p,state)
}
export const usageReturn=params=>exploreURL(readExplore(params),'usage')
export function toolURL(item,state){
 const p=new URLSearchParams(item.href)
 if(item.point==='usage')p.set('explore_from','usage')
 return encode(p,state)
}
export const storageKey=m=>'genora:explore:'+(m.review?.id||m.title||'local')
export function preferences(raw){
 let v
 try{v=JSON.parse(raw)}catch{}
 const clean=a=>[...new Set(Array.isArray(a)?a.filter(x=>ids.has(x)):[])]
 return {favorites:clean(v?.favorites),recent:clean(v?.recent).slice(0,8)}
}
export function remember(pref,key,id){
 if(!ids.has(id))return pref
 const rest=pref[key].filter(k=>k!==id)
 return {...pref,[key]:key==='recent'?[id,...rest].slice(0,8):rest.length===pref[key].length?[...rest,id]:rest}
}
function describe(items,name,plural=name+'s'){
 if(!Array.isArray(items))return name[0].toUpperCase()+name.slice(1)+' data unavailable'
 return items.length?items.length+' '+(items.length===1?name:plural):'No '+plural+' recorded'
}
export function summaries(m){
 const c=m.content||{},r=c.registry,counts=[
  [describe(r?.entries,'entity','entities'),describe(r?.links,'relationship')],
  [describe(c.features??m.features,'feature'),describe(c.assets,'asset')],
  [describe(m.cases,'test case'),describe(c.documents??m.docs,'document')],
  [describe(m.decisions,'decision'),describe(m.lessons,'lesson')],
  [describe(m.implementations,'implementation'),describe(m.endpoints,'API operation')],
  [describe(m.targets,'target'),describe(m.releases,'release')]
 ]
 return counts.map(x=>x.join(' · '))
}
export function signals(m){
 const c=m.content||{},result={}
 function badge(id,n,label){if(n)result[id]=n+' '+label+(n===1?'':'s')}
 badge('04',integrityRows(m).length,'index warning')
 badge('13',c.testing?.matrix?.filter(isCoverageGap).length,'coverage gap')
 badge('14',c.findings?.filter(x=>x.state==='Open').length,'open finding')
 const groups=c.health?.groups
 if(groups?.length){
  for(const g of groups){
   const point=points[g.name]
   if(point&&Array.isArray(g.items)){
    const n=g.items.length
    result[point]=n?n+' check result'+(n===1?'':'s'):g.name==='Architecture'&&!c.architecture?.importsChecked?'No files inspected':'No results recorded'
   }
  }
  result['18']=groups.length+' check area'+(groups.length===1?'':'s')
 }
 if(m.decisions?.length){
  const decisionIds=new Set(m.decisions.map(d=>d.id))
  badge('19',c.memory?.timeline?.filter(x=>decisionIds.has(x.id)).length,'decision event')
  badge('20',m.decisions.length,'decision')
  badge('21',m.decisions.reduce((n,d)=>n+(d.alternatives?.length||0),0),'option')
 }
 badge('22',m.constraints?.length,'constraint')
 badge('23',m.lessons?.length,'lesson')
 badge('24',c.memory?.conflicts?.length,'potential conflict')
 for(const g of c.technical||[])badge(String(g.point),g.items?.filter(x=>x.level==='issue').length,'issue')
 return result
}
const normalize=s=>s.toLowerCase().replace(/&/g,' and ').trim().split(/\s+/).filter(Boolean)
// Match the collections rendered in Testing, including older inventories.
function qualityMatch(m,query){
 const id=query.trim()
 const types=[['case',m.cases],['finding',m.content?.findings],['run',m.runs],['proof',m.evidence]]
 for(const exact of [true,false])for(const [kind,items] of types){
  const item=items?.find(x=>typeof x?.id==='string'&&(exact?x.id===id:x.id.toLowerCase()===id.toLowerCase()))
  if(!item)continue
  const group={case:'Test case',finding:'Finding',run:'Test run',proof:'Evidence'}[kind]
  return {name:[item.id,item.name||item.title||item.ref||item.caseId].filter(Boolean).join(' · '),group,href:testLink(kind,item.id)}
 }
}
function recordTopic(href){
 if(/^\?view=Testing#(case|run|finding|proof)-/.test(href))return '13'
 const p=new URLSearchParams(href)
 if(p.get('view')==='FeaturePassport'&&p.has('feature'))return '07'
 if(p.get('view')==='Technical')return techPoint(p.get('point'))
 if(p.get('view')==='Simulation')return simPoint(p.get('point'))
 if(p.get('view')==='Memory')return memoryPoint(p.get('point'))
 if(p.get('view')==='Assets'&&p.has('as_id'))return '10'
}
export function projectMatchURL(href,state){
 const point=recordTopic(href)
 if(!point||(state.group&&state.group!==(point==='13'?'3':memoryPoint(point)?'4':simPoint(point)?'5':techPoint(point)?'6':'2')))return href
 const [path,hash]=href.split('#')
 const p=new URLSearchParams(path)
 p.set('point',point)
 if(techPoint(point)&&p.has('tech_id'))p.set('tech_from',p.get('tech_id'))
 return encode(p,state)+(hash?'#'+hash:'')
}
// Keep the established keyboard shortcut for tool names. Exact target IDs take priority.
export function preferredTopic(group,query,list,links){
 if(group==='6'&&list.length&&!links.some(hit=>new URLSearchParams(hit.href).get('tech_id')?.toLowerCase()===query.trim().toLowerCase()))return list[0].point
 if(group!=='5'||!list.length)return ''
 const key=query.trim().toLowerCase()
 return links.some(hit=>new URLSearchParams(hit.href).get('id')?.toLowerCase()===key)?'':list[0].point
}
export function exploreResults(m,index,state,pref){
 const {query,group}=state,words=normalize(query)
 const matches=s=>words.every(w=>s.includes(w))
 const scope=group==='recent'?pref.recent:group==='favorites'?pref.favorites:null
 const rank=x=>scope?scope.indexOf(x.point):0
 const eligible=t=>!scope||scope.includes(t.point)
 const groups=directory.filter(g=>scope||!group||group===String(g.i+1)).map(g=>({...g,items:g.items.filter(t=>{
  if(!eligible(t))return false
  if(/^\d{1,2}$/.test(query.trim()))return t.point===query.trim().padStart(2,'0')
  return matches(normalize([g.title,viewLabel(t.view),t.name,t.detail,t.point,t.keywords].join(' ')).join(' '))
 })})).filter(g=>g.items.length)
 const utility=(!group||scope)&&eligible(usage)&&matches(usage.keywords+' '+usage.detail.toLowerCase())?usage:null
 const list=groups.flatMap(g=>g.items).concat(utility?[utility]:[]).sort((a,b)=>rank(a)-rank(b))
 const links=new Map()
 if(words.length&&group==='6'&&!/^\d{1,2}$/.test(query.trim())){
  const exact=x=>Number(x.key.toLowerCase()===query.trim().toLowerCase())
  const results=technicalGroups(m).flatMap(g=>g.items.filter(r=>matchesTechnical(r,query)).map(r=>({...r,topic:g.name})))
  for(const r of results.sort((a,b)=>exact(b)-exact(a)).slice(0,8)){
   const href=technicalURL(r.point,r.key)
   const name=[r.id,r.name!==r.id&&r.name,r.platform,r.data.device,r.environment!==r.name&&r.environment,r.history&&'Earlier run'].filter(Boolean).join(' · ')
   links.set(href,{href,name,group:r.topic})
  }
 }
 if(words.length&&group==='5'&&!/^\d{1,2}$/.test(query.trim())){
  for(const item of findTargets(m.content?.registry?.entries||[],query).slice(0,8)){
   const href=scenarioURL('25',item.id)
   links.set(href,{href,name:[item.id,item.name||item.type].join(' · '),group:'Simulation target'})
  }
 }
 if(words.length&&group==='4'){
  const direct=directResult(m,query)
  if(direct&&memoryPoint(recordTopic(direct.href)))links.set(direct.href,direct)
  if(!links.size&&!/^\d{1,2}$/.test(query.trim()))for(const [type,point] of Object.entries(memoryTypes)){
   for(const x of m[type]||[]){
    if(links.size>=8)break
    if(!x.id||!matches((x.name||'').toLowerCase()))continue
    const href=memoryURL(point,{id:x.id})
    links.set(href,{href,name:[x.id,x.name].join(' · '),group:'Project record'})
   }
  }
 }
 if(words.length&&group==='3'){
  const hit=qualityMatch(m,query)
  if(hit)links.set(hit.href,hit)
 }
 if(words.length&&(!group||group==='1'||group==='2')){
  const direct=directResult(m,query)
  const point=direct&&recordTopic(direct.href)
  if(direct?.href&&(group!=='2'||(point&&point!=='13'&&!memoryPoint(point))))links.set(direct.href,direct)
  if(!group)for(const item of index){
   if(links.size>=8)break
   if(!['Features','Design','Changes','Engineering','Documents'].includes(item.group))continue
   if(!matches(item.keywords)||links.has(item.href)||item.href===usage.href||/^\d{1,2}$/.test(query.trim()))continue
   if(item.group==='Engineering'&&!item.href.startsWith('?view=Integration'))continue
   links.set(item.href,item)
  }
 }
 return {groups,utility,list,personal:!!scope,links:[...links.values()]}
}

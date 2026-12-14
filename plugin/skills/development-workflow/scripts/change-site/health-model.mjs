import {records,caption,healthCounts} from './product-data.mjs'

export const levels={issue:'Issues',review:'Needs review',unknown:'Unknown',verified:'Verified'}
export const points={Documentation:'15',Architecture:'16',Consistency:'17'}
const distinct=xs=>[...new Set(xs.filter(Boolean))]
const push=(map,key,x)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(x)}
const priority=x=>/^P\d+$/i.test(x)?Number(x.slice(1)):Infinity
const severity=x=>({critical:0,high:1,medium:2,low:3})[x?.toLowerCase()]??4
export function compareFindings(a,b){
 return priority(a?.priority)-priority(b?.priority)||severity(a?.severity)-severity(b?.severity)
}
function compare(a,b){
 return Number(b.blocking)-Number(a.blocking)||Object.keys(levels).indexOf(a.level)-Object.keys(levels).indexOf(b.level)||
  compareFindings(a.finding,b.finding)
}

// Build a view over existing checks. Related entities never create extra results.
export function healthIndex(m){
 const c=m.content||{},h=c.health||{},registry=c.registry||{},groups=h.groups||[]
 const entries=records(registry.entries),findings=records(c.findings),runs=records(m.runs),cases=records(m.cases)
 const docs=records(m.docs),byPath=new Map((m.docs||[]).map(d=>[d.path,d]))
 const targets=records(m.targets),features=records(c.features||m.features),evidence=records(m.evidence)
 const objects=records([...(m.incidents||[]),...(m.releases||[]),...(m.screens||[]),...(m.endpoints||[]),...(m.environments||[]),...(m.services||[])])
 const related=new Map(),results=new Map(),changes=new Map(),owners=new Map()
 for(const {from,to,field} of registry.links||[]){
  if(['document','platformId'].includes(field))continue
  push(related,from,to);push(related,to,from)
 }
 for(const r of c.environmentResults||[])push(results,r.caseId,r)
 for(const g of c.changePages?.items||[]){
  for(const id of distinct([...(g.docs||[]),...(g.directIds||[]),...Object.values(g.scope||{}).flat()]))push(changes,id,g)
 }
 for(const f of findings.values()){
  const test=f.regressionCaseId||f.regression?.caseId
  if(test)push(owners,test,f.id)
 }
 const name=id=>caption(features.get(id)||findings.get(id)||cases.get(id)||objects.get(id)||targets.get(id)||entries.get(id))||id
 const duplicates=new Map()
 const rows=groups.flatMap(({name:area,items=[]})=>items.map(item=>{
  const {id,level,message='',code}=item,entry=entries.get(id),finding=findings.get(id),run=runs.get(id),doc=docs.get(id)
  const source=doc||byPath.get(entry?.source)
  const object=finding||run||evidence.get(id)||objects.get(id)
  const caseIds=distinct([...(item.caseIds||[]),run?.caseId,finding?.regressionCaseId||finding?.regression?.caseId])
  const latest=caseIds.flatMap(k=>results.get(k)||[])
  const direct=object?.platformId
  // An individual run or platform-specific finding keeps its own target.
  const outcomes=latest.filter(x=>run?x.runId===id:(!direct||x.platformId===direct)&&(!object?.device||x.device===object.device))
  const platforms=distinct([direct,...outcomes.map(x=>x.platformId),...(related.get(id)||[]).filter(k=>!direct&&targets.has(k))])
  const refs=distinct([...(related.get(id)||[]),...caseIds,...caseIds.flatMap(k=>[...(owners.get(k)||[]),...(c.testing?.caseInfo?.[k]?.featureIds||[])]),
   ...outcomes.map(x=>x.runId),finding?.targetId,item.relatedId]).filter(k=>k!==id)
  const changeList=[...new Set([id,...caseIds].flatMap(k=>changes.get(k)||[]))]
  const title=doc?.title||doc?.label||doc?.path|| (run?[name(run.platformId),run.device,run.environment].filter(Boolean).join(' · '):name(id))||area
  const blocking=!!(finding?.blocking&&finding.state==='Open')
  const label=[finding?.priority,finding?.severity,blocking&&'Blocking'].filter(Boolean).join(' · ')
  const description=message===title?label:code==='empty'?'No description outside data blocks':
   entry?.type==='incidents'?[object?.state,object?.serviceId,object?.environmentId].filter(Boolean).join(' · ')||message:message
  const keyBase=[area,id,item.point||code,item.kind].filter(Boolean).join('/')
  const nth=(duplicates.get(keyBase)||0)+1
  duplicates.set(keyBase,nth)
  const key=nth===1?keyBase:keyBase+'/'+nth
  const search=[area,id,title,doc?.path,doc?.label,message,label,...refs.flatMap(k=>[k,name(k)]),...platforms.map(name),
   ...outcomes.flatMap(x=>[x.environment,x.device,x.result,x.runId,runs.get(x.runId)?.revision,...runs.get(x.runId)?.evidenceIds||[]]),
   ...changeList.flatMap(g=>[g.id,g.title])].filter(Boolean).join(' ').toLowerCase()
  return {...item,key,area,level,title,description,entry,doc,source,finding,blocking,label,run,caseIds,refs,changeList,outcomes,platforms,search}
 })).sort(compare)
 const targetIds=distinct(rows.flatMap(x=>x.platforms))
 return {groups,rows,name,docs,entries,features,targets,targetIds,runs,cases,evidence,findings,registry,counts:healthCounts(rows),
  blockers:new Set(rows.filter(x=>x.blocking).map(x=>x.id)).size}
}

export const defaultArea=point=>Object.keys(points).find(area=>points[area]===point)||''
export function readHealth(p){
 return {level:Object.hasOwn(levels,p.get('level'))?p.get('level'):'',q:p.get('q')||'',area:p.get('area')??(p.get('check')?'':defaultArea(p.get('point'))),
  target:p.get('target')||'',selected:p.get('check')||'',point:p.get('point')||''}
}
export function healthURL(state,origin=new URLSearchParams()){
 const p=new URLSearchParams({view:'Health'})
 for(const k of ['point','level','area','target','q'])if(state[k])p.set(k,state[k])
 // Empty area is an explicit switch to All inside a scoped topic.
 if(!state.area&&defaultArea(state.point))p.set('area','')
 for(const key of ['explore_group','explore_q'])if(origin.get(key))p.set(key,origin.get(key))
 if(state.selected)p.set('check',state.selected)
 return '?'+p
}
export function selectHealth(index,state){
 const term=state.q?.trim().toLowerCase()
 // The document link uses an exact ID. A substring match could select a different file.
 const document=state.area==='Documentation'&&index.docs.get(state.q)
 const matched=index.rows.filter(x=>(document?x.id===document.id:!term||x.search.includes(term))&&
  (!state.target||x.platforms.includes(state.target)))
 const scoped=matched.filter(x=>!state.area||x.area===state.area)
 const visible=scoped.filter(x=>!state.level||x.level===state.level)
 const byArea=new Map()
 for(const row of matched)if(!state.level||row.level===state.level)byArea.set(row.area,(byArea.get(row.area)||0)+1)
 const expanded=visible.find(x=>x.key===state.selected)
 const repeated=visible.filter(x=>x.area==='Documentation'&&x.code==='empty')
 const blocks=[]
 for(const r of visible){
  if(repeated.length>1&&r.area==='Documentation'&&r.code==='empty'){
   if(r===repeated[0])blocks.push(repeated)
  }else blocks.push([r])
 }
 return {visible,byArea,total:scoped.length,counts:healthCounts(scoped),active:expanded||visible[0],expanded,blocks,document:document||null}
}

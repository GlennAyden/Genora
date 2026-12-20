import {states,devices,initialState,variants,named,unique,visibleScreens,views} from './canvas-model.mjs'
import {records} from './product-data.mjs'

export const screenLink=(view,id,params={})=>{
 const query=new URLSearchParams({view})
 if(id)query.set('screen',id)
 for(const [k,v] of Object.entries(params))if(v)query.set(k,v)
 return '?'+query
}

export function preferredVariant(candidates,previous={}){
 const score=x=>Number(x.theme===previous.theme)*2+Number(x.orientation===previous.orientation)
 return candidates.reduce((best,x)=>!best||score(x)>score(best)?x:best,null)
}

// Only the destination owns the view ID. Use matching dimensions, never the
// origin's ID, to carry a preference across a transition.
export function destination(screen,device,state,requested,previous={},source={}){
 const available=devices(screen)
 const explicit=requested&&views(screen).find(x=>x.id===requested)
 const d=explicit?.device||(available.includes(device)?device:available[0]||device||'Desktop')
 const s=explicit?.state||state||initialState(screen,d)
 const candidates=variants(screen,d,s)
 const chosen=explicit||preferredVariant(candidates,previous)
 const differences=[]
 if(requested&&!explicit)differences.push('Requested variant unavailable')
 if(source.platformId&&screen.platformId&&screen.platformId!==source.platformId)differences.push('Target changed')
 if(device&&d!==device)differences.push(device+' → '+d)
 if(!explicit)for(const key of ['theme','orientation']){
  if(previous[key]&&chosen?.[key]!==previous[key])differences.push(previous[key]+' → '+(chosen?.[key]||'unavailable'))
 }
 return {id:screen.id,device:d,state:s,viewId:chosen?.id,notice:differences.join(' · ')}
}

export function journeys(m){
 const screens=m.screens||[],byId=records(screens),mapped=new Set()
 const actions=new Map(),transitions=[]
 for(const a of screens)for(const t of a.actions||[]){
  const edge={from:a,to:byId.get(t.to),action:t}
  if(t.id)actions.set(t.id,edge)
  if(edge.to)transitions.push(edge)
 }
 const flows=(m.flows||[]).map(f=>{
  const start=byId.get(f.startId),steps=(f.actionIds||[]).map(id=>actions.get(id))
  const role=f.roleId?named(m.roles,f.roleId):''
  const selected=visibleScreens(screens,role,f)
  for(const x of selected)mapped.add(x.id)
  const reached=new Set(start?[start.id]:[])
  // Branches and loops are valid. An unreachable origin is a review candidate.
  let size
  do{
   size=reached.size
   for(const t of steps)if(t?.to&&reached.has(t.from.id))reached.add(t.to.id)
  }while(reached.size!==size)
  const incomplete=!start||!steps.length||steps.some(t=>!t?.to||!reached.has(t.from.id)||!selected.includes(t.from)||!selected.includes(t.to))
  return {...f,start,steps,role,incomplete}
 })
 return {flows,transitions,unmapped:screens.filter(x=>!mapped.has(x.id))}
}
export const coverageChecks={
 design:x=>views(x).some(v=>v.design),
 prototype:x=>!!x.codePrototype&&x.prototypeState!=='missing',
 capture:x=>views(x).some(v=>v.actual),
 verified:x=>x.designPhase==='Verified'
}
// A gap means no matching evidence in Studio. It does not infer that a
// legacy project lacks the implementation, or that a visual check failed.
export const screenMetrics=[
 {key:'design',label:'Reference design',gap:'no-design',missing:'No reference design',description:'without a reference design'},
 {key:'prototype',label:'Code prototype',gap:'no-prototype',missing:'No code prototype',description:'without a code prototype'},
 {key:'capture',label:'Implementation capture',gap:'no-capture',missing:'No recorded capture',description:'without a capture'},
 {key:'verified',label:'Visually verified',gap:'unverified',missing:'Unverified'}
]
export const coverageOptions=screenMetrics.flatMap(({key,label,gap,missing})=>[[key,label],[gap,missing]])
const coverageFilters=new Map(screenMetrics.flatMap(({key,gap})=>[
 [key,coverageChecks[key]],[gap,x=>!coverageChecks[key](x)]
]))
export function captureLabel(x){
 if(coverageChecks.capture(x))return 'Captured'
 if(views(x).some(v=>v.captured||v.captureMeta))return 'Capture unavailable'
 return views(x).length?'No capture':'Unknown'
}

export function screenCriteria(m,a){
 const ids=new Set([...(a.criterionIds||[]),...String(a.requirement||'').split(/[,;\s]+/)])
 return (m.criteria||[]).filter(c=>ids.has(c.id))
}
export function screenScope(m,id){
 const a=m.screens.find(x=>x.id===id)
 if(!a)return {id,kind:'screen',missing:true,scope:{screens:[]}}
 const keys=new Set([id,...(a.actions||[]).map(t=>t.id),...screenCriteria(m,a).map(c=>c.id)].filter(Boolean))
 const bindings=(m.bindings||[]).filter(x=>x.screenId===id)
 for(const b of bindings)keys.add(b.id)
 const testing=m.content?.testing
 const tests=(m.cases||[]).filter(c=>[c.targetId,...c.criterionIds||[],...c.relatedIds||[],...testing?.caseInfo?.[c.id]?.relatedIds||[]].some(k=>keys.has(k)))
 const ids=new Set(tests.map(t=>t.id))
 const related=k=>keys.has(k)||ids.has(k)
 const impl=(m.implementations||[]).filter(x=>x.screenIds?.includes(id))
 const endpoints=unique([...impl.flatMap(t=>t.endpointIds||[]),...bindings.flatMap(b=>[b.endpointId,...b.endpointIds||[]]),...(a.actions||[]).map(t=>t.endpointId)])
 const services=unique([...impl.flatMap(t=>t.serviceIds||[]),...(m.endpoints||[]).filter(x=>endpoints.includes(x.id)).map(x=>x.serviceId)])
 const scope={screens:[id],cases:[...ids],bindings:bindings.map(x=>x.id),implementations:impl.map(x=>x.id),endpoints,services,
  entities:unique((m.endpoints||[]).filter(x=>endpoints.includes(x.id)).flatMap(x=>x.entityIds||[])),
  findings:(m.content?.findings||[]).filter(f=>related(f.targetId)||ids.has(f.regressionCaseId||f.regression?.caseId)).map(f=>f.id),
  evidence:unique([...(a.evidenceIds||[]),...(m.evidence||[]).filter(e=>related(e.targetId)).map(e=>e.id)])}
 const impact=testing?.impact
 return {kind:'screen',id,name:a.name,scope,testImpact:impact&&{items:(impact.items||[]).filter(row=>ids.has(row.caseId)),limits:impact.limits}}
}

export function filteredScreens(m,p){
 const unmapped=p.gap==='unmapped'&&new Set(journeys(m).unmapped)
 const covers=coverageFilters.get(p.gap)
 const needle=p.q?.trim().toLowerCase()
 return m.screens.filter(x=>{
  if(p.role&&x.roles?.length&&!x.roles.includes(p.role))return false
  if(p.status&&p.status!==(x.status||'Perlu definisi'))return false
  if(p.target&&x.platformId!==p.target)return false
  if(p.feature&&!x.featureIds?.includes(p.feature))return false
  if(p.phase&&x.designPhase!==p.phase)return false
  if(unmapped&&!unmapped.has(x))return false
  if(covers&&!covers(x))return false
  return !needle||[x.name,x.id,x.requirement,x.route,x.search,...x.criterionIds||[],named(m.targets,x.platformId),...x.roles||[],...x.featureIds||[],...(x.featureIds||[]).map(id=>named(m.features,id))].join(' ').toLowerCase().includes(needle)
 })
}

// Resolve copied URLs independently of in-session transitions. A different
// view must never silently stand in for a stale design/evidence link.
export function canvasSelection(model,selection,params,roles){
 const notes=[],screen=model.screens.find(x=>x.id===selection.id)
 let role=params.get('role')||''
 let flow=model.flows?.find(x=>x.id===params.get('flow'))
 if(role&&!roles.includes(role)){notes.push('Role unavailable · '+role);role=''}
 const owner=flow?.roleId&&named(model.roles,flow.roleId)
 if(owner&&role&&role!==owner)flow=null
 if(!flow&&params.get('flow'))notes.push('Flow unavailable · '+params.get('flow'))
 role=role||(flow&&owner)||''
 if(screen&&!visibleScreens(model.screens,role,flow).includes(screen)){
  notes.push('Filters adjusted to show '+screen.id)
  flow=null
  if(!visibleScreens([screen],role).length)role=''
 }
 let current=selection
 if(selection.id&&!screen)notes.push('Screen not found · '+selection.id+'. Showing the available screens.')
 if(screen){
  const explicit=selection.viewId&&views(screen).find(x=>x.id===selection.viewId)
  const next=destination(screen,selection.device,selection.state,selection.viewId)
  if(next.notice)notes.push(next.notice)
  if(explicit&&selection.state&&selection.state!==next.state)notes.push('Showing variant state · '+next.state)
  if(selection.state&&!explicit&&!states(screen,next.device).includes(selection.state)&&selection.state!==initialState(screen,next.device))
   notes.push('No recorded view for this state · '+selection.state)
  current={...next,notice:''}
 }
 return {role,flow:flow?.id||'',current,message:notes.join(' · ')}
}

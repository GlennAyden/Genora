import {records,groupBy} from './product-data.mjs'
import {activeChange} from './change-model.mjs'

// Index direct neighbours and explicit passport scope once. Never walk through a shared
// service into another feature's tests, findings or changes.
import {derived,neighbors} from './snapshot-index.mjs'
export const featureIndex=m=>derived(m,'features',buildIndex)
function buildIndex(m){
 const c=m.content||{}
 const {index,incoming:byTo,outgoing:byFrom,invalid}=neighbors(m)
 const entities=invalid.length?records((c.registry.entries||[]).filter(Boolean)):index
 const byCase=groupBy(m.runs,'caseId')
 const byFeature=new Map(),byEvent=new Map()
 function add(map,id,g){
  if(!map.has(id))map.set(id,[])
  map.get(id).push(g)
 }
 for(const g of c.changePages?.items||[]){
  for(const id of g.scope?.features||[])add(byFeature,id,g)
  for(const id of g.events||[])add(byEvent,id,g)
 }
 return function index(f,data,cases,runs,findings,platforms){
  const changes=[...new Set([...(byFeature.get(f.id)||[]),...(data.events||[]).flatMap(id=>byEvent.get(id)||[])])]
  const fields=new Map()
  function include(kind,ids=[]){
   for(const id of ids){
    if(!id||fields.has(id))continue
    const item=entities.get(id)
    fields.set(id,{kind:kind||item?.type||'Related',id,name:item?.name})
   }
  }
  for(const g of changes)fields.set(g.id,{kind:'Change',id:g.id,name:g.title})
  for(const x of findings)fields.set(x.id,{kind:'Finding',id:x.id,name:x.name})
  include('Run',[...runs.map(x=>x.runId),...cases.flatMap(id=>(byCase.get(id)||[]).map(r=>r.id))])
  include('Test',cases)
  include('Platform',platforms.map(x=>x.id))
  include('Criterion',f.criteria)
  include('Requirement',f.requirements.map(x=>x.id))
  include('Screen',f.screens)
  include('Operation',f.endpointIds)
  include('Task',f.taskIds)
  include('Role',f.roleIds)
  include('Goal',f.goalIds)
  for(const [kind,ids] of Object.entries(data.scope||{}))if(kind!=='domains'&&Array.isArray(ids))include(kind,ids)
  include('Depends on',data.dependsOn??f.dependsOn)
  include('Used by',data.consumers)
  for(const [key,label] of [['events','Event'],['assetIds','Asset'],['decisions','Decision'],['constraints','Constraint'],['lessons','Lesson']])include(label,data[key])
  include(null,(byFrom.get(f.id)||[]).map(x=>x.to))
  include(null,(byTo.get(f.id)||[]).map(x=>x.from))
  const matches=[...fields.values(),...f.requirements.map(x=>({kind:'Requirement',id:x.id,name:x.text}))]
  const index=[f.id,f.name,f.search,...f.roles,...platforms.map(t=>t.name),
   ...matches.flatMap(x=>[x.id,x.name])].join(' ').toLowerCase()
  return {changes,matches,index}
 }
}

export function matchReason(f,q){
 const text=q?.trim().toLowerCase()
 const contains=value=>typeof value==='string'&&value.toLowerCase().includes(text)
 if(text===f.id.toLowerCase())return 'Exact ID'
 if(!text||contains(f.id)||contains(f.name))return ''
 for(const [label,edges] of [['Depends on',f.needs],['Used by',f.consumers]]){
  const edge=edges?.find(e=>contains(e.id)||contains(e.name))
  if(edge)return [label,edge.id,edge.name!==edge.id&&edge.name].filter(Boolean).join(' · ')
 }
 const criterion=f.criteriaText.find(contains)
 if(criterion)return criterion
 const found=f.matches.find(x=>contains(x.id)||contains(x.name))
 if(found)return [found.kind,found.id,found.name!==found.id&&found.name].filter(Boolean).join(' · ')
 return [f.outcome,...f.roles,...f.platforms.map(t=>t.name)].find(contains)
}

export function changeActivity(changes){
 const ordered=changes.filter(g=>Number.isFinite(Date.parse(g.at))).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 return {latest:ordered[0],active:changes.filter(activeChange)}
}

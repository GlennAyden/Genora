import {graphLayout} from './graph-layout.mjs'
import {balanceRanks} from './canvas-ranks.mjs'
import {routeCanvas} from './canvas-routing.mjs'

const list=value=>Array.isArray(value)?value:[]
const text=value=>typeof value==='string'?value.trim():''
export const certainty=['observed','recorded','candidate','unmapped']
const level=value=>certainty.includes(value)?value:'unmapped'
export const flowKinds={screen:'Screen',component:'Component',event:'Event',action:'Action',api:'API',
 handler:'Handler',service:'Service',query:'Query',table:'Table',branch:'Branch',unknown:'Unknown'}
export const kindName=key=>Object.hasOwn(flowKinds,key)?flowKinds[key]:flowKinds.unknown
export const caption=n=>n.kind==='branch'&&n.outcome?titleCase(n.outcome):
 n.kind==='table'&&n.detail?.startsWith?.('Prisma model')?'Prisma model':
 ['Server Component','Client Component','Server Action'].includes(n.detail)?n.detail:kindName(n.kind)
export const titleCase=value=>text(value).replaceAll(/[_-]/g,' ').replace(/^\w/,c=>c.toUpperCase())
const nodeLimit=44,linkLimit=88

// Only the diagram is windowed. Search and the two adjacency lists always
// address the entire supplied graph, even when a trace exceeds the window.
export function flowIndex(flow,m={}){
 const groups=new Map(list(flow?.code?.rows).filter(n=>n?.groupId&&n.kind==='module').map(n=>[n.path,n.groupId]))
 const rows=list(flow?.nodes),byId=new Map(),duplicate=new Set(),records=new Map(),links=[]
 for(const type of ['screens','actions','components','endpoints','services','implementations','entities','features']){
  for(const r of list(m?.[type]))if(text(r?.id))records.set(r.id,{type,name:text(r.name)})
 }
 for(const raw of rows){
  const id=raw?.id
  if(!text(id))continue
  if(byId.has(id)){duplicate.add(id);continue}
  const label=text(raw.label)||id,recordId=text(raw.recordId),record=records.get(recordId)
  const source=text(raw.source),columns=list(raw.columns).map(text).filter(Boolean)
  const kind=Object.hasOwn(flowKinds,raw.kind)?raw.kind:'unknown'
  byId.set(id,{id,kind,label,recordId,record,source,columns,group:groups.get(source.split('#')[0].replace(/:\d+(?::\d+)?$/,'')),confidence:level(raw.confidence),
   outcome:text(raw.outcome),detail:text(raw.detail),incoming:[],outgoing:[],
   search:[label,kind,id,source,recordId,record?.name,text(raw.detail),text(raw.outcome),...columns].join(' ').toLowerCase()})
 }
 // A repeated ID has no unambiguous endpoint. Don't silently relink it.
 for(const id of duplicate)byId.delete(id)
 const nodes=[...byId.values()],pairs=new Map()
 let skipped=rows.length-nodes.length
 for(const edge of list(flow?.edges)){
  const from=byId.get(edge?.from),to=byId.get(edge?.to)
  if(!from||!to){skipped++;continue}
  const key=JSON.stringify([from.id,to.id]),confidence=level(edge.confidence)
  if(!pairs.has(key)){
   const link={id:'e'+links.length,from:from.id,to:to.id,relations:[],confidence}
   from.outgoing.push(link)
   to.incoming.push(link)
   pairs.set(key,link)
   links.push(link)
  }
  // Parallel evidence uses a single line and keeps each observation in
  // the inspector. The line uses the most cautious evidence classification.
  const link=pairs.get(key)
  if(certainty.indexOf(confidence)>certainty.indexOf(link.confidence))link.confidence=confidence
  const location=Number.isSafeInteger(edge.site?.line)&&Number.isSafeInteger(edge.site?.column)?' · L'+edge.site.line+':'+edge.site.column:''
  const state=['fulfilled','rejected','settled'].includes(edge.site?.state)?' · '+edge.site.state:''
  const wait=edge.site?.awaited===true?' · awaited':''
  const origin=['static','declared','unresolved'].includes(edge.provenance?.origin)?edge.provenance.origin:undefined
  link.relations.push({origin,label:(text(edge.label)||titleCase(edge.kind)||'Connection')+state+wait+location,confidence})
 }
 // Suggestions are supplied by the scanner. Never join unrelated siblings
 // or treat a partial path in an old export as a complete chain.
 const observations=new Map()
 for(const e of list(flow?.observations?.links).slice(0,1024)){
  if(!e||!Number.isInteger(e.status)||e.status<100||e.status>599||!['consistent','conflict','unverified'].includes(e.result))continue
  if(!observations.has(e.branch))observations.set(e.branch,[])
  observations.get(e.branch).push({status:e.status,result:e.result,
   reviewer:/^reviewer-\d{1,4}$/.test(e.reviewer)?e.reviewer:undefined})
 }
 const suggestions=new Map()
 let omitted=0
 for(const path of list(flow?.paths)){
  const ids=list(path?.nodes)
  if(ids.length<2||ids.some((id,i)=>!byId.has(id)||i&&!pairs.has(JSON.stringify([ids[i-1],id])))){
   omitted++
   continue
  }
  const conditions=new Map()
  for(const row of list(path.conditions))if(text(row?.arm)&&ids.includes(row.at))conditions.set(row.at,text(row.arm))
  const suggestion={observations:observations.get(path.trace?.branch)||[],steps:ids.map(id=>byId.get(id)),confidence:level(path.confidence),conditions}
  for(const id of new Set(ids)){
   if(!suggestions.has(id))suggestions.set(id,[])
   suggestions.get(id).push(suggestion)
  }
 }
 const large=nodes.length>nodeLimit||links.length>linkLimit
 const start=nodes.find(n=>n.kind==='screen'&&n.outgoing.length)||nodes.find(n=>n.outgoing.length)||nodes[0]
 const limits=list(flow?.limits).map(text).filter(Boolean)
 if(flow?.observations?.reviews?.length)limits.push('Local observation discrepancies · '+flow.observations.reviews.length+' checks to review.')
 if(flow?.observations?.unmatched?.length)limits.push('Unmatched local observations · '+flow.observations.unmatched.length+'. Check target, revision and path.')
 if(skipped)limits.push(skipped+' ambiguous or incomplete map '+(skipped===1?'entry was':'entries were')+' omitted.')
 if(omitted)limits.push(omitted+' incomplete path '+(omitted===1?'suggestion was':'suggestions were')+' omitted.')
 const counts={flowNodes:rows.length,flowEdges:list(flow?.edges).length}
 if(Array.isArray(flow?.paths))counts.paths=flow.paths.length
 for(const key of ['selected','inspected','symbols','relations']){
  const value=flow?.analysis?.[key]
  if(Number.isSafeInteger(value)&&value>=0)counts[key]=value
 }
 const scope=['repository','mapped sources'].includes(flow?.analysis?.scope)?flow.analysis.scope:undefined
 const revision=/^[\da-f]{64}$/.test(flow?.code?.revision||'')?flow.code.revision:undefined
 const evidenceRevision=/^[\da-f]{64}$/.test(flow?.evidence?.revision||'')?flow.evidence.revision:undefined
 const languages=list(flow?.analysis?.languages).filter(row=>row&&text(row.name)&&text(row.ext)).map(row=>{
  const count=n=>Number.isSafeInteger(n)&&n>=0?n:null
  return {name:text(row.name),ext:text(row.ext),parser:text(row.parser)||'unavailable',
   selected:count(row.selected),parsed:count(row.parsed),declarations:count(row.declarations),
   calls:count(row.calls),unresolved:count(row.unresolved),framework:text(row.framework)||'not evaluated'}
 })
 return {counts,languages,scope,revision,evidenceRevision,partial:flow?.analysis?.partial===true,nodes,byId,links,suggestions,limits,large,defaultId:large?start?.id:undefined}
}

export function flowSearch(model,query){
 const words=text(query).toLowerCase().split(/\s+/).filter(Boolean)
 return words.length?model.nodes.filter(n=>words.every(part=>n.search.includes(part))):model.nodes
}

// Separate searches keep the other consumers of a shared table out of
// a screen's trace. Expand both sides by distance, including cyclic links.
export function flowTrace(model,id,direction='both',pinned){
 if(!model.byId.has(id))return {nodes:new Set(model.byId.keys()),links:new Set(model.links.map(e=>e.id))}
 const nodes=new Set([id]),links=new Set(),queue=[]
 if(direction!=='downstream'&&pinned?.to===id&&model.byId.get(id).incoming.includes(pinned)){
  nodes.add(pinned.from);links.add(pinned.id)
 }
 if(direction!=='downstream')queue.push({id,side:'incoming',seen:new Set([id])})
 if(direction!=='upstream')queue.push({id,side:'outgoing',seen:new Set([id])})
 for(const step of queue){
  const {side,seen}=step
  for(const edge of model.byId.get(step.id)[side]){
   links.add(edge.id)
   const next=side==='incoming'?edge.from:edge.to
   if(seen.has(next))continue
   nodes.add(next)
   seen.add(next)
   queue.push({id:next,side,seen})
  }
 }
 return {nodes,links}
}

function windowed(model,trace){
 if(!model.large||!trace)return {nodes:model.nodes,links:model.links}
 const ids=new Set()
 for(const id of trace.nodes){
  if(!model.byId.has(id))continue
  ids.add(id)
  if(ids.size===nodeLimit)break
 }
 const links=[],index=new Map(model.links.map(e=>[e.id,e]))
 for(const key of trace.links){
  const edge=index.get(key)
  if(edge&&ids.has(edge.from)&&ids.has(edge.to))links.push(edge)
  if(links.length===linkLimit)break
 }
 return {nodes:[...ids].map(id=>model.byId.get(id)),links}
}

// Reuse the screen map's orthogonal router and crowded-rank rules. Use
// local layout keys so arbitrary external IDs never become Dagre keys.
export function flowFrame(model,trace,vertical=false){
 const {nodes,links}=windowed(model,trace||flowTrace(model))
 if(!nodes.length)return {nodes:[],links:[],width:0,height:0}
 const keys=new Map(nodes.map((n,i)=>[n.id,'n'+i]))
 const width=190,height=94
 const settings={width:vertical?height:width,height:vertical?width:height,ranksep:vertical?62:84,nodesep:vertical?52:68}
 const edges=links.map(e=>({id:e.id,source:keys.get(e.from),target:keys.get(e.to)}))
 const positions=graphLayout(keys.values(),edges,settings)
 const {layout}=balanceRanks([...keys.values()].map(id=>({id})),positions,{...settings,gap:settings.nodesep})
 const cards=nodes.map(node=>{
  const id=keys.get(node.id),point=layout.get(id)
  return {id,node,width,height,position:vertical?{x:point.y,y:point.x}:point}
 })
 const paths=routeCanvas(cards,edges)
 const lines=links.map(edge=>({edge,...paths.get(edge.id)}))
 const pad=28
 // Include outer tracks and self-loops in Fit, not just the rectangles.
 const all=cards.flatMap(({position:p})=>[p,{x:p.x+width,y:p.y+height}])
 for(const row of lines)all.push(...row.points)
 const x=all.map(p=>p.x),y=all.map(p=>p.y)
 const dx=pad-Math.min(...x),dy=pad-Math.min(...y)
 return {nodes:cards,links:lines,dx,dy,width:Math.ceil(Math.max(...x)+dx+pad),height:Math.ceil(Math.max(...y)+dy+pad)}
}

export function flowCounts(model,frame){
 return {...model.counts,visibleNodes:frame.nodes.length,visibleLinks:frame.links.length}
}

// Collapsing a group changes only the visible window. Keep each hidden
// connection discoverable, without inventing shortcuts across hidden nodes.
export function foldMap(index,collapsed,active){
 const counts=new Map(),hidden=new Set()
 for(const node of index.nodes){
  const key=node.group||kindName(node.kind)
  counts.set(key,(counts.get(key)||0)+1)
  if(collapsed.has(key)&&node.id!==active)hidden.add(node.id)
 }
 const groups=[...counts].filter(([,count])=>count>1)
 if(!hidden.size)return {model:index,groups,hidden,links:[]}
 const links=[],visible=[]
 for(const edge of index.links)(hidden.has(edge.from)||hidden.has(edge.to)?links:visible).push(edge)
 const nodes=index.nodes.filter(n=>!hidden.has(n.id))
 return {model:{...index,nodes,links:visible,byId:new Map(nodes.map(n=>[n.id,n]))},groups,hidden,links}
}

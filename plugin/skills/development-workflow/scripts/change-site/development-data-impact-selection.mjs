import {intent} from './development-data-context.mjs'
import {refs} from './development-data-path-stages.mjs'

// Keep the stored direction even when tracing backwards to a consumer. Each
// object is visited once per direction; cycles and parallel links stay listed.
const nodeBudget=2048,edgeBudget=8192,viaBudget=32768
export function traceImpact(graph,roots,context){
 const outgoing=new Map(),incoming=new Map()
 function index(map,id,edge){
  if(!map.has(id))map.set(id,[])
  map.get(id).push(edge)
 }
 for(const edge of graph.edges){
  index(outgoing,edge.from.id,edge)
  if(edge.directed)index(incoming,edge.to.id,edge)
  else index(outgoing,edge.to.id,edge)
 }
 const ids=new Set(),paths=[]
 let truncated=false,budget=viaBudget
 function add(id){
  if(!graph.nodes.has(id))return false
  if(ids.has(id))return true
  if(ids.size>=nodeBudget){truncated=true;return false}
  ids.add(id)
  return true
 }
 const starts=roots.filter(r=>add(r.id))
 for(const direction of ['outgoing','incoming']){
  const forward=direction==='outgoing',links=forward?outgoing:incoming
  const seen=new Set(starts.map(r=>r.id))
  const queue=starts.map(start=>({start,end:start,via:[],confirmed:graph.nodes.get(start.id).confirmed}))
  for(let i=0;i<queue.length;i++){
   const here=queue[i]
   for(const edge of links.get(here.end.id)||[]){
    const end=forward&&edge.from.id===here.end.id?edge.to:edge.from
    if(seen.has(end.id)||!add(end.id))continue
    seen.add(end.id)
    const confirmed=here.confirmed&&edge.confirmed
    const length=here.via==null?Infinity:here.via.length+(here.start===here.end?0:1)
    const via=length>budget?null:length?[...here.via,here.end]:[]
    const path={start:here.start,end,via,direction,confirmed}
    queue.push(path)
    if(via){budget-=length;paths.push(path)}
    else truncated=true
   }
  }
 }
 // Scoped records without a verified path are context only, never new seeds.
 for(const id of context)add(id)
 const nodes=[...graph.nodes.values()].filter(n=>ids.has(n.id))
 const all=graph.edges.filter(e=>ids.has(e.from.id)&&ids.has(e.to.id))
 const edges=all.slice(0,edgeBudget)
 if(edges.length!==all.length){
  truncated=true
  // No route can be claimed if its backing edge was omitted.
  paths.length=0
 }
 return {nodes,edges,paths,truncated,excluded:all.length-edges.length}
}

function scenarioFor(page){
 if(!page.canSimulate)return null
 const proposed=page.nodes.filter(n=>n.confidence==='proposed').map(n=>n.ref)
 const gaps=page.coverage.issues.filter(i=>['missing','unconfirmed','truncated','unresolved'].includes(i.code))
 return {source:page.roots[0]??null,baseRevision:page.revision,proposed,assumptions:page.assumptions,
  gaps,affected:refs([...page.roots,...page.paths.filter(p=>p.confirmed).map(p=>p.end)])}
}

export function selectImpactAnalysis(page,options={}){
 const prev=options.reset?{}:page.selection
 const filter=options.reset?'all':options.filter??prev.filter??'all'
 const viewMode=(options.viewMode??prev.viewMode)==='list'?'list':'map'
 const requested=options.reset?null:Object.hasOwn(options,'focus')?options.focus:prev.focus
 const id=typeof requested==='string'?requested:requested?.id
 const visible=page.nodes.filter(n=>filter==='all'||(filter==='review'?n.needsReview:
  n.targets.some(t=>t.platformId===filter))).map(n=>n.ref)
 const ids=new Set(visible.map(n=>n.id))
 const focus=visible.find(r=>r.id===id&&(!requested?.kind||requested.kind===r.kind))??null
 const edgeIds=page.edges.filter(e=>ids.has(e.from.id)&&ids.has(e.to.id)&&
  (filter==='all'||filter==='review'||!e.target||e.target.platformId===filter)).map(e=>e.id)
 const stale=options.baseRevision!=null&&page.revision!==options.baseRevision
 const simulate=!options.reset&&(options.simulate??!!page.scenario)
 const scenario=simulate&&!stale?scenarioFor(page):null
 const reason=stale?'The revision changed. Reopen the simulation.':
  simulate&&!scenario?'A current, traceable source is required to simulate impact.':
  !visible.length&&page.nodes.length?'No objects match this filter.':
  id!=null&&!focus?'The selected object is no longer visible.':null
 const target=page.targets.find(t=>t.platformId===filter)?.platformId
 const risk=page.work?intent('impact-risk',{change:page.work.id,focus:focus?.id,target}):null
 const selection={focus,visible,visibleIds:[...ids],filter,filters:['all',...page.targets.map(t=>t.platformId),'review'],
  edgeIds,viewMode,risk,reason}
 return {...page,selection,scenario,actions:{...page.actions,risk}}
}

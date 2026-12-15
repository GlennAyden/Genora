// Each suggestion describes a single path through the static graph. Do not
// concatenate sibling effects, documented steps or opposite outcomes into
// a sequence. Applications may take other paths at runtime.
const types={screen:'handler',component:'handler',event:'event',action:'handler',handler:'handler',
 api:'request',service:'service',query:'query',unknown:'handler'}
function step(node,entity){
 const {label,source}=node
 const kind=node.kind==='branch'?(['error','throw'].includes(node.outcome)?'error':
  node.outcome==='condition'?'handler':'response'):types[node.kind]
 if(!kind)return
 return {kind,label,...source?{source}:{},...node.kind==='query'&&node.action?{action:node.action}:{},
  ...entity?.recordId?{entityId:entity.recordId}:{}}
}

export function executionPaths(nodes,edges,starts,limits,confidence){
 const out=[],next=new Map(),bound=new Set()
 for(const edge of edges){
  if(edge.kind==='documented'||edge.kind==='reference')continue
  if(!next.has(edge.from))next.set(edge.from,[])
  next.get(edge.from).push(edge)
  if(['dispatch','render','binding'].includes(edge.kind))bound.add(edge.to)
 }
 let remaining=12000,visits=40000
 const capped=()=>out.length>=1200||remaining<=0||visits<=0
 function walk(node,trail,arms,level){
  if(capped())return
  visits--
  if(trail.length>=48||trail.includes(node.id)){
   limits.add('Cyclic or deep paths shortened. Inspect the graph for all recorded edges.')
   return
  }
  const ids=[...trail,node.id]
  const downstream=next.get(node.id)||[]
  // A UI trigger starts a new invocation. Rendering a form never runs its action.
  if(downstream.length){
   for(const e of downstream){
    if(capped())break
    const to=nodes.get(e.to)
    if(!to||to.kind==='event')continue
    walk(to,ids,e.label&&e.kind!=='storage'?[...arms,{at:node.id,arm:e.label}]:arms,confidence(level,e.confidence,to.confidence))
   }
   return
  }
  if(ids.length<2||node.kind==='component')return
  if(remaining<ids.length){remaining=0;return}
  const entity=node.kind==='table'?node:undefined
  const executionPath=ids.map(id=>step(nodes.get(id),entity)).filter(Boolean)
  remaining-=ids.length
  out.push({from:ids[0],to:node.id,nodes:ids,confidence:level,...arms.length?{conditions:arms}:{},executionPath})
 }
 for(const id of starts){
  if(capped())break
  const n=nodes.get(id)
  if(!n||bound.has(id)&&n.kind!=='event')continue
  walk(n,[],[],n.confidence)
 }
 if(capped())limits.add('Execution path budget reached. The canvas retains the individual connections.')
 return out
}

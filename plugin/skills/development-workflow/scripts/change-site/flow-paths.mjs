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

export function executionPaths(nodes,edges,starts,limits,confidence,primary=starts){
 const out=[],next=new Map(),bound=new Set()
 for(const edge of edges){
  if(edge.kind==='documented'||edge.kind==='reference')continue
  if(edge.kind==='event'&&!primary.has(edge.to))continue
  if(!next.has(edge.from))next.set(edge.from,[])
  // A UI trigger starts a new invocation. Rendering a form never runs its
  // action, nor does the presence of a trigger make the form a leaf.
  const to=nodes.get(edge.to)
  if(to&&to.kind!=='event')next.get(edge.from).push(edge)
  if(['dispatch','render','binding'].includes(edge.kind))bound.add(edge.to)
 }
 let remaining=12000,visits=40000
 const capped=()=>out.length>=1200||remaining<=0||visits<=0
 // Yield once per visit, including dead ends. A dense cyclic branch must
 // not spend all the work budget before another operation gets a turn.
 function* walk(node,trail,arms,level,downstream=next.get(node.id),sites=[]){
  if(trail.length>=48||trail.includes(node.id)){
   limits.add('Cyclic or deep paths shortened. Inspect the graph for all recorded edges.')
   yield
   return
  }
  const ids=[...trail,node.id]
  if(downstream){
   yield
   for(const e of downstream){
    const to=nodes.get(e.to)
    yield* walk(to,ids,e.label&&e.kind!=='storage'?[...arms,{at:node.id,arm:e.label}]:arms,confidence(level,e.confidence,to.confidence),undefined,e.site?[...sites,e.site]:sites)
   }
   return
  }
  if(ids.length<2||node.kind==='component'){
   yield
   return
  }
  const entity=node.kind==='table'?node:undefined
  const executionPath=ids.map(id=>step(nodes.get(id),entity)).filter(Boolean)
  yield {from:ids[0],to:node.id,nodes:ids,confidence:level,...sites.length?{sites}:{},...arms.length?{conditions:arms}:{},executionPath}
 }
 const deferred=[]
 let pending=[]
 for(const id of starts){
  const n=nodes.get(id)
  if(!n||bound.has(id)&&n.kind!=='event')continue
  // Two operations on the same button deserve independent turns while
  // retaining the real trigger and edge in both paths.
  const jobs=primary.has(id)?pending:deferred
  if(n.kind==='event'){
   for(const e of next.get(id)||[])jobs.push(walk(n,[],[],n.confidence,[e]))
  }else jobs.push(walk(n,[],[],n.confidence))
 }
 // Background callbacks use only the remaining path budget.
 while((pending.length||deferred.length)&&!capped()){
  if(!pending.length)pending=deferred.splice(0)
  const share=Math.max(1,Math.min(48,Math.floor(visits/pending.length)))
  const more=[]
  for(const cursor of pending){
   if(capped())break
   for(let work=0;work<share;work++){
    const {value,done}=cursor.next()
    if(done)break
    visits--
    if(value){
     if(value.nodes.length>remaining){remaining=0;break}
     remaining-=value.nodes.length
     out.push(value)
    }
    if(value||work===share-1){
     more.push(cursor)
     break
    }
   }
  }
  pending=more
 }
 if(capped())limits.add('Execution path budget reached. The canvas retains the individual connections.')
 return out
}

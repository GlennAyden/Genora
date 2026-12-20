// Paths retain the stored edge direction even when traced from consumer to caller.
// An unknown link from an older export is still inspectable as a relation.
// Only known invocation and outcome kinds can enter an execution candidate.
const invocation=new Set(['dispatch','render','handle','call','callback','request','branch','query','storage','enqueue','transaction'])
const weakness=['observed','recorded','candidate','unmapped']
export function codePaths(index,from,to,{direction='forward',mode='structure',depth=12,kind='',page=0}={}){
 if(!['forward','reverse'].includes(direction)||!['structure','execution','related'].includes(mode))
  throw Error('Use forward or reverse and structure, execution or related.')
 depth=Number(depth)
 if(!Number.isInteger(depth)||depth<1||depth>48)throw Error('Depth must be between 1 and 48.')
 const reverse=direction==='reverse',src=reverse?'to':'from',dst=reverse?'from':'to'
 const byId=new Map(index.nodes.map(n=>[n.id,n]))
 const kinds=new Set(kind.split(',').filter(Boolean))
 const out=new Map()
 for(const edge of index.edges){
  if(edge.directed===false||!byId.has(edge.from)||!byId.has(edge.to))continue
  if(mode==='structure'&&edge.origin==='flow')continue
  if(mode==='execution'&&(!(edge.origin==='flow'||edge.flow)||!invocation.has(edge.kind)))continue
  if(kinds.size&&!kinds.has(edge.kind))continue
  if(!out.has(edge[src]))out.set(edge[src],[])
  out.get(edge[src]).push(edge)
 }
 const result={mode,direction,depth,status:'unreachable in scope',paths:[],truncated:false,
  scope:mode==='execution'?'Static execution candidates. Events start independent invocations. No runtime evidence.':
   mode==='structure'?'Structural dependencies only. No execution order.':'All directed connections. No execution order.'}
 const reasons=new Set()
 const cut=reason=>{reasons.add(reason);result.truncated=true}
 if(!byId.has(from)||!byId.has(to))return {...result,status:'missing endpoint'}
 if(from===to)return {...result,status:'same endpoint'}
 const queue=[{ids:[from],steps:[]}],distance=new Map([[from,0]])
 let budget=20000,seenPaths=0
 for(const path of queue){
  const {ids,steps}=path,current=ids.at(-1)
  if(current===to){
   if(seenPaths++<page*8)continue
   if(result.paths.length===8){cut('path count');result.more=true;break}
   const alternatives=[]
   let weakest='observed'
   for(const edge of steps){
    for(const other of out.get(edge[src])||[]){
     if(other!==edge&&alternatives.length>=12){cut('alternatives');break}
     if(other!==edge)alternatives.push({from:other.from,to:other.to,kind:other.kind,label:other.label,target:byId.get(other[dst]).label})
    }
    for(const level of [edge.confidence,byId.get(edge.from).confidence,byId.get(edge.to).confidence])
     if(weakness.indexOf(level)>weakness.indexOf(weakest))weakest=level
   }
   const walk=steps.map((edge,i)=>({at:ids[i],next:ids[i+1],via:edge.kind,
    from:edge.from,to:edge.to,orientation:reverse?'incoming':'outgoing',step:i}))
   result.paths.push({nodes:ids.map(id=>byId.get(id)),steps,walk,weakest,alternatives})
   continue
  }
  if(budget<0||steps.length>=distance.get(to))continue
  for(const edge of out.get(current)||[]){
   if(--budget<0){cut('edge budget');break}
   const id=edge[dst]
   if(ids.includes(id)||distance.get(id)<steps.length+1)continue
   if(steps.length>=depth){if(!distance.has(id))cut('depth');continue}
   distance.set(id,steps.length+1)
   queue.push({ids:[...ids,id],steps:[...steps,edge]})
  }
 }
 if(!result.paths.length&&index.limits?.length)cut('incomplete source coverage')
 if(result.truncated){
  result.reasons=[...reasons]
  result.scope+=' Search incomplete ('+result.reasons.join(', ')+'). Missing paths remain undetermined.'
 }
 if(result.paths.length)result.status='found'
 else if(seenPaths&&page)result.status='no more paths'
 else if(result.truncated)result.status='limit reached'
 return result
}

// Adapted from Graphify 0.9.130 cluster.py, _stable_partition_graph and
// community_member_sigs. Copyright 2026 Safi Shamsi and the Graphify
// contributors. Apache-2.0. See SCANNER-NOTICES.md. Modified for Genora
// module IDs. The bounded local modularity pass below is original.
import {createHash} from 'node:crypto'

function groupId(members){
 const hash=createHash('sha256')
 for(const id of members)hash.update(id).update('\0')
 return 'GRP-'+hash.digest('hex').slice(0,16)
}

// A group is a structural hint. Only this temporary projection is undirected.
// Each module pair votes once, regardless of repeated imports and call sites.
export const groupWeights={import:1,call:4,data:2,ownership:3}
export function groupingContext(model,flow){
 const ownership=new Map(),data=new Map()
 const known=new Set((model?.features||[]).map(f=>f.id))
 const path=s=>typeof s==='string'?s.split('#')[0].replace(/:\d+(?::\d+)?$/,'').replaceAll('\\','/').replace(/^\.\//,''):''
 const mark=(map,file,id)=>{
  if(!file||!id)return
  if(!map.has(file))map.set(file,new Set())
  map.get(file).add(id)
 }
 for(const row of [...model?.screens||[],...model?.endpoints||[],...model?.services||[]])
  for(const id of row.featureIds||[])if(known.has(id))mark(ownership,path(row.source),id)
 const nodes=new Map(flow.nodes.map(n=>[n.id,n]))
 for(const edge of flow.edges)if(edge.kind==='storage'&&['recorded','observed'].includes(edge.confidence)&&nodes.get(edge.to)?.kind==='table')
  mark(data,path(nodes.get(edge.from)?.source),edge.to)
 return {ownership,data}
}
function common(sets,a,b){
 if(!sets?.has(a)||!sets.has(b))return []
 return [...sets.get(a)].filter(id=>sets.get(b).has(id)).sort()
}
// Shared records strengthen an existing link. They never create a clique.
export function codeGroups(graph,owner,profile,context){
 const modules=new Map(),pairs=new Map(),callers=new Map()
 for(const row of graph.nodes.values())if(row.kind==='module')modules.set(row.path,row.id)
 const ids=[...modules.values()].sort()
 const neighbors=new Map(ids.map(id=>[id,new Map()]))
 for(const e of graph.edges){
  if(e.candidate||!e.directed||!['call','import','new','jsx','tag'].includes(e.kind))continue
  const x=graph.nodes.get(e.from).path,y=graph.nodes.get(e.to).path
  const a=modules.get(x),b=modules.get(y)
  if(a&&b&&a!==b&&(owner?.(x)??graph.nodes.get(a).product)===(owner?.(y)??graph.nodes.get(b).product)){
   const key=[a,b].sort().join('\0')
   if(!pairs.has(key))pairs.set(key,new Set())
   pairs.get(key).add(e.kind==='import'?'import':'call')
   if(!callers.has(b))callers.set(b,new Set())
   callers.get(b).add(a)
  }
 }
 // A popular import-only link remains inspectable, with zero partition
 // influence. A direct call, a common owner or a data tie stays weighted.
 const hubs=new Set([...callers].filter(([,users])=>users.size>=3).map(([id])=>id))
 const links=[]
 for(const pair of [...pairs.keys()].sort()){
  const [a,b]=pair.split('\0')
  const x=graph.nodes.get(a).path,y=graph.nodes.get(b).path
  const features=common(context?.ownership,x,y),tables=common(context?.data,x,y)
  const channels=pairs.get(pair)
  if(features.length)channels.add('ownership')
  if(tables.length)channels.add('data')
  const kinds=[...channels].sort()
  const weight=kinds.reduce((total,k)=>total+groupWeights[k],0)
  const sharedImport=weight===groupWeights.import&&(hubs.has(a)&&callers.get(a).has(b)||hubs.has(b)&&callers.get(b).has(a))
  links.push({a,b,kinds,weight,...sharedImport&&{sharedImport:true},...features.length&&{features},...tables.length&&{tables}})
  neighbors.get(a).set(b,sharedImport?0:weight)
  neighbors.get(b).set(a,sharedImport?0:weight)
 }
 const degree=new Map(ids.map(id=>[id,[...neighbors.get(id).values()].reduce((n,w)=>n+w,0)]))
 // Unrelated components must never change a local gain or partition.
 const mass=new Map(),componentById=new Map(),roots=[]
 let components=0,isolated=0,largest=0
 for(const start of ids){
  if(componentById.has(start))continue
  const connected=new Set([start])
  for(const id of connected){
   for(const other of neighbors.get(id).keys())connected.add(other)
  }
  components++
  if(connected.size===1)isolated++
  largest=Math.max(largest,connected.size)
  const root={id:'CMP-'+groupId([...connected].sort()).slice(4),size:connected.size,groups:[]}
  roots.push(root)
  for(const id of connected){
   componentById.set(id,root)
  }
 }
 // Keep a zero-weight hub out of the denominator as well as the votes.
 for(const start of ids){
  if(mass.has(start))continue
  const cluster=new Set([start])
  let total=0
  for(const id of cluster){
   total+=degree.get(id)
   for(const [other,w] of neighbors.get(id))if(w)cluster.add(other)
  }
  for(const id of cluster)mass.set(id,total)
 }
 const label=new Map(ids.map(id=>[id,id]))
 const volume=new Map(ids.map(id=>[id,degree.get(id)]))
 // Scale modularity by total degree to compare integer gains exactly.
 for(let pass=0;pass<10;pass++){
  let moved=false
  for(const id of ids){
   const links=neighbors.get(id),k=degree.get(id),old=label.get(id)
   if(!k)continue
   volume.set(old,volume.get(old)-k)
   const votes=new Map()
   for(const [other,w] of links){
    if(!w)continue
    const g=label.get(other)
    votes.set(g,(votes.get(g)||0)+w)
   }
   const score=g=>(votes.get(g)||0)*mass.get(id)-k*volume.get(g)
   let next=old
   for(const g of votes.keys())if(score(g)>score(next))next=g
   moved||=next!==old
   label.set(id,next)
   volume.set(next,volume.get(next)+k)
  }
  if(!moved)break
 }
 // A shared dependency with equally strong ties across consumer clusters
 // belongs to neither by default. Decide all ties from the same partition.
 const shared=[]
 for(const [id,users] of callers){
  if(users.size<2||new Set([...users].map(u=>label.get(u))).size<2)continue
  const weights=new Map()
  for(const [u,w] of neighbors.get(id))if(w)weights.set(label.get(u),(weights.get(label.get(u))||0)+w)
  const sorted=[...weights.values()].sort((a,b)=>b-a)
  if(sorted.length>1&&sorted[0]===sorted[1])shared.push(id)
 }
 for(const id of shared)label.set(id,Symbol(id))
 const groups=new Map()
 for(const id of ids){
  const g=label.get(id)
  if(!groups.has(g))groups.set(g,[])
  groups.get(g).push(id)
 }
 const rows=[...groups.values()].map(members=>({
  id:groupId(members),members,bridges:members.filter(id=>[...neighbors.get(id).keys()].some(n=>label.get(n)!==label.get(id)))
 }))
 for(const row of rows){
  const root=componentById.get(row.members[0])
  row.component=root.id
  root.groups.push(row.id)
  const refinement=refineGroup(row.members,neighbors)
  if(refinement)row.refinement=refinement
 }
 const connectors=[]
 for(const id of [...callers.keys()].sort()){
  const consumers=[...callers.get(id)].sort()
  if(consumers.length<2||new Set(consumers.map(u=>label.get(u))).size<2)continue
  const active=consumers.filter(u=>neighbors.get(id).get(u)>groupWeights.import)
  connectors.push({id,consumers,role:active.length?'shared dependency':'common import',active})
 }
 const owners=ids.flatMap(module=>{
  const assigned=context?.ownership?.get(graph.nodes.get(module).path)
  return assigned?.size?[{module,features:[...assigned].sort()}]:[]
 })
 if(profile)Object.assign(profile,{owners,connectors,hierarchy:roots,method:'connected components / weighted modularity / strong links',modules:ids.length,components,largest,isolated,pairs:pairs.size,links,weights:groupWeights,
  groups:rows.length,bridges:rows.reduce((n,g)=>n+g.bridges.length,0)})
 return rows
}

export function refineGroup(members,neighbors){
  // Refine weakly joined groups only when at least two cores remain.
  if(members.length<4)return
  const remaining=new Set(members),parts=[]
  for(const start of members){
   if(!remaining.delete(start))continue
   const part=new Set([start])
   for(const id of part)for(const [other,w] of neighbors.get(id))
    if(w>=groupWeights.call&&remaining.delete(other))part.add(other)
   const members=[...part].sort()
   parts.push({id:groupId(members),members})
  }
  if(parts.filter(part=>part.members.length>1).length>=2)
   return {minimumWeight:groupWeights.call,parts}
}

// Compare suggestions only. The project remains the authority on ownership.
export function groupChanges(before,after){
 function memberships(summary){
  if(!Array.isArray(summary?.groups))return
  const table=new Map()
  for(const group of summary.groups){
   if(!Array.isArray(group?.members)||typeof group.id!=='string'||!/^GRP-[0-9a-f]{16}$/.test(group.id))return
   for(const id of group.members){
    if(table.has(id)||typeof id!=='string'||!/^SYM-[0-9a-f]{20}$/.test(id))return
    table.set(id,group.id)
   }
  }
  return table
 }
 const a=memberships(before),b=memberships(after)
 if(!a||!b)return {status:'unavailable'}
 const changes=[]
 for(const id of [...new Set([...a.keys(),...b.keys()])].sort())
  if(a.get(id)!==b.get(id))changes.push({module:id,before:a.get(id),after:b.get(id)})
 return {status:'suggestions',count:changes.length,changes:changes.slice(0,250),omitted:Math.max(0,changes.length-250)}
}

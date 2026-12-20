// Adapted from Graphify 0.9.130 affected.py (affected_nodes) and analyze.py
// (god_nodes). Copyright 2026 Safi Shamsi and the Graphify contributors.
// Apache-2.0. See SCANNER-NOTICES.md. Modified for Genora: explicit direction,
// bounded witnesses, separate technical reach and recorded regression plans.
// Reuse the caller walk for the file report and the interactive projection.
export function traceIncoming(queue,reverse,visit){
 for(const row of queue)for(const edge of reverse.get(row.id)||[])visit(row,edge)
}

export function consumerWalk(index,selected){
 const reverse=new Map(),degree=new Map(),byId=new Map(index.nodes.map(n=>[n.id,n]))
 function link(map,k,v){if(!map.has(k))map.set(k,new Set());map.get(k).add(v)}
 const files=selected.kind==='module'
 for(const e of index.edges){
  if(e.directed===false||['contains','reference','documented'].includes(e.kind))continue
  if(e.kind==='import'&&!files)continue
  link(reverse,e.to,e)
  if(e.kind!=='import'&&e.kind!=='owns'&&e.from!==e.to&&[e.from,e.to].every(x=>byId.get(x)?.kind!=='module')){
   link(degree,e.from,e.to);link(degree,e.to,e.from)
  }
 }
 // Studio restores lazy flow links after the structural ones. Keep tie
 // breaking independent of the serialization order in either reader.
 const cmp=(a,b)=>a<b?-1:a>b?1:0
 for(const [key,rows] of reverse)if(rows.size>1)
  reverse.set(key,[...rows].sort((a,b)=>cmp(a.from,b.from)||cmp(a.kind,b.kind)||cmp(a.confidence,b.confidence)))
 const reached=new Map(),queue=[],limits=new Set(index.limits)
 const add=(id,distance,via)=>{
  if(!byId.has(id))return
  const prior=reached.get(id)
  if(prior){
   if(via&&prior.distance===distance&&prior.via!==via.to){
    const alternatives=prior.alsoVia??=[]
    if(!alternatives.some(x=>x.via===via.to)){
     if(alternatives.length<8)alternatives.push({via:via.to,relation:via.kind,confidence:via.confidence})
     else limits.add('More parallel consumer paths exist. Only eight alternatives per consumer are shown.')
    }
   }
   return
  }
  if(reached.size>=12000){limits.add('Consumer limit reached. Narrow the product scope.');return}
  const row={id,distance,direction:via?'upstream':'origin',...via?{via:via.to,relation:via.kind,confidence:via.confidence,
   reason:via.kind+' → '+via.to,...via.evidence?.length?{site:via.evidence[0]}:{}}:{}}
  reached.set(id,row);queue.push(row)
 }
 add(selected.id,0)
 if(files)for(const n of index.nodes)if(n.path===selected.path)add(n.id,0)
 traceIncoming(queue,reverse,(row,e)=>add(e.from,row.distance+1,e))
 return {byId,degree,reached,queue,limits,files}
}

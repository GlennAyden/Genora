// Adapted from Graphify 0.9.130 build.py (edge_evidence, _fold_also_seen).
// Copyright 2026 Safi Shamsi and the Graphify contributors, Apache-2.0.
// Modified: use Genora symbol IDs, explicit direction and per-site evidence.
// See SCANNER-NOTICES.md. The existing syntax data remains the only inventory.
import {codeGroups} from './code-groups.mjs'
const key=values=>JSON.stringify(values)
const cmp=(a,b)=>a<b?-1:a>b?1:0
const insert=(map,k,v)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(v)}
export function symbolGraph(syntax,owner,context){
 const {symbols=[],calls=[],imports=[]}=syntax||{}
 const nodes=new Map(),duplicates=new Set(),problems=new Set()
 for(const s of symbols){
  if(!s?.id||duplicates.has(s.id))continue
  if(nodes.has(s.id)){nodes.delete(s.id);duplicates.add(s.id);problems.add('Duplicate symbol identity');continue}
  nodes.set(s.id,s)
 }
 const grouped=new Map()
 function link(e,kind){
  if(!nodes.has(e.from)||!nodes.has(e.to)){problems.add('Missing symbol endpoint');return}
  const directed=e.directed!==false
  const [from,to]=!directed&&cmp(e.from,e.to)>0?[e.to,e.from]:[e.from,e.to]
  const condition=e.condition??e.conditions??null
  const group=key([from,to,kind,directed,condition])
  if(!grouped.has(group))grouped.set(group,{from,to,kind,directed,condition,sites:new Map()})
  const {sites}=grouped.get(group)
  if(e.confidence==='candidate')grouped.get(group).candidate=true
  const source=nodes.get(e.from)
  for(const ev of [e,...(Array.isArray(e.alsoSeen)?e.alsoSeen:[])]){
   const path=ev.path||e.path||source.path,line=ev.line??e.line??source.line,column=ev.column??e.column??source.column
   const range=Number.isInteger(ev.endLine)&&Number.isInteger(ev.endColumn)?{endLine:ev.endLine,endColumn:ev.endColumn}:{}
   const id=key([path,line,column,range.endLine,range.endColumn])
   if(!sites.has(id))sites.set(id,{path,line,column,...range,bases:new Set()})
   const base=ev.reason||e.reason||source.language||'syntax'
   sites.get(id).bases.add(key([base,ev.importLine??e.importLine??null]))
  }
 }
 for(const s of nodes.values())if(s.parentId)
  link({from:s.parentId,to:s.id,path:s.path,line:s.line,column:s.column,reason:'declaration'},'contains')
 for(const e of calls)link(e,e.kind||'call')
 for(const e of imports)if(e.to)link(e,e.typeOnly?'import-type':'import')
 const edges=[],incoming=new Map(),outgoing=new Map()
 for(const id of [...grouped.keys()].sort()){
  const {sites,...item}=grouped.get(id)
  const evidence=[...sites.values()].sort((a,b)=>cmp(a.path,b.path)||a.line-b.line||a.column-b.column||(a.endLine??0)-(b.endLine??0)||(a.endColumn??0)-(b.endColumn??0))
   .map(e=>({...e,bases:[...e.bases].sort().map(k=>{
    const [reason,importLine]=JSON.parse(k)
    return {reason,...importLine?{importLine}:{}}
   })}))
  const edge={...item,evidence}
  edges.push(edge)
  if(item.directed){
   insert(outgoing,item.from,edge)
   insert(incoming,item.to,edge)
  }
 }
 const counts={}
 for(const edge of edges)counts[edge.kind]=(counts[edge.kind]||0)+1
 const summary={nodes:nodes.size,relations:edges.length,byKind:counts,
  sites:edges.reduce((n,e)=>n+e.evidence.length,0),unresolvedCalls:syntax?.unresolved?.length||0,
  unresolvedImports:imports.filter(i=>!i.to).length,limits:[...problems].sort()}
 const graph={nodes,edges,outgoing,incoming,summary}
 summary.groups=codeGroups(graph,owner,summary.groupProfile={},context)
 return graph
}

import {serialize,deserialize} from 'node:v8'
import {validateGraph} from './graph-validation.mjs'

// The outer file is always authenticated in full. Individual evidence rows
// stay serialized until a matching node or a traversal needs that page.
function owners({edges,unresolved}){
 const ids=new Set()
 for(const e of edges){ids.add(e.from);ids.add(e.to)}
 for(const u of unresolved)ids.add(u.from)
 return [...ids]
}
export function pageRelations(edges,unresolved){
 const pages=[]
 for(let i=0;i<Math.max(edges.length,unresolved.length);i+=128){
  const part={edges:edges.slice(i,i+128),unresolved:unresolved.slice(i,i+128)}
  pages.push({owners:owners(part),bytes:serialize(part)})
 }
 return {pages}
}
export function readPages(part,nodes,id){
 if(!part.pages)return {...part,loaded:1,total:1}
 const keys=new Set(nodes.map(n=>n.id)),result={edges:[],unresolved:[],loaded:0,total:part.pages.length}
 for(const row of part.pages){
  if(id&&!row.owners.includes(id))continue
  const item=deserialize(row.bytes)
  validateGraph('relations',item,keys)
  if(JSON.stringify(owners(item))!==JSON.stringify(row.owners))throw Error('Invalid page ownership. Run a fresh scan.')
  result.edges.push(...item.edges)
  result.unresolved.push(...item.unresolved)
  result.loaded++
 }
 return result
}

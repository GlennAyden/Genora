import {graphStore} from './graph-store.mjs'
import {graphInputs} from './graph-identity.mjs'
import {graphProjection} from './graph-projection.mjs'
import {readPages} from './graph-pages.mjs'
import {searchCode} from './code-search.mjs'
import {codeIndex} from './code-index.mjs'

export function graphSession(root,opts,inv,storage={}){
 const store=graphStore(root,opts,storage)
 const capture=()=>graphInputs(root,opts,inv?.revision)
 const initial=storage.enabled===false||process.env.GENORA_GRAPH_CACHE==='off'?{state:'disabled'}:capture()
 const valid=()=>{
  inv?.verifySource()
  return initial.state==='ready'&&JSON.stringify(capture().identity)===JSON.stringify(initial.identity)
 }
 function publish(scan){
  if(initial.state!=='ready')return {state:initial.state}
  try{
   if(!valid())return {state:'source changed'}
   const index=codeIndex(scan,undefined,opts.model,root,inv?.revision)
   const data=graphProjection(initial.identity,index,scan)
   if(!data)return {state:'unsupported input'}
   if(!store.save(data,initial.identity))return {state:'not stored'}
   return {state:'stored',revision:index.revision,generation:data.generation}
  }catch{return {state:'unavailable'}}
 }
 function load(query,v={}){
  if(initial.state!=='ready')return {state:initial.state}
  const graph=store.load(initial.identity)
  if(graph.state!=='ready')return graph
  try{
   const index={revision:graph.header.revision,...graph.read('catalog'),edges:[],unresolved:[]}
   const all=!query||v.to!==undefined||v.impact
   const selected=all?undefined:searchCode(index,query,v).selected
   let pages
   if(all||selected){
    const {loaded,total,edges,unresolved}=readPages(graph.read('relations'),index.nodes,selected?.id)
    index.edges=edges;index.unresolved=unresolved
    pages={loaded,total}
   }
   const scan=!query||v.impact||v.budget!==undefined||v.delta?graph.read('impact'):{}
   if(!valid())return {state:'source changed'}
   return {state:'ready',index,scan,generation:graph.generation,sections:graph.loaded(),pages}
  }catch{return {state:'invalid graph'}}
 }
 return {load,publish}
}

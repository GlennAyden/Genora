import {readPages} from './graph-pages.mjs'
import {cacheStore,cacheLimit} from './scan-cache-store.mjs'
import {scopeKey} from './scan-incremental.mjs'
import {inspectEnvelope} from './graph-format.mjs'

// Separate namespace, same private profile and authenticated single-slot
// transport. A later successful generation replaces only this product scope.
export const graphSlot=options=>'graph-v1-'+scopeKey(options)
export function graphStore(root,options={},storage={}){
 const disabled=storage.enabled===false||process.env.GENORA_GRAPH_CACHE==='off'
 const writable=!disabled&&storage.readOnly!==true
 const limit=storage.maxBytes===undefined?cacheLimit:Math.min(cacheLimit,storage.maxBytes)
 const store=disabled?null:cacheStore(root,graphSlot(options),storage)
 function load(identity){
  if(!store)return {state:'disabled'}
  const saved=store.load()
  if(saved.state!=='ready')return saved
  try{return inspectEnvelope(saved.value,identity)}
  catch{return {state:'invalid'}}
 }
 function save(data,identity){
  if(!writable||!Number.isSafeInteger(limit)||limit<=0)return false
  try{
   const graph=inspectEnvelope(data,identity)
   if(graph.state!=='ready')return false
   readPages(graph.read('relations'),graph.read('catalog').nodes)
   graph.read('impact')
   if(!store.save(data,{limit,stage:storage.stage}))return false
   store.prune()
   return true
  }catch{return false}
 }
 return {load,save,prune:()=>writable?store.prune():0,clear:()=>writable&&store.clear()}
}

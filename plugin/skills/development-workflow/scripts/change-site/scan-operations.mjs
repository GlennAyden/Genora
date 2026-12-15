// Match within the owning product. A path shared by several actions
// cannot identify a method or a specific business operation on its own.
export const routeKey=path=>String(path||'').split(/[?#]/)[0].replace(/\/(:[\w-]+|\[[^\]]+\])(?=\/|$)/g,'/:').replace(/\/+$/,'')||'/'
function add(map,key,values){
 if(!map.has(key))map.set(key,new Set())
 for(const value of values||[])if(value)map.get(key).add(value)
}

// Feature matching gives a direct ID priority. The canvas also needs
// every recorded consumer of that action, including secondary services.
export function operationReferences(ops){
 const byId=new Map(),reverse=new Map(),duplicates=new Set()
 for(const e of ops){
  if(byId.has(e.id))duplicates.add(e.id)
  byId.set(e.id,e)
  if(Array.isArray(e.actionIds))for(const id of e.actionIds)if(id)add(reverse,id,[e])
 }
 return (action,{includeReverse=false}={})=>{
  const raw=typeof action.api==='string'?action.api.trim():''
  const refs=[...raw.matchAll(/(?:^|[\s,;])(?:(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+)?(\/(?!\/)[^\s,;]+)/gi)]
   .map(([,verb,path])=>({path:routeKey(path),method:(verb||(typeof action.method==='string'?action.method:'')).toUpperCase()}))
  const direct=action.endpointId,identified=direct?[byId.get(direct)]:[]
  if(!direct||includeReverse)for(const endpoint of reverse.get(action.id)||[])
   if(!direct||endpoint.id!==direct)identified.push(endpoint)
  const links=identified.map(endpoint=>{
   // A partial label is not a complete list. Flag direct contradictions
   // and wrong methods on matching paths without discarding other links.
   const id=endpoint?.id||direct
   const relevant=refs.filter(r=>!endpoint?.path||r.path===routeKey(endpoint.path))
   const wrongVerb=relevant.length&&typeof endpoint?.method==='string'&&endpoint.method&&
    relevant.every(r=>r.method&&r.method!==endpoint.method.toUpperCase())
   const conflict=!endpoint||includeReverse&&duplicates.has(id)||!!wrongVerb||!!(direct&&direct===id&&refs.length&&!relevant.length)
   return {id,conflict}
  })
  return {refs,links}
 }
}
export function operationLinks(ops,product){
 const byId=new Map(),byMethod=new Map(),paths=new Map(),registered=new Map()
 const methodKey=(owner,method,path)=>JSON.stringify([owner,typeof method==='string'?method.toUpperCase():null,routeKey(path)])
 const pathKey=(owner,path)=>JSON.stringify([owner,routeKey(path)])
 const conflicts=[]
 const resolve=operationReferences(ops)
 for(const e of ops)if(e.path&&e.method)add(registered,methodKey(product(e),e.method,e.path),[e.id])
 function observe(screen,ids){
  const owner=product(screen)
  for(const action of [...screen.actions||[],...screen.operations||[]]){
   const {refs,links}=resolve(action)
   for(const {id,conflict} of links){
    if(conflict)conflicts.push({screenId:screen.id,actionId:action.id,endpointId:id})
    else add(byId,id,ids)
   }
   for(const {path,method} of refs){
    add(paths,pathKey(owner,path),[method])
    if(method&&!links.length)add(byMethod,methodKey(owner,method,path),ids)
   }
  }
 }
 function match(e,near,scoped){
  if(e.featureIds?.length)return {featureIds:e.featureIds,basis:'recorded'}
  const explicit=new Set(byId.get(e.id))
  if(explicit.size)return {featureIds:[...explicit],basis:'action ID'}
  const owner=product(e)
  const key=methodKey(owner,e.method,e.path)
  const method=e.method&&e.path&&byMethod.get(key)
  if(method?.size&&!(registered.get(key)?.size>1))return {featureIds:[...method],basis:'action'}
  if(method?.size)return {featureIds:[],candidateIds:[...method],basis:'ambiguous action'}
  const observed=e.path&&paths.get(pathKey(owner,e.path))
  if(observed?.has(e.method?.toUpperCase())&&registered.get(key)?.size>1)
   return {featureIds:[],basis:'ambiguous action'}
  if(observed)return {featureIds:[],basis:'unconfirmed method'}
  if(near.length===1&&!scoped)return {featureIds:near,basis:'route group'}
  if(near.length)return {featureIds:[],candidateIds:near,basis:near.length===1?'route suggestion':'ambiguous'}
  return {featureIds:[],basis:'standalone'}
 }
 return {observe,match,conflicts,has:(owner,method,path)=>registered.has(methodKey(owner,method,path))}
}

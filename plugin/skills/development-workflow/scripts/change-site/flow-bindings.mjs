import {operationReferences} from './scan-operations.mjs'

const list=value=>Array.isArray(value)?value:[]
const identifier=/^#?[$_\p{ID_Start}][$\u200c\u200d_\p{ID_Continue}]{0,95}$/u

// Project existing action IDs only. The screen map owns navigation and
// a route mentioned in prose is not an operation or a callable symbol.
export function flowBindings(model,screens,operationTargets,{fn,add,edge,definitions,ref,sourceOf,label,identity,one,ops=model.endpoints}){
 const resolve=operationReferences(list(ops))
 const bindings=new Map(),owners=new Map(),events=new Map(),starts=new Set()
 for(const b of list(model.bindings)){
  if(!b?.screenId||!b.actionId||!screens.has(b.screenId))continue
  const key=ref(b.screenId,b.actionId)
  if(!bindings.has(key))bindings.set(key,[])
  bindings.get(key).push(b)
 }
 for(const [screenId,s] of screens){
  for(const act of [...list(s.actions),...list(s.operations)]){
   if(!act||typeof act!=='object')continue
   const id=typeof act.id==='string'&&act.id||undefined
   if(id)owners.set(id,!owners.has(id)||owners.get(id)===screenId?screenId:null)
   const name=label(act.label)||label(act.name)||id
   const legacy=id?undefined:identity('action',screenId,act.label||name)
   const key=ref(screenId,id||legacy)
   if(!events.has(key))events.set(key,{screenId,id,legacy,name,actions:[]})
   events.get(key).actions.push(act)
  }
 }
 for(const [key,{screenId,id,legacy,name,actions}] of events){
  const duplicate=id&&owners.get(id)===null
  const targets=new Map()
  let unknown
  for(const act of actions){
   const {links,refs}=resolve(act,{includeReverse:true})
   if(refs.length&&!links.length)unknown='Operation not mapped'
   for(const link of links){
    const target=operationTargets.get(link.id)
    if(duplicate&&link.id!==act.endpointId)unknown='Ambiguous action ID'
    else if(link.conflict||!target)unknown='Operation not mapped'
    else targets.set(target,'dispatch')
   }
  }
  for(const b of bindings.get(key)||[]){
   const path=sourceOf(b),handler=label(b.handler)
   const hit=path&&identifier.test(handler)&&one(definitions.get(ref(path,handler)))
   const target=hit&&['function','arrow','method'].includes(hit.kind)&&fn(hit.id)
   if(target){
    if(!targets.has(target))targets.set(target,'binding')
   }else if(handler&&!unknown&&!actions.every(a=>a.to&&screens.has(a.to)))unknown='Handler not mapped'
  }
  if(!targets.size&&!unknown&&!bindings.has(key))continue
  // Reused IDs in legacy screens cannot establish a cross-screen dispatch.
  const recordId=id&&!duplicate&&!screens.has(id)&&!operationTargets.has(id)?id:undefined
  const event=add(recordId||legacy||identity('event',key),'event',name||'Action','recorded',recordId?{recordId}:{})
  if(!event)continue
  edge(screenId,event,'event','recorded')
  for(const [target,kind] of targets)edge(event,target,kind,'recorded')
  if(targets.size)starts.add(event)
  else if(unknown){
   const hole=add(identity('unresolved',event),'unknown',unknown,'unmapped')
   if(hole)edge(event,hole,'dispatch','unmapped')
  }
 }
 return starts
}

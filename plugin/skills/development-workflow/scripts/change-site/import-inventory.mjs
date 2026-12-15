import {posix} from 'node:path'
import {keyOf} from './scan-walk.mjs'
import {routeKey} from './scan-operations.mjs'

// A projection of the existing trace. Never rescan a checkout, emit payloads
// or treat a nested relation field as the name of a physical table.
const maxItems=4000,maxEdges=20000,maxVisits=100000
const sorted=set=>[...set].sort()
const add=(map,key,value)=>{
 if(!key||!value)return
 if(!map.has(key))map.set(key,new Set())
 map.get(key).add(value)
}
const client=/^(?:db|prisma|repository|database|tx|client|constructor|prototype|__proto__)$/i
function componentName(source){
 const base=posix.basename(source,posix.extname(source))
 return base==='index'?posix.basename(posix.dirname(source)):base
}

export function entityInventory({scan,model={},consumers=new Map(),rendered,owner,resolve,stableId}){
 const limits=new Set(),paths=new Map()
 const pathOf=raw=>raw&&resolve(raw)?.path
 const screens=model.screens||[],ops=model.endpoints||[]
 const graph=scan.callGraph||{}
 const functions=new Map((graph.functions||[]).map(f=>[keyOf(f),f]))
 const declared=new Map((scan.declarations||[]).map(d=>[d.id,d]))
 const endpoints=new Map([...scan.operations||[],...ops].map(e=>[e.id,e]))
 let visits=0,links=0
 function visit(){
  if(++visits<=maxVisits)return true
  limits.add('Entity discovery traversal limit reached.')
  return false
 }
 for(const ref of model.codeLayout?.sources||[])add(paths,ref.targetId,pathOf(ref.path))
 function index(items,field,prefix){
  const byId=new Map(),byName=new Map(),byPath=new Map()
  const key=(scope,name)=>JSON.stringify([scope,name.toLowerCase()])
  function record(item){
   if(byId.size>=maxItems){limits.add('Entity inventory limit reached.');return}
   byId.set(item.id,item)
   return item
  }
  for(const row of items||[]){
   if(!row.id||!row.name)continue
   if(byId.size>=maxItems){limits.add('Entity inventory limit reached.');break}
   const refs=paths.get(row.id)
   const source=pathOf(row.source)||(refs?.size===1?[...refs][0]:null)
   const item=record({id:row.id,name:row.name,source,[field]:new Set(),basis:'recorded',confidence:'recorded',recorded:true})
   add(byName,row.name.toLowerCase(),item)
   if(source)add(byPath,source,item)
  }
  const proposals=new Map(),scopes=new Map()
  function link(item,target){
   if(!item||!target||item[field].has(target))return
   if(++links>maxEdges){limits.add('Entity relationship limit reached.');return}
   item[field].add(target)
  }
  function explicit(id,target,path){
   const item=byId.get(id)
   if(!item)return
   link(item,target)
   if(path)add(scopes,id,owner(path))
  }
  function propose(name,source,target,basis,confidence,symbol){
   if(!name||!source||!target||!visit())return
   const scope=owner(source)
   const local=prefix==='CMP-'?byPath.get(source):null
   const existing=(!symbol&&local)||byName.get(name.toLowerCase())
   if(existing?.size){
    const possible=[...existing].filter(row=>row.source?
     (prefix==='CMP-'?row.source===source:owner(row.source)===scope):
     !scopes.has(row.id)||scopes.get(row.id).has(scope))
    if(possible.length){
     // Explicit identities and their links are retained unchanged. Only
     // report a separate proposed link when ownership is unambiguous.
     if(possible.some(row=>row[field].has(target)))return
     const [row]=possible
     if(possible.length!==1||!row.source&&scopes.get(row.id)?.size!==1){
      limits.add('Ambiguous recorded identity needs review.')
      return
     }
     if(++links<=maxEdges)(row.suggestedIds??=new Set()).add(target)
     else limits.add('Entity relationship limit reached.')
     return
    }
   }
   const identity=prefix==='CMP-'?JSON.stringify(symbol?[scope,source,symbol]:[scope,source]):key(scope,name)
   let item=proposals.get(identity)
   if(!item){
    const id=stableId(prefix,identity)
    if(byId.has(id)){limits.add('Candidate ID already in use.');return}
    item=record({id,name,source,[field]:new Set(),basis,confidence,recorded:false})
    if(!item)return
    proposals.set(identity,item)
   }
   if(source<item.source)item.source=source
   if(confidence==='medium')item.confidence='medium'
   link(item,target)
  }
  const rows=()=>[...byId.values()].map(item=>({...item,[field]:sorted(item[field]),
   ...(item.suggestedIds?{suggestedIds:sorted(item.suggestedIds)}:{})})).sort((a,b)=>a.id.localeCompare(b.id,'en'))
  return {explicit,propose,rows}
 }
 const components=index(model.components,'screenIds','CMP-'),entities=index(model.entities,'endpointIds','DB-')
 const pageIds=new Map(),routes=new Map(),known=new Map(screens.map(s=>[s.id,s]))
 for(const screen of screens){
  const path=pathOf(screen.source)
  add(pageIds,path,screen.id)
  if(screen.route)add(routes,routeKey(screen.route),screen.id)
  for(const id of screen.componentIds||[])components.explicit(id,screen.id,path)
 }
 for(const b of model.bindings||[])if(known.has(b.screenId)){
  const path=pathOf(b.source)
  add(pageIds,path,b.screenId)
  for(const id of known.get(b.screenId).componentIds||[]){
   if(!visit())break
   components.explicit(id,b.screenId,path)
  }
 }
 // A source module with several logical screens is not evidence of which
 // screen rendered a child. Prefer the recorded bindings to route guesses.
 const candidates=new Map(),observedRoutes=new Map()
 for(const page of scan.screens||[]){
  if(!page.source)continue
  add(observedRoutes,page.source,page.route||page.id)
  if(!screens.length){add(pageIds,page.source,page.id);continue}
  if(page.route)add(candidates,routeKey(page.route),page.source)
 }
 const assigned=new Set([...pageIds.values()].flatMap(v=>[...v]))
 for(const [route,ids] of routes){
  const files=candidates.get(route)
  if(files?.size===1&&ids.size===1&&!assigned.has([...ids][0]))add(pageIds,[...files][0],[...ids][0])
 }
 for(const [child,parents] of consumers){
  if(!visit())break
  for(const parent of parents){
   if(!visit())break
   if(!child||!parent||child===parent||owner(child)!==owner(parent))continue
   const ids=pageIds.get(parent)
   if(!ids)continue
   // A shared router may be the binding for just the login screen while
   // the other screens bind directly to the pages it dispatches to.
   if(ids.size!==1||observedRoutes.get(parent)?.size>1){
    limits.add('Shared screen module requires component attribution.')
    continue
   }
   const symbols=rendered?.(parent,child)
   if(symbols&&!symbols.size){limits.add('Unresolved component export.');continue}
   for(const target of symbols||['default']){
    if(!visit())break
    const symbol=target==='default'?undefined:target
    const name=symbol||componentName(child)
    if(name&&name!=='.')components.propose(name,child,[...ids][0],'rendered component','high',symbol)
   }
  }
 }
 for(const op of ops)for(const id of op.entityIds||[])entities.explicit(id,op.id,pathOf(op.source))
 for(const entry of graph.entries||[]){
  if(!visit())break
  const op=endpoints.get(entry.id),declaration=declared.get(entry.id)
  if(!op||declaration&&declaration.status!=='matched')continue
  const source=declaration?.source||pathOf(op.source)
  if(!source)continue
  const filtered=Array.isArray(entry.effects)||entry.action||entry.request||entry.filtered!==undefined||!!declaration
  const effects=new Map((entry.effects||[]).map(e=>[e.from,new Set(e.data||[])]))
  for(const key of entry.reachable||[]){
   if(!visit())break
   const fn=functions.get(key)
   if(!fn||!fn.path||owner(source)!==owner(fn.path))continue
   const indexes=effects.get(key)
   if(filtered&&!indexes?.size)continue
   for(const [i,d] of (fn.data||[]).entries()){
    if(!visit())break
    if(filtered&&!indexes.has(i)||d.nested||!d.operation||!d.entity||client.test(d.entity))continue
    if(!/^[A-Za-z_$][\w$]{0,95}$/.test(d.entity))continue
    entities.propose(d.entity,fn.path,entry.id,'traced model access',entry.limits?.length||d.conditional?'medium':'high')
   }
  }
 }
 return {components:components.rows(),entities:entities.rows(),limits:sorted(limits)}
}

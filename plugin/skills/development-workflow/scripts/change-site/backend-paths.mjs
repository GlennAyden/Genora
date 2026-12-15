import {queryAction} from './data-actions.mjs'
import {keyOf,bounds} from './scan-walk.mjs'
import {sourceAllowed} from './source-policy.mjs'

// Project the scanner's existing, operation-specific evidence. The graph is
// a union across selectors. A graph edge alone cannot establish a call,
// a value transfer, successful execution or the order of runtime events.
const maxOperations=2000,maxSteps=80,maxTotal=12000
const maxEffects=512,maxJoins=256
export const maxExtraSteps=maxEffects+maxJoins
const stepLimit='Operation step limit reached.'
const method=/^(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)$/
const pathOK=p=>typeof p==='string'&&p.length<=320&&!/[#\r\n]/.test(p)&&sourceAllowed(p,'checkpoint')
const location=(path,line)=>path+(Number.isSafeInteger(line)&&line>0?':'+line:'')
const httpError=n=>Number.isInteger(n)&&n>=400&&n<600
const conditional=r=>r.conditional||r.conditionLine||r.when?.length?'Conditional ':''
const client=/^(?:db|prisma|database|tx|repository|constructor|prototype|__proto__)$/i

// On overflow reserve complete paths to scoped queries before filling the
// remaining slots with the original detail. The first eligible call to each
// function gives a shortest path, even with cycles and repeated call sites.
// The API summary is intentionally short. The canvas can still use further
// proven chains in the same walk, without serializing another call graph.
function retainQueries(steps,base,entry,visit,budget){
 const room=Math.min(budget,maxEffects)
 const capacity=steps.length-base
 if(capacity<=0)return []
 const original=steps.slice(base),keep=original.some(s=>s.kind==='query')
 // Existing mixed summaries carry useful rejections and return sites.
 // Rebalance a service-only overflow, never evict existing branch evidence.
 if(keep&&!room)return []
 const limit=keep?room:capacity+room
 const parents=new Map([[entry,null]]),connected=new Set([entry])
 const selected=[],seen=new Set(),branches=new Map(),incoming=new Map()
 function pathTo(key){
  const chain=[]
  for(let k=key;!connected.has(k);k=parents.get(k).from)chain.push(parents.get(k))
  return chain.reverse()
 }
 let summary=0
 for(const key of parents.keys()){
  const next=visit(key)
  if(!next)break
  if(room)branches.set(key,next.outcomes)
  for(const query of next.queries){
   const id=JSON.stringify(query)
   if(seen.has(id))continue
   const chain=pathTo(key)
   const total=selected.length+chain.length+1
   if(total>limit||!keep&&total>capacity&&total-summary>room)break
   for(const call of chain){
    connected.add(call.to)
    selected.push(call)
    seen.add(JSON.stringify(call))
   }
   selected.push(query)
   seen.add(id)
   if(!keep&&selected.length<=capacity)summary=selected.length
   if(selected.length===limit)break
  }
  if(selected.length===limit)break
  for(const call of next.calls){
   if(!parents.has(call.to))parents.set(call.to,call)
   else if(room){
    if(!incoming.has(call.to))incoming.set(call.to,new Map())
    const sources=incoming.get(call.to)
    if(!sources.has(call.from))sources.set(call.from,call)
   }
  }
 }
 if(summary){
  const compact=selected.slice(0,summary)
  const used=new Set(compact.map(s=>JSON.stringify(s)))
  for(const s of original){
   if(compact.length===capacity)break
   if(!used.has(JSON.stringify(s)))compact.push(s)
  }
  steps.splice(base,capacity,...compact)
 }
 if(!room)return []
 const existing=new Set(steps.map(s=>JSON.stringify(s)))
 const extra=selected.slice(summary).filter(s=>!existing.has(JSON.stringify(s)))
 // Only show branch outcomes for functions on an actual retained path.
 outcomes:for(const key of connected)for(const s of branches.get(key)||[]){
  if(extra.length>=room)break outcomes
  const id=JSON.stringify(s)
  if(!existing.has(id)){existing.add(id);extra.push(s)}
 }
 // A shortest path proves reachability but can hide a second caller.
 // Preserve joins only from the same filtered operation. Add the entire
 // caller chain or nothing, never an orphan or a duplicate query.
 if(selected.length&&extra.length<budget){
  const links=new Set()
  for(const s of [...steps,...extra])if(s.kind==='service')links.add(JSON.stringify([s.from,s.to]))
  const end=Math.min(budget,extra.length+maxJoins)
  for(const target of connected){
   for(const call of incoming.get(target)?.values()||[]){
    if(extra.length===end)return extra
    if(links.has(JSON.stringify([call.from,call.to])))continue
    const chain=[...pathTo(call.from),call]
    if(extra.length+chain.length>end)continue
    for(const s of chain){
     const pair=JSON.stringify([s.from,s.to])
     connected.add(s.to)
     if(!links.has(pair)){links.add(pair);extra.push(s)}
    }
   }
  }
 }
 return extra
}

// The presence of a consumer must not change the summary or its limits.
export function backendPaths(scan,extraSteps){
 let extraBudget=maxTotal
 const graph=scan.callGraph,operations=[],limits=new Set()
 if(!graph)return {operations,limits:['No static call graph available.']}
 const functions=new Map(),ambiguous=new Set()
 for(const f of graph.functions||[]){
  if(!pathOK(f.path)||!/^[\w$@:.<>-]{1,260}$/.test(f.symbol))continue
  const key=keyOf(f)
  if(functions.has(key))ambiguous.add(key)
  functions.set(key,f)
 }
 for(const key of ambiguous)functions.delete(key)
 const declared=new Map((scan.declarations||[]).map(x=>[x.id,x]))
 const inferred=new Map((scan.operations||[]).map(x=>[x.id,x.method]))
 const ids=new Set()
 let remaining=maxTotal,visits=100000
 function project(row,missing){
  if(!remaining||operations.length>=maxOperations||visits<=0){
   limits.add('Static path budget reached. Narrow the product selection.')
   return false
  }
  if(typeof row.id!=='string'||!/^[\w-]{1,160}$/.test(row.id)||ids.has(row.id)){
   limits.add('Invalid or repeated operation ID.')
   return true
  }
  ids.add(row.id)
  const notes=new Set(),steps=[],seen=new Set()
  operations.push({id:row.id,steps,limits:[]})
  const output=operations.at(-1)
  function append(step){
   if(!remaining||steps.length>=maxSteps){notes.add(stepLimit);return}
   const key=JSON.stringify(step)
   if(seen.has(key))return
   seen.add(key)
   steps.push(step)
   remaining--
  }
  const add=(kind,label,source,detail)=>append({kind,label,source,...detail})
  const entry=functions.get(row.entry)
  // A server page can be a render entry without being an HTTP handler.
  const page=declared.get(row.id)?.status==='page'&&row.entryVia==='page'&&entry&&
   declared.get(row.id).source===entry.path&&/\/page\.[jt]sx?$/.test('/'+entry.path)
  if(!page&&declared.has(row.id)&&declared.get(row.id).status!=='matched'){
   output.limits.push('No unique HTTP declaration. Review the operation source.')
   return true
  }
  if(!entry||missing){
   output.limits.push('Handler unavailable in this scope.')
   return true
  }
  if(row.limits?.length)notes.add('Partial static path. Inspect call graph limits and frontier.')
  const via=row.registration,guard=row.methodGuard
  const verb=inferred.get(row.id)||entry.symbol
  if(page)output.entryKind='page'
  else if(via&&pathOK(via.entry))add('request','Registered HTTP route',location(via.entry,via.entryLine))
  else if(method.test(verb))add('request',verb+' entry',location(entry.path,entry.line))
  if(guard&&pathOK(guard.path))add('middleware','Method or route guard',location(guard.path,guard.line))
  if(row.entryVia==='middleware')add('middleware','Handler wrapper',location(entry.path,entry.line))
  add('handler',page?'Page render':'Entry handler',location(entry.path,entry.line),{to:row.entry})
  if(httpError(via?.throwStatus))add('error','Explicit HTTP rejection '+via.throwStatus,location(entry.path,entry.line))
  if(row.limits?.some(x=>/Shared method without action selector|Selector not proven|outside validated schema|Request selector not proven/.test(x))){
   output.limits=[...notes,'No proven selector. Branch effects withheld.']
   return true
  }

  const base=steps.length
  for(const site of row.callers||[]){
   if(site.shared||site.effectLine||site.eventLine||site.screen!==site.path||!pathOK(site.path)){
    notes.add('Indirect or shared request site requires review.')
    continue
   }
   add('request',conditional(site)+'request site',location(site.path,site.line),{from:site.path,to:row.entry})
  }
  const refs=new Map((row.effects||[]).map(e=>[e.from,e]))
  const scoped=declared.has(row.id)||!!row.effects||row.filtered!==undefined||row.action||row.request
  const targets=row.reachable||[row.entry]
  if(targets.length>bounds.deepVisits)notes.add('Reachability limit reached.')
  const reachable=new Set(targets.slice(0,bounds.deepVisits))
  const excluded=new Set((row.excluded||[]).map(e=>JSON.stringify([e.from,e.to,e.line])))
  function* calls(key,fn){
   for(const c of fn.calls||[]){
    if(!reachable.has(c.to)||!functions.has(c.to)||excluded.has(JSON.stringify([key,c.to,c.line])))continue
    const callback=c.via||c.callbackLine
    yield {kind:'service',label:conditional(c)+(callback?'callback reference':'function call'),
     source:location(fn.path,c.line||fn.line),from:key,to:c.to}
   }
  }
  function active(key,fn,type){
   const all=fn[type]||[]
   if(!scoped)return all
   return (refs.get(key)?.[type]||[]).filter(Number.isSafeInteger).map(i=>all[i]).filter(Boolean)
  }
  function* queries(key,fn){
   for(const d of active(key,fn,'data')){
    if(d.nested){notes.add('Nested fields do not establish a physical table.');continue}
    const action=queryAction(d.operation)
    if((!action&&d.operation!=='upsert')||client.test(d.entity)||!/^[A-Za-z_$][\w$]{0,95}$/.test(d.entity||'')){
     notes.add('Data target or operation not established.')
     continue
    }
    if(d.columnLimit)notes.add('Query field limit reached.')
    const columns=Array.isArray(d.columns)?d.columns.slice(0,96).filter(name=>typeof name==='string'&&/^[A-Za-z_$][\w$]{0,95}$/.test(name)):[]
    const entity=d.entity
    const direction=action==='read'?{from:entity,to:key}:{from:key,to:entity}
    const uncertain=refs.get(key)?.conditionalData?.includes(fn.data.indexOf(d))
    if(uncertain)notes.add('Some query branches depend on unconfirmed input.')
    yield {kind:'query',label:(uncertain?'Conditional ':conditional(d))+entity+'.'+d.operation,
     source:location(fn.path,d.line||fn.line),entity,...(uncertain?{conditional:true}:{}),
     ...(action?{action}:{}),...(columns.length?{columns}:{}),...direction}
   }
  }
  function* outcomes(key,fn){
   for(const r of active(key,fn,'rules')){
    if(!['throw','early return','deny or skip'].includes(r.kind))continue
    const status=httpError(r.status)?r.status:null
    if(status===via?.throwStatus&&key===row.entry&&r.kind==='throw')continue
    const kind=status||r.kind==='throw'?'error':'response'
    yield {kind,label:conditional(r)+r.kind+(status?' · HTTP '+status:''),source:location(fn.path,r.line||fn.line),from:key}
   }
  }
  for(const key of reachable){
   if(--visits<0||steps.length>=maxSteps||!remaining){notes.add(stepLimit);break}
   const fn=functions.get(key)
   if(!fn){notes.add('Unresolved or unavailable function.');continue}
   for(const step of calls(key,fn))append(step)
   for(const step of queries(key,fn))append(step)
   for(const step of outcomes(key,fn))append(step)
  }
  if(notes.has(stepLimit)&&reachable.has(row.entry)){
   const count=steps.length
   const extra=retainQueries(steps,base,row.entry,key=>{
    if(--visits<0)return
    const fn=functions.get(key)
    return {calls:calls(key,fn),queries:queries(key,fn),outcomes:outcomes(key,fn)}
   },Math.min(extraBudget,maxExtraSteps))
   if(extra.length&&extra.length<=extraBudget){
    extraSteps?.set(row.id,extra)
    extraBudget-=extra.length
   }
   remaining+=count-steps.length
  }
  output.limits=[...notes]
  return true
 }
 for(const row of graph.entries||[])if(!project(row,false))break
 for(const row of graph.diagnostics?.missing||[])if(!project(row,true))break
 return {operations,limits:[...limits]}
}

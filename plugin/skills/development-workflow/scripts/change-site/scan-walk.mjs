import {feasible,selectedContext} from './scan-conditions.mjs'
import {forwardInputs,inputState} from './scan-inputs.mjs'

export const keyOf=fn=>fn.path+'#'+fn.symbol
export const bounds={maxDepth:7,maxVisits:96,adaptiveVisits:384,adaptiveDepth:10,broadVisits:512,broadDepth:12,deepVisits:768,deepDepth:16,maxNodes:6000,maxFrontier:5000}
const identity=(key,flags,via,env,conditional)=>JSON.stringify([key,flags,via,env,conditional])
const publicItem=({guards,uncertain,inputs,arity,...item})=>item
const callLimit='Per-operation call limit reached.'
const depthLimit='Call depth limit reached.'
const graphLimit='Function graph limit reached.'
const method=/^(?:GET|PATCH|POST|DELETE|OPTIONS|HEAD|PUT)$/
export function declaredSymbols(op){
 return [...new Set(String(op.handler||'').split(/[\s,;/·|]+/).filter(s=>/^[a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*)?$/.test(s)&&!method.test(s)))].slice(0,32)
}
function verify(symbols,reachable,partial){
 return symbols.map(symbol=>{
  const hits=new Map()
  function hit(fn,line,via){
   const target=keyOf(fn)
   if(!hits.has(target)||!via)hits.set(target,{target,line,...(via?{via}:{})})
  }
  for(const fn of reachable){
   if(fn.symbol===symbol)hit(fn,fn.line,fn.dispatch)
   for(const d of fn.data)if(d.entity+'.'+d.operation===symbol)hit(fn,d.line,fn.dispatch)
  }
  const matches=[...hits.values()]
  if(matches.length!==1)return {symbol,status:matches.length?'ambiguous':partial?'incomplete':'not reached'}
  return {symbol,status:matches[0].via?'callback':'reached',...matches[0]}
 })
}

// Keep the union graph addressable for old readers. Per-operation context,
// frontier and effect references explain exactly which subset was reachable.
export function walkOperation({op,entry,shared,deep,recorded,wrapper,find,services,nodes,frontier}){
 const row={id:op.id,entry:keyOf(entry)}
 const symbols=declaredSymbols(op),request=selectedContext(op)
 let action=request.action
 if(!action&&op.handler&&shared){
  const matches=entry.calls.filter(c=>c.symbol===op.handler)
  const selectors=matches.map(c=>c.when?.filter(t=>t.value&&!t.not&&!t.selector)||[])
  if(matches.length&&selectors.every(r=>r.length===1&&r[0].value===selectors[0][0].value)){
   action=selectors[0][0].value
   row.actionBasis='guarded handler'
  }
 }
 const contextual=action||Object.keys(request).length
 if(action)row.action=action
 if(Object.keys(request).length)row.request=request
 if(wrapper)row.entryVia='middleware'
 const cut=new Set(),seen=new Set(),modules=new Set(),reachable=[],activeLines=new Set()
 const omitted=new Map(),included=new Set(),effects=new Map()
 const queue=[{fn:entry,depth:0,flags:{}}],priority=[]
 let ordinary=0,preferred=0,filtered=0,visits=bounds.maxVisits,depthCap=bounds.maxDepth
 let maxDepthSeen=0,inputScoped=false
 if(!action&&shared&&!Object.keys(request).length)cut.add('Shared method without action selector')
 function gap(edge,reason){
  cut.add(reason)
  if(frontier.length<bounds.maxFrontier)frontier.push({...edge,operationId:op.id,reason})
  else cut.add('Frontier detail limit reached.')
 }
 function effect(fn,active,env,conditional){
  if(!active.data.length&&!active.rules.length)return
  const id=keyOf(fn)
  if(!effects.has(id))effects.set(id,{from:id,data:new Set(),rules:new Set(),direct:new Set()})
  const refs=effects.get(id)
  for(const type of ['data','rules'])for(const item of active[type]){
   const index=fn[type].indexOf(item)
   refs[type].add(index)
   if(type==='data'&&!conditional&&inputState(item,env)!=='conditional')refs.direct.add(index)
  }
 }
 while(preferred<priority.length||ordinary<queue.length){
  const {fn,depth,flags,via,edge,env={},conditional=false}=preferred<priority.length?priority[preferred++]:queue[ordinary++]
  const key=keyOf(fn),contextKey=identity(key,flags,via,env,conditional)
  if(seen.has(contextKey))continue
  // Grow on demand where depth, cross-module work or business declarations
  // justify it. A single large flat helper fan-out stays on the base budget.
  const complex=symbols.length||modules.size>=4||maxDepthSeen>=4
  const broad=modules.size>=32&&maxDepthSeen>=7
  if(seen.size>=visits){
   const cap=deep?bounds.deepVisits:broad?bounds.broadVisits:complex?bounds.adaptiveVisits:bounds.maxVisits
   visits=Math.min(visits*2,cap)
   if(seen.size>=visits){gap(edge,callLimit);continue}
  }
  if(depth>depthCap){
   // A cross-module path may be deep even with very few branches.
   const narrowChain=modules.size>=4&&seen.size<bounds.maxVisits&&maxDepthSeen>=bounds.adaptiveDepth
   depthCap=deep?bounds.deepDepth:broad||narrowChain?bounds.broadDepth:complex?bounds.adaptiveDepth:bounds.maxDepth
   if(depth>depthCap){gap(edge,depthLimit);continue}
  }
  if(!nodes.has(key)&&nodes.size>=bounds.maxNodes){gap(edge||{from:key,line:fn.line},graphLimit);continue}
  seen.add(contextKey);modules.add(fn.path)
  maxDepthSeen=Math.max(depth,maxDepthSeen)
  const selected=fn===entry?action:undefined
  const context=fn===entry?request:undefined
  const possible=item=>{
   const state=inputState(item,env)
   if(state!=='possible')inputScoped=true
   return state!=='excluded'&&feasible(item,selected,flags,context)
  }
  const calls=[]
  const active={...fn,calls:[],data:fn.data.filter(possible),rules:fn.rules.filter(possible),...(via?{dispatch:via}:{})}
  reachable.push(active)
  effect(fn,active,env,conditional)
  if(fn.incomplete&&!fn.skipped?.length)cut.add('Skipped callback or bounded function body')
  for(const item of fn.skipped||[])gap({from:key,...item},item.reason)
  if(contextual&&fn===entry)for(const item of [...active.data,...active.rules])if(item.when)activeLines.add(item.line)
  for(const call of fn.calls){
   const allowed=possible(call)
   if(!allowed)filtered++
   const next=call.unavailable?null:find(call.path,call.symbol)
   if(!next){
    if(allowed)gap({from:key,line:call.line,symbol:call.symbol,...(call.path?{to:call.path+'#'+call.symbol}:{}),
     ...(call.unavailable?{importLine:call.importLine,reasonCode:call.unavailable}:{})},
     call.unavailable==='shadowed-binding'?'Unresolved local binding':call.unavailable==='filtered-path'?'Source excluded by discovery policy':call.unavailable?'Unavailable local import':'Unresolved local call')
    continue
   }
   const {path:_,symbol:__,...site}=call
   const to=keyOf(next),id=key+'|'+call.line+'|'+to
   const link={from:key,to,line:call.line}
   calls.push({...publicItem(site),to})
   if(!allowed){omitted.set(id,link);continue}
   included.add(id)
   active.calls.push({...call,path:next.path,symbol:next.symbol})
   if(contextual&&fn===entry&&call.when)activeLines.add(call.line)
   const forwarded={}
   for(const test of call.flags||[]){
    const value=test.selector?context?.[test.selector]:selected
    if(value!==undefined&&!['__proto__','constructor','prototype'].includes(test.field))
     forwarded[test.field]=(test.value===value)!==!!test.not
   }
   const pending=services.has(next.path)||symbols.includes(next.symbol)?priority:queue
   const dispatch=via||call.via
   const inputs=forwardInputs(fn,call,next,env,entry,op)
   const uncertain=conditional||inputState(call,env)==='conditional'
   if(!seen.has(identity(to,forwarded,dispatch,inputs,uncertain)))
    pending.push({fn:next,depth:depth+1,flags:forwarded,via:dispatch,edge:link,env:inputs,conditional:uncertain})
  }
  if(!nodes.has(key)||nodes.get(key).calls.length<calls.length){
   const {slots,captures,...detail}=fn
   nodes.set(key,{...detail,calls,data:fn.data.map(publicItem)})
  }
 }
 row.budget={mode:deep?'deep':visits>bounds.maxVisits||depthCap>bounds.maxDepth?'adaptive':'base',
  visits,used:seen.size,depth:depthCap,deepest:maxDepthSeen}
 row.reachable=[...new Set(reachable.map(keyOf))]
 if(inputScoped||effects.size&&(recorded||contextual))row.effects=[...effects.values()].map(({from,rules,data,direct})=>{
  const conditionalData=[...data].filter(i=>!direct.has(i))
  return {from,rules:[...rules],data:[...data],...(conditionalData.length?{conditionalData}:{})}
 })
 if(contextual||inputScoped){
  row.lines=[...activeLines].sort((a,b)=>a-b)
  row.filtered=filtered
  row.excluded=[...omitted].filter(([id])=>!included.has(id)).map(([,edge])=>edge)
  if(action&&!entry.selectors?.includes(action))cut.add('Selector not proven in handler')
  if(action&&entry.schemaActions?.includes(action))row.actionBasis='validated schema'
  if(action&&entry.schemaActions&&!entry.schemaActions.includes(action))cut.add('Selector outside validated schema')
  for(const key of Object.keys(request))if(key!=='action'&&!entry.requestSelectors?.[key])cut.add('Request selector not proven in handler')
 }
 if(symbols.length){
  row.handlers=verify(symbols,reachable,cut.size>0)
  if(row.handlers.some(h=>h.status==='callback'))cut.add('Framework dispatch requires review')
  if(row.handlers.some(h=>!['reached','callback'].includes(h.status)))cut.add('Declared handler not verified')
 }
 if(cut.size)row.limits=[...cut]
 return {row,reachable}
}

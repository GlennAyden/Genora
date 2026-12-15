import {queryAction} from './data-actions.mjs'
import {keyOf,bounds} from './scan-walk.mjs'
import {sourceAllowed} from './source-policy.mjs'

// Project the scanner's existing, operation-specific evidence. The graph is
// a union across selectors. A graph edge alone cannot establish a call,
// a value transfer, successful execution or the order of runtime events.
const maxOperations=2000,maxSteps=80,maxTotal=12000
const method=/^(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)$/
const pathOK=p=>typeof p==='string'&&p.length<=320&&!/[#\r\n]/.test(p)&&sourceAllowed(p,'checkpoint')
const location=(path,line)=>path+(Number.isSafeInteger(line)&&line>0?':'+line:'')
const httpError=n=>Number.isInteger(n)&&n>=400&&n<600
const conditional=r=>r.conditional||r.conditionLine||r.when?.length?'Conditional ':''
const client=/^(?:db|prisma|database|tx|repository|constructor|prototype|__proto__)$/i

export function backendPaths(scan){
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
  function add(kind,label,source,detail={}){
   if(!remaining||steps.length>=maxSteps){notes.add('Operation step limit reached.');return}
   const step={kind,label,source,...detail}
   const key=JSON.stringify(step)
   if(seen.has(key))return
   seen.add(key)
   steps.push(step)
   remaining--
  }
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
  for(const key of reachable){
   if(--visits<0||steps.length>=maxSteps||!remaining){notes.add('Operation step limit reached.');break}
   const fn=functions.get(key)
   if(!fn){notes.add('Unresolved or unavailable function.');continue}
   const source=line=>location(fn.path,line||fn.line)
   for(const c of fn.calls||[]){
    if(!reachable.has(c.to)||!functions.has(c.to)||excluded.has(JSON.stringify([key,c.to,c.line])))continue
    const callback=c.via||c.callbackLine
    add('service',conditional(c)+(callback?'callback reference':'function call'),source(c.line),{from:key,to:c.to})
   }
   const active=type=>{
    const all=fn[type]||[]
    if(!scoped)return all
    return (refs.get(key)?.[type]||[]).filter(Number.isSafeInteger).map(i=>all[i]).filter(Boolean)
   }
   for(const d of active('data')){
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
    add('query',(uncertain?'Conditional ':conditional(d))+entity+'.'+d.operation,source(d.line),{
     entity,...(uncertain?{conditional:true}:{}),...(action?{action}:{}),...(columns.length?{columns}:{}),...direction})
   }
   for(const r of active('rules')){
    if(!['throw','early return','deny or skip'].includes(r.kind))continue
    const status=httpError(r.status)?r.status:null
    if(status===via?.throwStatus&&key===row.entry&&r.kind==='throw')continue
    const kind=status||r.kind==='throw'?'error':'response'
    add(kind,conditional(r)+r.kind+(status?' · HTTP '+status:''),source(r.line),{from:key})
   }
  }
  output.limits=[...notes]
  return true
 }
 for(const row of graph.entries||[])if(!project(row,false))break
 for(const row of graph.diagnostics?.missing||[])if(!project(row,true))break
 return {operations,limits:[...limits]}
}

import {sourceAllowed} from './source-policy.mjs'
import {routeKey} from './scan-operations.mjs'
import {strictJSON} from './strict-json.mjs'

// Opt-in precision inside the existing string fields. Never print raw author
// text, inferred request values, hostnames, headers or query strings.
const identifier=/^[A-Za-z_][\w$]{0,95}$/
const primitives=new Set(['string','number','integer','boolean','null','object','array'])
const success=row=>row.statusKnown!==false&&(row.status===undefined||row.status>=200&&row.status<300)
const http=/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/i
const shapeKey=/^([a-zA-Z_][\w$]{0,95})(\?)?$/
const filename=s=>typeof s==='string'&&s.split('#')[0].replace(/:\d+(?::\d+)?$/,'').replaceAll('\\','/').replace(/^\.\//,'')
const pathKey=s=>routeKey(s).replace(/\/\{\w+\}(?=\/|$)/g,'/:')
const same=(x,y)=>x&&y&&x!=='unknown'&&y!=='unknown'&&(x===y||x==='integer'&&y==='number'||x==='number'&&y==='integer')
export function contractShape(text){
 if(typeof text!=='string'||!text.trim()||text.length>8192)return
 const raw=text.trim()
 let pairs
 if(raw.startsWith('{')){
  try{
   const object=strictJSON(raw)
   pairs=Object.entries(object)
  }catch{return}
 }else pairs=raw.split(',').map(part=>part.split(':').map(s=>s.trim()))
 if(!pairs.length||pairs.length>128)return
 const fields=Object.create(null)
 for(const [key,type,...more] of pairs){
  const m=shapeKey.exec(key)
  if(!m||more.length||!primitives.has(type)||Object.hasOwn(fields,m[1]))return
  fields[m[1]]={type,optional:!!m[2]}
 }
 return fields
}
function matchRoute(template,observed){
 if(!template||!observed)return false
 const pieces=pathKey(template).split('/'),actual=pathKey(observed).split('/')
 return pieces.length===actual.length&&pieces.every((s,i)=>s===actual[i]||s===':'&&actual[i])
}
const wildcard=/(?:^|\/)(?:\*[\w-]*|\[\[?\.\.\.[\w-]+\]\]?)(?:\/|$)/
// A URL alone cannot identify a service in another product. Use the exact
// implementation source and declared endpoint IDs, then verify verb and path.
export function serviceTargets(model,routes,owner){
 const local=new Map(),bindings=new Map()
 for(const route of routes){
  const file=route.file??filename(route.source)
  if(file&&!sourceAllowed(file,'checkpoint'))continue
  const product=owner(file||'')
  if(!local.has(product))local.set(product,[])
  local.get(product).push(route)
 }
 for(const impl of model?.implementations||[]){
  if(typeof impl.source!=='string'||!Array.isArray(impl.endpointIds)||!impl.endpointIds.length)continue
  const path=filename(impl.source)
  if(!path||!sourceAllowed(path,'checkpoint'))continue
  if(!bindings.has(path))bindings.set(path,new Set())
  for(const id of impl.endpointIds)bindings.get(path).add(id)
 }
 return file=>{
  const ids=bindings.get(file)
  if(!ids)return local.get(owner(file))||[]
  return [...local.values()].flatMap(group=>group.filter(r=>ids.has(r.id)))
 }
}
export function httpCandidates(options,route,method,provider){
 if(provider){
  const groups=new Map()
  for(const op of options){
   const key=provider(op)
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(op)
  }
  if(groups.size>1){
   const rows=[...groups.values()].map(group=>httpCandidates(group,route,method))
   return Object.fromEntries(['selected','possible','matched'].map(key=>[key,rows.flatMap(row=>row[key])]))
  }
 }
 const possible=options.filter(o=>{
  const template=o.route||o.path||'',hit=wildcard.exec(template)
  if(!hit||o.method?.toUpperCase()!==method)return false
  const prefix=template.slice(0,hit.index)
  if(!prefix)return true
  const parts=pathKey(route).split('/'),expected=pathKey(prefix).split('/')
  return expected.length<=parts.length&&expected.every((p,i)=>p===parts[i]||p===':'&&parts[i])
 })
 const matches=options.filter(o=>!wildcard.test(o.route||o.path)&&matchRoute(o.route||o.path,route))
 const precise=matches.filter(o=>pathKey(o.route||o.path)===pathKey(route))
 const selected=precise.length?precise:matches
 return {selected,possible,matched:selected.filter(o=>o.method?.toUpperCase()===method)}
}
function compareFields(shape,fields,side,emit,detail,readsOnly=false){
 if(!shape||!fields)return
 const request=side==='request'
 for(const [key,{type,optional}] of Object.entries(shape)){
  if(!Object.hasOwn(fields,key)){
   if(!optional&&!readsOnly)emit({...detail,code:side+'-field',level:'review',field:key,expected:type,observed:'not observed',
    message:'Required '+side+' field was not observed in this static shape.'})
   continue
  }
  const observed=fields[key]
  if(observed==='unknown'||same(type,observed))continue
  emit({...detail,code:side+'-type',level:readsOnly?'review':'conflict',field:key,expected:type,observed,
   message:'The recorded '+side+' type differs from the observed '+(readsOnly?'consumer':'payload')+' type.'})
 }
 if(readsOnly)for(const key of Object.keys(fields))if(identifier.test(key)&&!Object.hasOwn(shape,key))
  emit({...detail,code:side+'-consumer',level:'review',field:key,message:(request?'Handler':'Client')+' reads a field outside the declared shape.'})
}
function compareUses(reads,observed,emit,detail){
 if(!reads||!observed.length||observed.some(h=>!h.response))return
 for(const [field,type] of Object.entries(reads)){
  const types=observed.map(h=>h.response[field])
  if(identifier.test(field)&&types.every(t=>!t||t!=='unknown'&&type!=='unknown'&&!same(type,t)))
   emit({...detail,level:'review',field,code:'response-use',message:'No observed successful handler response matches this client field. Check all branches.'})
 }
}

export function httpContracts({model,scan,observations,owner,emit,limit}){
 const contracts=(model.endpoints||[]).filter(e=>e.path?.startsWith('/')&&http.test(e.method))
 const shapes=new Map()
 for(const e of contracts){
  const request=contractShape(e.request),response=contractShape(e.response)
  if(e.request&&!request||e.response&&!response)limit('Some request or response descriptions are prose. Only explicit field shapes are checked.')
  shapes.set(e.id,{request,response})
 }
 const targets=serviceTargets(model,contracts,owner)
 const requests=observations.requests,handlers=observations.handlers.filter(h=>!h.policyOnly&&h.route&&http.test(h.method))
 const links=[]
 let budget=2000000
 const use=n=>{
  budget-=n
  if(budget<0)limit('HTTP comparison limit reached. Review a smaller product scope.')
  return budget>=0
 }
 const group=row=>{
  const name=filename(row.source)
  return !name||sourceAllowed(name,'checkpoint')?owner(name||''):undefined
 }
 const operationsBySource=new Map()
 for(const op of contracts){
  const source=filename(op.source)
  if(!source)continue
  if(!operationsBySource.has(source))operationsBySource.set(source,[])
  operationsBySource.get(source).push(op)
 }
 // Callback candidates never participate in handler presence, successful
 // response comparisons or client/handler conflict detection.
 const forwarded=(observations.forwarded||[]).filter(h=>h.confidence==='candidate'&&h.route&&http.test(h.method))
 for(const observed of [...handlers,...forwarded]){
  if(!use(contracts.length))break
  const direct=operationsBySource.get(observed.path)||operationsBySource.get(observed.handlerPath)||[]
  const local=direct.length?direct:contracts.filter(e=>group(e)===owner(observed.path))
  const {matched,selected}=httpCandidates(local,observed.route,observed.method)
  const detail=observed.handlerPath&&observed.responseLine?
   {path:observed.handlerPath,line:observed.responseLine,registrationPath:observed.path,registrationLine:observed.line}:
   {path:observed.path,line:observed.responseLine||observed.line}
  if(observed.responseColumn)detail.column=observed.responseColumn
  if(observed.conditions)detail.conditions=observed.conditions
  if(observed.confidence==='candidate'&&(!direct.length||matched.length!==1)){
   limit('Some forwarded JSON candidates have no unique matching operation at the recorded source.')
   continue
  }
  if(matched.length!==1){
   if(selected.length&&!matched.length)
    emit({...detail,ids:selected.map(o=>o.id),code:'handler-method',level:'review',message:'This handler method has no matching recorded operation for its route.'})
   else if(matched.length>1){
    limit('Multiple operations share a handler route. Review selector-specific contracts.')
    emit({...detail,level:'review',code:'multiple-targets',ids:matched.map(r=>r.id),message:'Confirm the selector for each operation on this handler.'})
   }
   else if(direct.length===1)
    emit({...detail,ids:[direct[0].id],code:'handler-route',level:'review',message:'This handler route differs from the operation mapped to its source. Check mounts and rewrites.'})
   continue
  }
  const e=matched[0],id=e.id,shape=shapes.get(id)
  detail.ids=[id]
  const outcome=observed.statusKnown===false?'unknown status':
   observed.status>=400?'error response':observed.status>=300?'redirect':
   observed.status<200?'informational':observed.responseLine||observed.response?'success response':'registration only'
  links.push({operationId:id,...detail,role:'handler',method:observed.method,outcome,
   ...(Number.isInteger(observed.status)?{status:observed.status}:observed.responseLine&&observed.statusKnown!==false?{status:200,statusBasis:'default'}:{}),
   ...(observed.confidence?{confidence:observed.confidence}:{}),
   ...(observed.helperPath?{basis:observed.basis,helperPath:observed.helperPath,helperLine:observed.helperLine}:{}),
   ...(observed.response?{responseShape:true,responseFields:observed.response}:observed.responseLine?{shapeUnknown:true}:{})})
  if(observed.confidence==='candidate')continue
  compareFields(shape.request,observed.request,'request',emit,detail,true)
  if(success(observed))
   compareFields(shape.response,observed.response,'response',emit,detail)
 }
 for(const req of requests){
  if(!req.route||!req.method)continue
  if(!use(contracts.length+handlers.length))break
  const product=owner(req.path)
  const local=targets(req.path)
  const {matched,selected,possible}=httpCandidates(local,req.route,req.method,group)
  const provider=matched.length===1?group(matched[0]):product
  const routes=handlers.filter(h=>owner(h.path)===provider)
  const found=httpCandidates(routes,req.route,req.method)
  const row={path:req.path,line:req.line,...req.column?{column:req.column}:{},ids:[]}
  const direct=operationsBySource.get(req.path)||[]
  if(possible.length||found.possible.length){
   limit('A wildcard handler requires routing precedence and service evidence.')
   continue
  }
  // A browser resolves ./api against the deployed page or <base> URL.
  // Retain a possible match, never a contradiction based on that guess.
  if(req.baseRelative||req.confidence==='candidate'){
   limit('Some client path matches require the document base URL.')
   if(matched.length===1)links.push({operationId:matched[0].id,...row,ids:[matched[0].id],role:'client',method:req.method,confidence:'candidate'})
   continue
  }
  const successful=found.matched.filter(success)
  if(matched.length===1){
   const id=matched[0].id
   row.ids=[id]
   links.push({operationId:id,...row,role:'client',method:req.method,
    ...product!==provider&&{consumer:product,provider,confidence:'recorded',basis:'implementation endpoint, method and route'}})
   compareFields(shapes.get(id).request,req.fields,'request',emit,row)
   compareFields(shapes.get(id).response,req.reads,'response',emit,row,true)
  }else if(matched.length>1){
   limit('Matching client route has multiple operations. No selector inferred.')
   emit({...row,level:'review',code:'multiple-targets',ids:matched.map(r=>r.id),message:'Select a service and operation for this call site.'})
  }else if(selected.length||found.selected.length&&!found.matched.length){
   emit({...row,ids:selected.map(o=>o.id),code:'client-method',level:'review',observed:req.method,
    message:'No matching method was found for this client request on the selected route.'})
  }else if(!found.matched.length){
   const ids=direct.length===1?[direct[0].id]:[]
   emit({...row,ids,code:'client-route',level:'review',message:'No matching local operation or handler was observed. Check external services, rewrites and route mappings.'})
  }
  compareUses(req.reads,successful,emit,row)
  if(req.fields&&found.matched.length&&found.matched.every(h=>h.request)){
   for(const [field,type] of Object.entries(found.matched[0].request)){
    if(!identifier.test(field)||found.matched.some(h=>h.request[field]!==type))continue
    const actual=req.fields[field]
    if(!Object.hasOwn(req.fields,field)||actual!=='unknown'&&type!=='unknown'&&!same(type,actual))
     emit({...row,code:'request-use',level:'review',field,message:'Client payload and handler reads differ. Check optional fields and coercion.'})
   }
  }
  if(matched.length&&found.selected.length&&!found.matched.length)
   emit({...row,code:'route-method',level:'review',message:'Client and documentation agree but the observed local handler uses another HTTP method.'})
 }
 for(const r of scan.operationConflicts||[])emit({code:'action-contract',level:'conflict',ids:[r.screenId,r.actionId,r.endpointId].filter(Boolean),message:'The declared screen action contradicts its assigned API operation.'})
 if(!requests.length&&!handlers.length&&contracts.length)limit('No supported literal HTTP exchanges were observed for the recorded contracts.')
 return links
}

import {requestPaths} from './scan-request-path.mjs'

// Only the enumerated dispatch fields can be surfaced. Unknown, conflicting
// and computed values cannot remove an execution path.
export const selectorKey=x=>typeof x==='string'&&/^(?:scope|mode|kind|view|type|intent|action)$/.test(x)
export const selectorValue=x=>typeof x==='string'&&/^[a-zA-Z][\w-]{0,47}$/.test(x)&&
 !/(?:secret|password|bearer|token|credential|private[-_]?key|authorization|never[-_]?leak)/i.test(x)
const verb=/^(?:GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)$/
function assign(result,key,value){
 if(!selectorKey(key))return
 if(!selectorValue(value)||Object.hasOwn(result,key)&&result[key]!==value)result[key]=null
 else result[key]=value
}
function query(result,url){
 if(typeof url!=='string'||!url.includes('?'))return
 for(const [key,value] of new URLSearchParams(url.split('#',1)[0].split('?').slice(1).join('?')))assign(result,key,value)
}
const defined=raw=>Object.fromEntries(Object.entries(raw).filter(([,v])=>v!==null))
export function selectedContext(op){
 const raw={}
 if(op.action)assign(raw,'action',op.action)
 query(raw,op.path)
 const contract=String(op.contract||'').slice(0,8192)
 for(const m of contract.matchAll(/(?:^|[\s,{?&;])["']?(action|scope|mode|kind|view|type|intent)["']?\s*[:=]\s*["']?([a-zA-Z][\w-]{0,47})["']?(?=$|[.,;]?(?:\s|$)|[}&)])/gi))
  assign(raw,m[1].toLowerCase(),m[2])
 return defined(raw)
}

// Keep only immutable, module-level literals. The map stays internal and
// only a matched operation may publish the declaration path and line.
export function requestConstants({words:w,match,values,lines}){
 const found=new Map()
 for(let i=0;i<w.length;i++){
  if(match.get(i)>i){i=match.get(i);continue}
  if(w[i]!=='const'||w[i+2]!=='='||!/^\/api\/[A-Za-z0-9_/-]+$/.test(values.get(i+3)||''))continue
  if(w[i+4]&&w[i+4]!==';'&&!(lines[i+4]>lines[i+3]&&/^(?:export|const|function|import|type|interface)$/.test(w[i+4])))continue
  const name=w[i+1]
  found.set(name,found.has(name)?null:{route:values.get(i+3),line:lines[i],exported:w[i-1]==='export',offset:i+1})
 }
 return found
}

const identifier=/^[A-Za-z_$][\w$]{0,95}$/
function properties({words:w,values,match},start,visit){
 const stop=match.get(start)
 if(w[start]!=='{'||!stop||stop>start+512)return
 for(let j=start+1;j<stop;j++){
  if(['{',','].includes(w[j-1])){
   if(w[j]==='.'||w[j]==='[')return false
   const key=values.get(j)||w[j]
   if(w[j+1]===':')visit(key,j+2)
   else if(selectorKey(key)||key==='method')visit(key,j)
  }
  if(match.get(j)>j)j=match.get(j)
 }
 return true
}
function selectorsAt(tokens,raw,bodyAt){
 const {words:w,match,values,lines}=tokens
 const selectors={},via={},payloadConditions=[]
 query(selectors,raw)
 for(const field of Object.keys(selectors))via[field]='query'
 function payload(at){
  if(w[at]==='JSON'&&w[at+1]==='.'&&w[at+2]==='stringify'&&w[at+3]==='(')at+=4
  // Conditional fields inside a spread affect payload composition, not
  // whether the fetch itself runs. Retain locations, never literal values.
  const stop=match.get(at)
  for(let j=at+1;j<stop&&j<at+512&&payloadConditions.length<12;j++){
   if(w[j]!=='?'||w[j+1]!=='{'||!match.has(j+1))continue
   const fields=[]
   for(let k=j+2;k<match.get(j+1)&&fields.length<12;k++){
    if(match.get(k)>k){k=match.get(k);continue}
    if(['{',','].includes(w[k-1])&&/^[A-Za-z_$][\w$]{0,64}$/.test(w[k])&&[':',',','}'].includes(w[k+1])&&
      !/token|secret|key|password|cookie|authorization|credential/i.test(w[k]))fields.push(w[k])
   }
   if(fields.length)payloadConditions.push({line:lines[j],fields})
  }
  const body={}
  if(!properties(tokens,at,(key,j)=>{
   if(selectorKey(key))assign(body,key,[',','}'].includes(w[j+1])?values.get(j):null)
  }))return
  for(const [key,value] of Object.entries(body)){
   assign(selectors,key,value)
   via[key]=via[key]?'query+body':'body'
  }
 }
 if(bodyAt!==undefined)payload(bodyAt)
 const safe=defined(selectors)
 return {...(payloadConditions.length?{payloadConditions}:{}),...(Object.keys(safe).length?{
  context:safe,via:Object.fromEntries(Object.keys(safe).map(k=>[k,via[k]]))
 }:{})}
}

function argumentsOf({words:w,match},i){
 let open=i+1
 if(w[open]==='<'){
  let depth=1
  for(open++;open<i+80&&w[open]&&depth;open++){
   if(w[open]==='<')depth++
   if(w[open]==='>')depth--
  }
 }
 const end=match.get(open)
 if(w[open]!=='('||!end)return
 let comma=open+1
 while(comma<end&&comma<open+100&&w[comma]!==',')comma=match.get(comma)>comma?match.get(comma)+1:comma+1
 if(comma!==end&&w[comma]!==',')return
 return {first:open+1,comma,second:comma+1<end?comma+1:undefined,end}
}

// Keep the route, method and body from a single invocation together. An
// unresolved selector can never be used as a specific action at the endpoint.
export function requestReader(tokens,functions,importOffsets,imports){
 const {words:w,lines,values,match}=tokens
 const routes=requestConstants(tokens),requests=[],pending=[],calls=new Map(),executions=new Map(),hooks=new Map()
 function observe(i,scope,context,nested){
  const name=w[i],member=['.','?.'].includes(w[i-1])
  const action=name==='useAdminAction'&&!member,hook=/^use(?:Admin)?Data$/.test(name)
  const ref=!member&&imports.get(name)
  if(ref?.path&&/^use[A-Z]/.test(ref.symbol)&&!/^use(?:Admin)?(?:Action|Data)$/.test(ref.symbol)&&
   importOffsets.get(name)<i&&w[i+1]==='(')hooks.set(name,ref)
  const execute=member&&name==='execute'&&identifier.test(w[i-2])
  const local=!member&&functions.has(name)
  const request=action||hook||name==='fetch'||member&&verb.test(name.toUpperCase())
  if(!execute&&!local&&!request)return
  const args=argumentsOf(tokens,i)
  if(!args)return
  if(member&&request&&name!=='fetch'&&(!values.has(args.first)||args.comma!==args.first+1))return
  const effect=nested.find(c=>c.effect)
  const site={i,scope,...args,context:effect?{...context,effectLine:effect.line}:{...context}}
  if(execute||local){
   const list=execute?executions:calls,key=execute?w[i-2]:name
   if(!list.has(key))list.set(key,[])
   list.get(key).push(site)
  }
  if(request)pending.push({...site,action,hook})
 }
 function finish(){
  if(!pending.length&&!hooks.size)return {routes,requests,hooks}
  const {resolve,positions,local,invalid}=requestPaths(tokens,routes,importOffsets)
  for(const name of hooks.keys())if(invalid.has(name))hooks.delete(name)
  // One level of direct calls to an unshadowed helper. Read only an
  // unchanged first parameter, never type annotations or default values.
  function forwarded(site,at){
   const {scope}=site,p=scope?.paramsOpen
   if(!p||!identifier.test(w[at])||w[p+1]!==w[at]||![':',',',')'].includes(w[p+2]))return []
   if(functions.get(scope.fn.symbol)!==scope.fn||local(scope.fn.symbol,site.i)!==scope.offset)return []
   if(positions(w[at]).some(j=>j>p+1&&j<scope.stop&&j!==at&&w[j+1]!==':'))return []
   return (calls.get(scope.fn.symbol)||[]).filter(c=>local(scope.fn.symbol,c.i)===scope.offset&&
    (c.i<scope.start||c.i>=scope.stop)&&c.first<c.comma)
  }
  function expand(site){
   const {i,first,comma,second,action,hook}=site
   const paths=resolve(first,comma)
   if(!paths.length)return
   let method=action?undefined:hook||w[i]==='fetch'?'GET':w[i].toUpperCase(),arg,body,seen=false
   if((action||w[i]==='fetch')&&second!==undefined){
    if(!properties(tokens,second,(key,j)=>{
     if(key==='method'){
      method=undefined
      if(!seen)arg=j
      else arg=undefined
      seen=true
     }
     if(key==='body'&&!action)body=j
    })||![',',')'].includes(w[match.get(second)+1]))return
   }else if(!action&&!hook&&['POST','PUT','PATCH'].includes(method))body=second
   if(arg!==undefined&&[',','}'].includes(w[arg+1]))method=values.get(arg)?.toUpperCase()
   function emit(path,method,call=site,bodyAt=body){
    if(!verb.test(method)||((hook||action)&&path.route&&!path.route.startsWith('/api/')))return
    const {raw,guard,positive,...route}=path
    requests.push({line:lines[i],...route,method,...site.context,...call.context,
     ...(call!==site?{invocationLine:lines[call.i]}:{}),
     ...selectorsAt(tokens,raw,bodyAt),owner:call.scope?.fn.symbol})
   }
   if(!action){
    for(const path of paths){
     if(method)emit(path,method)
     else if(arg!==undefined&&[',','}'].includes(w[arg+1]))for(const c of forwarded(site,arg))
      if(c.comma===c.first+1)emit(path,values.get(c.first)?.toUpperCase(),c)
    }
    return
   }
   // Mutations require both the hook binding and an observed execute().
   // Equal ternary guards pair branches. No defaults or Cartesian products.
   if(w[i-3]!=='const'||w[i-1]!=='='||arg===undefined)return
   const binding=w[i-2]
   for(const call of executions.get(binding)||[]){
    if(local(binding,call.i)!==i-2)continue
    const payloads=call.comma===call.first+1&&identifier.test(w[call.first])?forwarded(call,call.first):[call]
    for(const path of paths){
     let selected=method
     if(!selected&&path.guard&&w[arg]===path.guard&&w[arg+1]==='?'&&w[arg+3]===':'&&[',','}'].includes(w[arg+5]))
      selected=values.get(arg+(path.positive?2:4))?.toUpperCase()
     else if(paths.length>1){
      // A fixed verb on a conditional URL needs evidence of the chosen
      // branch, e.g. an early exit before updating an existing item.
      const start=call.scope?.start
      if(!path.positive||!start||!call.context.conditionLine)continue
      let guarded=false
      for(let j=start;j<call.i&&j<start+512;j++){
       if(lines[j]===call.context.conditionLine&&w[j]==='if'&&w[j+1]==='('&&w[j+2]==='!'&&
        w[j+3]===path.guard&&[')', '||'].includes(w[j+4])&&w[match.get(j+1)+1]==='return')guarded=true
      }
      if(!guarded)continue
     }
     for(const payload of payloads)emit(path,selected,payload,payload.first)
    }
   }
  }
  for(const site of pending)expand(site)
  return {routes,requests,hooks}
 }
 return {observe,finish}
}

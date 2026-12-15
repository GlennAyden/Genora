import {posix} from 'node:path'
import {digest,tokenize} from './scan-script.mjs'
import {routeKey} from './scan-operations.mjs'

// A path-looking string or a function named route is not an HTTP declaration.
// Require a fetch entry, a method/path dispatcher, a shared registration table
// and a statically reachable module that imports the table's registrar.
const id=s=>/^[A-Za-z_$][\w$]{0,95}$/.test(s||'')
const verb=/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/
const api=/^\/api(?:\/(?::[a-zA-Z_]\w*|[a-zA-Z0-9_-][\w.-]*))*\/?$/
const scope=/^((?:.*\/)?(?:workers?|[^/]+-worker))\/.*\.[cm]?[jt]s$/i
const limit='Some worker registrations are dynamic or ambiguous and need review.'

function moduleFacts(source,body,limits){
 const tokens=tokenize(body),{words:w,lines,match,values}=tokens
 const deps=new Set(),imports=new Map(),registrations=[],entries=[],dispatchers=[]
 let registry=false
 const text=(start,end)=>w.slice(start,end).join(' ')
 const relative=raw=>/^\.{1,2}\/[\w./-]+$/.test(raw||'')?posix.join(posix.dirname(source),raw):null
 function include(i){
  const a=i+1
  if(w[a]==='type'||w[a]==='(')return
  const j=w[a]==='{'?a:w[a+1]===','&&w[a+2]==='{'?a+2:0
  const end=j?match.get(j):a
  const path=relative(values.get(w[a]==='"'?a:end+2))
  if(!path||path.startsWith('../')||!j&&w[a]!=='"'&&w[end+1]!=='from')return
  deps.add(path)
  if(!j||w[end+1]!=='from')return
  for(let k=j+1;k<end;k++){
   if(w[k]==='type'){while(k<end&&w[k]!==',')k++;continue}
   if(!id(w[k]))continue
   const name=w[k],alias=w[k+1]==='as'?w[k+=2]:name
   imports.set(alias,imports.has(alias)?null:{path,name})
  }
 }
 // Accept bounded arrays of literal values or tuples only. Never expand
 // computed entries, spread syntax, or build a verb/path cross product.
 function loop(i){
  const end=match.get(i+1)
  if(w[i+1]!=='('||w[i+2]!=='const'||w[end+1]!=='{')return
  const pos=i+3,tuple=w[pos]==='[',after=tuple?match.get(pos)+1:pos+1
  const names=tuple?w.slice(pos+1,after-1).filter(v=>v!==','):[w[pos]]
  if(!names.length||names.length>2||!names.every(id)||new Set(names).size!==names.length||
     w[after]!=='of'||w[after+1]!=='['||match.get(after+1)!==end-1)return
  const rows=[]
  let p=after+2
  while(p<end-1){
   if(rows.length>=128)return
   const row=new Map()
   if(tuple&&w[p++]!=='[')return
   for(const name of names){
    if(row.size&&w[p++]!==',')return
    if(!values.has(p))return
    row.set(name,values.get(p++))
   }
   if(tuple&&w[p++]!==']')return
   if(p<end-1&&w[p++]!==',')return
   rows.push(row)
  }
  const call=end+2,close=match.get(call+1)
  if(!rows.length||!close||match.get(end+1)!==close+(w[close+1]===';'?2:1)||names.includes(w[call]))return
  return {rows,call}
 }
 function register(i,rows){
  const binding=imports.get(w[i])
  if(binding?.name!=='route'||w[i+1]!=='(')return
  const end=match.get(i+1)
  if(!end||w[i+3]!==','||w[i+5]!==','){limits.add(limit);return}
  const arg=i+6,paramsOpen=w[arg]==='async'?arg+1:arg
  const start=match.get(paramsOpen)+2,block=w[start]==='{'
  if(w[paramsOpen]!=='('||w[start-1]!=='=>'||start>=end){limits.add(limit);return}
  let stop=block?match.get(start):start
  if(!block)while(stop<end&&w[stop]!==','){
   if(['(','[','{'].includes(w[stop]))stop=match.get(stop)
   stop++
  }
  if(!stop||stop<=start||stop>end||block&&stop+1!==end&&w[stop+1]!==','){limits.add(limit);return}
  const pairs=[]
  for(const row of rows){
   const method=values.get(i+2)??row.get(w[i+2])
   const route=values.get(i+4)??row.get(w[i+4])
   if(!verb.test(method)||!api.test(route)){limits.add(limit);continue}
   pairs.push({method,route:route.replace(/\/$/,'')})
  }
  if(!pairs.length)return
  const symbol='route@'+digest(JSON.stringify(pairs)).slice(0,16)
  const range={start,stop,paramsOpen,offset:i,symbol,line:lines[arg]}
  const status=block&&text(start+1,start+4)==='throw new HttpError'&&w[start+4]==='('&&/^[45]\d\d$/.test(w[start+5])?Number(w[start+5]):undefined
  registrations.push({binding,range,pairs,line:lines[i],status})
 }
 for(let i=0;i<w.length;i++){
  if(w[i]==='import')include(i)
  if(w[i]==='export'&&w[i+1]==='default'&&w[i+2]==='{'){
   const stop=match.get(i+2)
   for(let k=i+3;k<stop;k++){
    if(w[k]==='fetch'&&w[k+1]==='('&&id(w[k+2])){
     const start=match.get(k+1)+1
     for(let p=start+1;p<match.get(start);p++){
      const binding=imports.get(w[p])
      if(binding&&w[p+1]==='('&&w[p+2]===w[k+2]&&
       (w[p-1]==='return'||w[p-2]==='return'&&w[p-1]==='await'))entries.push({binding,line:lines[p]})
     }
    }
    if(['{','(','['].includes(w[k]))k=match.get(k)??stop
   }
  }
  if(w[i]==='export'&&text(i+1,i+6)==='const routes = [ ]')registry=true
  if(w[i]==='export'&&w[i+1]==='async'&&w[i+2]==='function'&&id(w[i+3])&&w[i+4]==='('){
   const start=match.get(i+4)+1,stop=match.get(start)
   if(stop){
    const code=text(start,stop)
    if(/\bmethod = = = \w+ \. method\b/.test(code)&&code.includes('. pathname . match (')&&code.includes('. handler (')){
     for(let j=start;j<stop;j++){
      const binding=imports.get(w[j])
      if(binding?.name==='routes'&&text(j+1,j+4)==='. map ('){
       dispatchers.push({name:w[i+3],binding,line:lines[j]});break
      }
     }
    }
   }
  }
  if(w[i]==='for'){
   const each=loop(i)
   if(each)register(each.call,each.rows)
   else if(imports.get(w[match.get(i+1)+2])?.name==='route')limits.add(limit)
  }
  // A newline after a completed call may separate statements. A newline
  // after a control-flow head still belongs to its conditional body.
  const prev=w[i-1],head=prev===')'?w[match.get(i-1)-1]:prev
  const continuation=['if','while','for','else','do','with','switch','catch'].includes(head)||
   ['.','?.','=>','=',':','&&','||',',','?','+','-','*','/','!','&','|'].includes(prev)
  if((!i||prev===';'||prev==='}'||lines[i]>lines[i-1]&&!continuation)&&w[i+1]==='(')
   register(i,[new Map()])
  if(['(','[','{'].includes(w[i]))i=match.get(i)??w.length
 }
 if(registry){
  const code=text(0,w.length)
  registry=/\bexport function route \( method , \w+ , handler\b/.test(code)&&
   /\broutes \. push \( \{ [^{}]{0,480}\bmethod\b[^{}]{0,480}\bhandler\b/.test(code)
 }
 return {source,hash:digest(body),deps,entries,dispatchers,registrations,registry}
}

export function workerScanner({product,limits,callbacks}){
 const modules=new Map()
 let bytes=0
 function observe(path,body){
  const root=scope.exec(path)?.[1]
  if(!root||!/\b(?:fetch|route|routes|import)\b/.test(body))return
  if(modules.size>=512||(bytes+=body.length)>8*1024*1024){
   limits.add('Worker discovery budget reached.');return
  }
  try{modules.set(path,{...moduleFacts(path,body,limits),root})}
  catch{limits.add('Some worker modules exceeded the static parsing limits.')}
 }
 function resolve(mod,path){
  if(!path)return
  const hit=[path,path+'.js',path+'.mjs',path+'.ts'].map(p=>modules.get(p))
   .filter(m=>m?.root===mod.root&&product(m.source)===product(mod.source))
  if(hit.length===1)return hit[0]
 }
 function finish(){
  const found=new Map(),handled=new Set()
  for(const host of modules.values())for(const entry of host.entries){
   const dispatch=resolve(host,entry.binding.path)
   if(!dispatch)continue
   for(const matcher of dispatch.dispatchers){
    if(entry.binding.name!==matcher.name)continue
    const registry=resolve(dispatch,matcher.binding.path)
    if(!registry?.registry||handled.has(dispatch.source))continue
    handled.add(dispatch.source)
    // Only top-level static imports trigger registration, including imports
    // used solely for their side effects. Stay inside the product boundary.
    const reached=new Set([dispatch])
    for(const mod of reached){
     for(const spec of mod.deps){
      const imported=resolve(mod,spec)
      if(imported)reached.add(imported)
     }
     for(const reg of mod.registrations){
      if(resolve(mod,reg.binding.path)!==registry)continue
      const {source}=mod,{range}=reg
      const group=callbacks.get(source)||{hash:mod.hash,ranges:new Map()}
      group.ranges.set(range.start,range)
      callbacks.set(source,group)
      for(const {method,route} of reg.pairs){
       if(found.size>=4096){limits.add('Worker route inventory reached 4096 records.');return []}
       const key=JSON.stringify([product(source),method,routeKey(route)])
       if(found.has(key)){limits.add(limit);found.set(key,null);continue}
       found.set(key,{source,route,methods:[method],confidence:'convention',
        guard:{path:dispatch.source,line:matcher.line},
        handler:{path:source,symbol:range.symbol,line:range.line},
        registration:{line:reg.line,entry:host.source,entryLine:entry.line,registry:registry.source,
         ...(reg.status?{throwStatus:reg.status}:{})}})
      }
     }
    }
   }
  }
  return [...found.values()].filter(Boolean)
 }
 return {observe,finish}
}

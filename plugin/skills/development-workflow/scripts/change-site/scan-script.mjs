import {scopedFunctions} from './scan-local-bindings.mjs'
import {conditions} from './scan-conditions.mjs'
import {callInputs,bindInputs} from './scan-inputs.mjs'
import {nestedWrites} from './scan-nested-writes.mjs'
import {eventLine,frameworkBindings,inlineInvocation,invokesFirst} from './scan-callbacks.mjs'
import {requestReader} from './scan-request.mjs'
import {templatePath} from './scan-request-path.mjs'
import {createHash} from 'node:crypto'
import {scriptCode} from './scan-test-signals.mjs'

// Keep source offsets but discard literals. Only identifiers, HTTP methods,
// inventoried paths and bounded machine error codes can become observations.
export const digest=body=>createHash('sha256').update(body).digest('hex')
const identifier=/^[a-zA-Z_$][\w$]{0,95}$/
const verb=/^(?:GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)$/
const dataAccess=/^(?:findUnique(?:OrThrow)?|findFirst(?:OrThrow)?|findMany|findOne|create(?:Many)?|update(?:Many)?|delete(?:Many)?|upsert|aggregate|count|groupBy|select|insert)$/
export function tokenize(body,offsets){
 const literals=new Map(),patterns=new Map(),templates=new Map(),words=[],lines=[],match=new Map(),stack=[]
 const code=scriptCode(body,null,(token,offset)=>{
  if(!token.startsWith('/')&&token[0]===token.at(-1)&&token.length<=514&&!token.includes('$'+'{'))
   literals.set(offset,token.slice(1,-1))
  else if(token.startsWith('\x60')&&token.endsWith('\x60')&&token.length<=514){
   const pattern=templatePath(token.slice(1,-1))
   if(pattern)patterns.set(offset,pattern)
  }
  return token.replace(/[^\r\n]/g,' ').replace(/^ /,token.startsWith('/')?' ':'"')
 })
 let line=1
 const close={'(':')','{':'}','[':']'},values=new Map()
 for(const {0:w,index} of code.matchAll(/\r?\n|[A-Za-z_$][\w$]*|\d+|=>|\?\.|&&|\|\||[^\s]/g)){
  if(w.endsWith('\n')){line++;continue}
  const i=words.length
  if(i>=65000)throw Error('Token limit')
  if(literals.has(index))values.set(i,literals.get(index))
  if(patterns.has(index))templates.set(i,patterns.get(index))
  if(Object.hasOwn(close,w))stack.push(i)
  else if(stack.length&&close[words[stack.at(-1)]]===w){
   const at=stack.pop();match.set(at,i);match.set(i,at)
  }
  words.push(w);lines.push(line);offsets?.push(index)
 }
 return {words,lines,match,values,templates}
}
const valid=s=>!!s&&identifier.test(s)

// A concise arrow ends before a new statement even when the semicolon
// was omitted. Keep member access, operators and multiline operands attached.
const statementStart=new Set(['const','let','var','export','function','class','if','return','throw','try','for','while','do','switch','break','continue','debugger','await'])
const prefix=new Set(['await','yield','new','void','typeof','delete','instanceof','in','as','satisfies','async'])
function conciseEnd({words:w,match,lines},start){
 let i=start
 while(i<w.length&&i<start+256&&![';',',','}',')',']'].includes(w[i])){
  if(i>start&&lines[i]>lines[i-1]&&statementStart.has(w[i])){
   const prior=w[i-1]
   if([')',']','}','"'].includes(prior)||/^\d+$/.test(prior)||valid(prior)&&!prefix.has(prior))break
  }
  i=match.get(i)>i?match.get(i)+1:i+1
 }
 return i
}

// Observe direct identifiers only. Nested relation fields, spreads, computed
// property names and quoted payload values cannot identify scalar columns.
function queryFields({words:w,match},i){
 if(!/^(?:prisma|db|tx|database)$/i.test(w[i-4])||w[i+2]!=='{'||!(match.get(i+2)<=i+4096))return {}
 function* keys(open){
  const end=match.get(open)
  for(let j=open+1;j<end;j++){
   if((j===open+1||w[j-1]===',')&&valid(w[j])&&[':',',','}'].includes(w[j+1]))yield j
   if(match.get(j)>j)j=match.get(j)
  }
 }
 const columns=new Set()
 for(const key of keys(i+2)){
  if(!['select','data','where','create','update'].includes(w[key])||w[key+1]!==':'||w[key+2]!=='{')continue
  for(const field of keys(key+2)){
   const name=w[field],value=w[field+2]
   if(['OR','AND','NOT','_count','__proto__','constructor','prototype'].includes(name))continue
   if(w[field+1]===':'&&['{','['].includes(value))continue
   if(w[key]==='select'&&(value!=='true'||![',','}'].includes(w[field+3])))continue
   columns.add(name)
   if(columns.size>=96)return {columns:[...columns],columnLimit:true}
  }
 }
 return columns.size?{columns:[...columns]}:{}
}
// Skip balanced type syntax, including object unions in Promise<...>.
// A method signature inside a type must not become a call on the module.
function signatures({words:w,match}){
 const ignored=new Map()
 function generic(at){
  if(w[at]!=='<')return at
  let depth=1
  for(let j=at+1;j<at+256&&w[j];j++){
   if(match.get(j)>j){j=match.get(j);continue}
   if(w[j]==='<')depth++
   if(w[j]==='>'&&--depth===0)return j+1
   if(w[j]===';')break
  }
 }
 function afterType(at,arrow=false){
  if(w[at]!==':')return at
  for(let j=at+1;j<at+512&&w[j];j++){
   const body=arrow?w[j]==='=>':w[j]==='{'&&![':', '|','&','=>','extends','?'].includes(w[j-1])
   if(body){ignored.set(at,j);return j}
   if(match.get(j)>j)j=match.get(j)
   else if(w[j]==='<'){
    const end=generic(j)
    if(!end)return
    j=end-1
   }else if([';','export','function','const','let','var','}'].includes(w[j]))return
  }
 }
 return {ignored,generic,afterType}
}

// Only bind direct calls following a literal awaited import in its own
// block. The destructured names are not imports of the surrounding module.
function awaitedCalls({words:w,match,lines},i,target,bindings){
 const start=match.get(i-3)
 if(w[i]!=='import'||w[i-1]!=='await'||w[i-2]!=='='||w[i-3]!=='}'||w[start-1]!=='const'||
   w[i+3]!==')'||i-start>128||w[i+4]!==';'&&lines[i+4]===lines[i])return
 const names=new Map()
 for(let j=start+1;j<i-3;j++){
  const symbol=w[j]
  if(w[j+1]===':')j+=2
  const name=w[j]
  if(!valid(name)||!valid(symbol)||names.has(name)||![',','}'].includes(w[j+1]))return
  names.set(name,symbol)
  j++
 }
 for(let j=i+4;j<i+512&&w[j]&&names.size;j++){
  if(['}',')',']','=>','function','class'].includes(w[j]))break
  if(match.get(j)>j){j=match.get(j);continue}
  if(!names.has(w[j])||['.','?.'].includes(w[j-1]))continue
  if(w[j+1]!=='('||!match.has(j+1)){names.delete(w[j]);continue}
  bindings.set(j,{...target,symbol:names.get(w[j]),importLine:lines[i]})
 }
}
export function scriptFacts(path,body,resolver,registered){
 const offsets=[],sites=new Map()
 const tokens=tokenize(body,offsets),{words:w,lines,match,values}=tokens,flow=conditions(tokens)
 const {ignored,generic,afterType}=signatures(tokens),awaited=new Map()
 const functions=new Map(),imports=new Map(),exports=new Map(),components=new Set(),rendered=new Map()
 const loaders=new Set(),dynamicImports=new Map(),dynamicComponents=new Set()
 const module={path,symbol:'<module>',line:1,calls:[],rules:[],data:[]}
 functions.set(module.symbol,module)
 const regions=new Map(),aliases=new Map(),stars=[],issues=new Set()
 const effects=new Set(),memoized=new Set(),delegates=new Set(),deferred=new Map()
 function limit(fn,line,reason){
  fn.incomplete=true
  if(!fn.skipped?.some(s=>s.reason===reason))(fn.skipped??=[]).push({line,reason})
 }
 const importOffsets=new Map()
 const callbacks=new Map(),constants=new Map(),wrapped=new Set()
 const link=(symbol,local,target)=>aliases.set(symbol,target?{path:target,symbol:local}:{path,symbol:local})
 function errorInfo(i){
  const info={}
  for(let j=i;j<i+72&&w[j]&&w[j]!==';'&&lines[j]<=lines[i]+5;j++){
   if(w[j]==='code'&&w[j+1]===':'&&/^[A-Z][A-Z0-9_]{2,63}$/.test(values.get(j+2)||''))info.code=values.get(j+2)
   if(/^[45]\d\d$/.test(w[j]))info.status=Number(w[j])
   if(w[j]===')'&&match.get(j)>i)break
  }
  return info
 }
 // Only local bindings are traversed. Bare packages, source strings and
 // computed calls never become executable dependencies.
 for(let i=0;i<w.length;i++){
  if(ignored.has(i)){i=ignored.get(i)-1;continue}
  if(w[i]==='import'||w[i]==='require'&&w[i+1]==='('){
   const dynamic=w[i+1]==='('
   let j=i+1
   if(dynamic)j++
   else if(w[j]!=='"'){
    if(w[j]==='type')continue
    if(valid(w[j]))j++
    if(w[j]===',')j++
    if(w[j]==='{')j=(match.get(j)??j)+1
    else if(w[j]==='*')j+=3
    if(w[j++]!=='from')continue
   }
   const raw=values.get(j)
   if(!raw||dynamic&&w[j+1]!==')')continue
   if(raw==='next/dynamic'&&!dynamic&&valid(w[i+1]))loaders.add(w[i+1])
   if(raw==='react'&&!dynamic)for(let k=i+1;k<j;k++){
    if(w[k]==='useCallback'&&['{',','].includes(w[k-1]))memoized.add(w[k+1]==='as'?w[k+2]:w[k])
    if(['useEffect','useLayoutEffect'].includes(w[k])&&['{',','].includes(w[k-1]))
     effects.add(w[k+1]==='as'?w[k+2]:w[k])
   }
   const hit=resolver.resolve(path,raw,{line:lines[i]})
   const missing=hit.status!=='resolved'
   if(dynamic&&!missing&&w[i]==='import'&&w[i+3]===')'&&[',',')'].includes(w[i+4])&&
    w[i-1]==='=>'&&w[i-2]===')'&&w[i-3]==='('&&w[i-4]==='('&&loaders.has(w[i-5])&&
    w[i-6]==='='&&w[i-8]==='const'&&/^[A-Z]/.test(w[i-7])){
    const name=w[i-7]
    dynamicImports.set(name,dynamicImports.has(name)?null:hit.path)
   }
   if(missing&&!['missing','ambiguous','excluded'].includes(hit.status)&&
    !['filtered-path','unconfigured-alias'].includes(hit.reasonCode))continue
   const target=missing?{unavailable:hit.reasonCode,importLine:lines[i]}:{path:hit.path}
   if(dynamic){awaitedCalls(tokens,i,target,awaited);continue}
   function bind(name,symbol){
    if(!valid(name))return
    imports.set(name,{...target,symbol,line:lines[i]})
   }
   if(valid(w[i+1]))bind(w[i+1],'default')
   for(let k=i+1;k<j;k++){
    if(w[k]==='*')bind(w[k+2],'*')
    if(!['{',','].includes(w[k-1])||!valid(w[k])||w[k]==='type')continue
    const local=w[k+1]==='as'?k+2:k
    bind(w[local],w[k])
    importOffsets.set(w[local],local)
   }
  }
  if(w[i]==='export'&&(w[i+1]==='{'||w[i+1]==='*')){
   const stop=w[i+1]==='*'?i+1:match.get(i+1)
   if(!stop)continue
   const external=w[stop+1]==='from'
   const hit=external&&resolver.resolve(path,values.get(stop+2),{line:lines[i]})
   if(external&&hit.status!=='resolved'){issues.add('Unresolved re-export');continue}
   if(w[i+1]==='*'&&external)stars.push(hit.path)
   for(let j=i+2;j<stop;j++)if(valid(w[j])&&w[j]!=='type'&&['{',','].includes(w[j-1])){
    const key=w[j+1]==='as'?w[j+2]:w[j]
    if(external)link(key,w[j],hit.path)
    else exports.set(key,w[j])
   }
  }
  if(w[i]==='export'&&w[i+1]==='default'&&valid(w[i+2])&&!['function','async','class'].includes(w[i+2]))exports.set('default',w[i+2])
  if(w[i]==='=>'&&w[i+1]==='{'&&match.has(i+1)){
   const param=w[i-1]===')'?match.get(i-1):i-1
   const arg=w[param-1]==='async'?param-2:param-1
   if(inlineInvocation(tokens,arg,i+1))callbacks.set(i+1,{stop:match.get(i+1),line:lines[i]})
   else if(w[arg]==='('&&valid(w[arg-1])){
    const callback=w[arg-1]
    if(/^(?:\$?transaction|then|catch|finally|map|reduce|forEach|filter|some|every|find|flatMap|withTransaction|runInTransaction|execute)$/i.test(callback))
     callbacks.set(i+1,{stop:match.get(i+1),line:lines[i]})
    else if(effects.has(callback)&&!['.','?.'].includes(w[arg-2]))callbacks.set(i+1,{stop:match.get(i+1),line:lines[i],effect:true})
    else if(!regions.has(i+1))callbacks.set(i+1,{stop:match.get(i+1),unknown:true,line:lines[i],
     ...(memoized.has(callback)&&w[arg-2]==='='?{memoizedAt:arg}:{}),
     callee:['.','?.'].includes(w[arg-2])?undefined:callback})
   }
  }
  if(!['function','const','let','var'].includes(w[i])||!valid(w[i+1]))continue
  const name=w[i+1],prefix=w.slice(Math.max(0,i-3),i)
  let start=i+2,end,paramsOpen
  if(w[i]==='function'){
   start=generic(start)
   if(w[start]!=='('||!match.has(start))continue
   if(start>i+2)ignored.set(i+2,start)
   paramsOpen=start
   start=afterType(match.get(start)+1)
   if(w[start]!=='{')continue
  }else{
   if(w[start]===':'&&verb.test(name))while(w[start]&&start<i+40&&w[start]!=='='&&w[start]!==';')start++
   if(w[start]!=='=')continue
   start++
   if(w[start]==='new'&&w[i]==='const'){
    if(constants.has(name))constants.set(name,null)
    else constants.set(name,{offset:i,info:errorInfo(start)})
   }
   if(valid(w[start])&&w[start]!=='async'&&w[start]!=='await'&&w[start]!=='new'&&
       (!w[start+1]||w[start+1]===';'||lines[start+1]>lines[start])){
    link(name,w[start])
    continue
   }
   // An assignment of a transaction result does not declare a new function.
   // The callback still runs inside the containing function.
   const head=w[start]==='async'?start+1:start
   const rhs=generic(head)
   if(!rhs)continue
   const params=w[rhs]==='('?match.get(rhs):valid(w[rhs])?rhs:undefined
   let arrow=afterType(params+1,true)
   if(w[rhs]==='('&&w[arrow]==='=>')paramsOpen=rhs
   if(paramsOpen&&rhs>head)ignored.set(head,rhs)
   if(w[arrow]!=='=>'){
    if(!verb.test(name)&&!prefix.includes('export'))continue
    let open=rhs+1
    if(w[open]==='<'){
     let depth=1
     for(open++;open<rhs+96&&w[open]&&depth;open++){
      if(w[open]==='<')depth++
      if(w[open]==='>')depth--
     }
    }
    if(w[open]!=='('||!match.has(open)||!valid(w[rhs]))continue
    const close=match.get(open)
    if(verb.test(name)&&/guard|handler|wrap|^with/i.test(w[rhs]))wrapped.add(name)
    arrow=open+1
    // The first inline handler can be inside several composed wrappers.
    while(arrow<close&&arrow<open+170&&w[arrow]!=='=>')arrow++
    if(w[arrow]!=='=>'||arrow>=close){
     if(verb.test(name)&&valid(w[open+1])&&[',',')'].includes(w[open+2])&&/guard|handler|wrap|^with/i.test(w[rhs]))link(name,w[open+1])
     continue
    }
   }
   start=arrow+1
   if(w[start]!=='{')end=conciseEnd(tokens,start)
  }
  const stop=end??match.get(start)
  if(!stop||stop<=start)continue
  if(prefix.at(-1)==='default'||prefix.slice(-2).join(' ')==='default async')exports.set('default',name)
  if(prefix.includes('export'))exports.set(name,name)
  const fn={path,symbol:name,line:lines[i],calls:[],data:[],rules:[]}
  if(functions.has(name))functions.set(name,null)
  else functions.set(name,fn)
  if(w[i]==='function'&&paramsOpen&&invokesFirst(tokens,paramsOpen,start))delegates.add(name)
  regions.set(start,{start,stop,fn,paramsOpen,offset:i+1})
  if(wrapped.has(name))callbacks.delete(start)
 }
 // A route callback is an independent entry. Do not attribute its calls
 // to the enclosing module, or to sibling handlers in the same file.
 if(registered&&registered.hash===digest(body))for(const [start,region] of registered.ranges){
  const {symbol,line}=region
  const fn={path,symbol,line,calls:[],data:[],rules:[]}
  functions.set(symbol,fn)
  regions.set(start,{...region,fn})
  callbacks.delete(start)
 }
 const {bindings,wrappers}=frameworkBindings(tokens,path,functions,imports,aliases,regions,callbacks)
 for(const name of wrapped)wrappers.add(name)
 for(const callback of callbacks.values()){
  const name=callback.callee
  if(name&&delegates.has(name)&&functions.get(name)&&!imports.has(name)&&!aliases.has(name))delete callback.unknown
 }
 const scoped=scopedFunctions(tokens,regions,functions)
 const scopes=[],nested=[],reader=requestReader(tokens,functions,importOffsets,imports)
 for(let i=0;i<w.length;i++){
  if(ignored.has(i)){i=ignored.get(i)-1;continue}
  while(scopes.length&&scopes.at(-1).stop<=i)scopes.pop()
  while(nested.length&&nested.at(-1).stop<=i)nested.pop()
  if(callbacks.has(i)){
   const cb=callbacks.get(i)
   if(cb.memoizedAt&&!nested.length)cb.eventLine=eventLine(tokens,cb.memoizedAt,scopes.at(-1))
   nested.push(cb)
  }
  if(regions.has(i))scopes.push(regions.get(i))
  const fn=scopes.at(-1)?.fn||module
  const name=w[i],line=lines[i]
  const {guard,context}=flow.next(i,fn)
  if(nested.some(c=>c.unknown)){
   if(name==='fetch'&&w[i+1]==='('&&!['.','?.'].includes(w[i-1])&&nested.length===1&&nested[0].eventLine&&!imports.has('fetch'))
    reader.observe(i,scopes.at(-1),{...context,eventLine:nested[0].eventLine},nested)
   if(valid(name)&&w[i+1]==='('&&(imports.has(name)||functions.has(name)||awaited.has(i))){
    fn.incomplete=true
    if((fn.skipped?.length||0)<16)(fn.skipped??=[]).push({line,symbol:name,reason:'Unknown callback'})
   }
   continue
  }
  if(nested.length)context.callbackLine=nested.at(-1).line
  const write=deferred.get(i)
  if(write&&fn===write.fn){
   if(fn.data.length<48)fn.data.push({...context,...write.effect})
   else limit(fn,line,'Data detail limit reached.')
  }
  if(name==='throw'||name==='return'&&guard&&!guard.prior){
   const rejecting=name==='throw'||w[i+1]==='false'||w[i+1]==='null'
   const rule={line,kind:name==='throw'?'throw':rejecting?'deny or skip':'early return',...context}
   if(guard)rule.fields=guard.fields
   const local=constants.get(w[i+1])
   if(local&&local.offset<i&&local.offset>=scopes.at(-1)?.start)Object.assign(rule,local.info)
   else Object.assign(rule,errorInfo(i+1))
   if(fn.rules.length<96)fn.rules.push(rule)
   else limit(fn,line,'Rule detail limit reached.')
  }
  if(name==='<'&&imports.get(w[i+1])?.path&&/^[A-Z]/.test(w[i+1])){
   const {path:child,symbol}=imports.get(w[i+1])
   components.add(child)
   if(!rendered.has(child))rendered.set(child,new Set())
   // Named imports may be aliased locally or share one module. Only
   // attribute the actual rendered export, never the entire module.
   const member=w[i+2]==='.'
   const target=symbol==='*'&&member?w[i+3]:!member&&symbol!=='*'?symbol:null
   if(target&&valid(target))rendered.get(child).add(target)
  }
  if(name==='<'&&dynamicImports.get(w[i+1]))dynamicComponents.add(dynamicImports.get(w[i+1]))
  if(valid(name)&&(w[i+1]==='('||w[i+1]==='<')&&w[i-1]!=='function'&&w[i-1]!=='new'){
   reader.observe(i,scopes.at(-1),context,nested)
  }
  if(!valid(name)||w[i+1]!=='('||w[i-1]==='function'||w[i-1]==='new')continue
  const member=w[i-1]==='.'||w[i-1]==='?.'
  if(member&&dataAccess.test(name)&&valid(w[i-2])&&(w[i-3]==='.'||/^(?:db|prisma|database|tx|repository)$/i.test(w[i-2]))){
   if(fn.data.length<48){
    fn.data.push({line,entity:w[i-2],operation:name,...context,...queryFields(tokens,i)})
    sites.set(offsets[i],{row:fn.data.at(-1),caller:fn,effect:true})
    for(const [at,effect] of nestedWrites(tokens,i))deferred.set(at,{fn,effect})
   }else limit(fn,line,'Data detail limit reached.')
  }
  const ref=member?imports.get(w[i-2]):imports.get(name)
  const target=member?ref?.symbol==='*'?{...ref,symbol:name}:null:awaited.get(i)||scoped(i,name)||ref||(functions.has(name)||aliases.has(name))&&{path,symbol:name}
  const call=(target,indirect=false)=>{
   if(fn.calls.length>=96){limit(fn,line,'Call detail limit reached.');return}
   const flags=flow.flags(i)
   fn.calls.push({path:target.path,symbol:target.symbol,line,...context,
    ...(target.unavailable?{unavailable:target.unavailable}:{}),...(target.importLine?{importLine:target.importLine}:{}),...(flags?{flags}:{})})
   if(!indirect&&!context.via){
    const row=fn.calls.at(-1)
    callInputs(tokens,i,row)
    sites.set(offsets[i],{row,caller:fn})
   }
  }
  if(bindings.has(i)){
   context.via='framework'
   context.callbackLine=line
   call(bindings.get(i))
  }else if(target)call(target)
  if(/^(?:\$?transaction|then|catch|finally|map|forEach|withTransaction|runInTransaction)$/.test(name)&&valid(w[i+2])&&[',',')'].includes(w[i+3])){
   const cb=scoped(i+2,w[i+2])||imports.get(w[i+2])||functions.has(w[i+2])&&{path,symbol:w[i+2]}
   if(cb){context.callbackLine=line;call(cb,true)}
  }
 }
 let limited=false
 try{limited=bindInputs(path,body,offsets,regions,sites)===false}catch{limited=true}
 if(limited)for(const {row,caller,effect} of sites.values())if(effect||row.conditionLine){
  row.uncertain=true
  limit(caller,row.line,'Argument binding unavailable')
 }
 return {functions,exports,imports,aliases,stars,issues,components,rendered,dynamicComponents,
  ...reader.finish(),wrappers,hash:digest(body)}
}

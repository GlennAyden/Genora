import {requestPattern} from './request-pattern.mjs'
import {expressRoutes} from './express-routes.mjs'
import {archivedRoute} from './route-source.mjs'
import {responseForwarding} from './contract-response-forwarding.mjs'
import {contractAdapters} from './contract-adapters.mjs'

// Observe static JSON boundaries in the already restricted syntax inventory.
// Never evaluate code, enumerate process.env, or retain payload or query values.
const verb=/^(?:GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)$/
const key=/^[A-Za-z_$][\w$-]{0,95}$/
function localRoute(value){
 const path=value?.split(/[?#]/,1)[0]
 if(!path||!path.startsWith('/')||path.length>512||path.includes('//'))return
 const parts=path.slice(1).replace(/\/$/,'').split('/').map(segment=>/^\d+$/.test(segment)?':id':segment)
 if(path!=='/'&&parts.some(p=>!/^:?[A-Za-z_][\w-]{0,47}$/.test(p)||/[A-Fa-f0-9]{18}|^(?:PRIVATE|SECRET|TOKEN|PASSWORD|BEARER)[_-]/i.test(p)))return
 return '/'+parts.join('/')
}
function routeOf(file){
 if(archivedRoute(file))return
 const match=/(?:^|\/)app\/((?:[^/]+\/)*)route\.[mc]?[jt]sx?$/.exec(file)
 if(!match)return
 const parts=match[1].split('/').filter(p=>p&&!/^\([^()]+\)$/.test(p))
 return localRoute('/'+parts.map(p=>p.replace(/^\[([\w]+)\]$/,':$1')).join('/'))
}
export function contractObservations(ctx,scan={}){
 const {ts,checker,files}=ctx,K=ts.SyntaxKind,F=ts.TypeFlags
 const patterns=[],requests=[],handlers=[],environment=[],limits=new Set(ctx.limits)
 const pending=[],usage=new Map(),outputs=new Map()
 const loc=(path,node)=>({path,line:node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line+1})
 const identifier=n=>n&&ts.isIdentifier(n)&&key.test(n.text)?n.text:undefined
 const property=n=>n&&ts.isPropertyAccessExpression(n)?identifier(n.name):undefined
 const call=n=>n&&ts.isCallExpression(n)?property(n.expression):undefined
 const name=n=>identifier(n)||(n&&ts.isStringLiteral(n)&&key.test(n.text)?n.text:undefined)
 const global=(n,id)=>identifier(n)===id&&!checker.getSymbolAtLocation(n)?.declarations?.length
 const isExport=n=>n.modifiers?.some(m=>m.kind===K.ExportKeyword)
 function unbox(n){
  while(n&&(ts.isParenthesizedExpression(n)||ts.isAwaitExpression(n)||ts.isAsExpression(n)||
   ts.isSatisfiesExpression(n)||ts.isNonNullExpression(n)||ts.isTypeAssertionExpression(n)))n=n.expression
  return n
 }
 function declaration(n){
  let symbol=ts.isShorthandPropertyAssignment(n.parent)?checker.getShorthandAssignmentValueSymbol(n.parent):checker.getSymbolAtLocation(n)
  if(symbol?.flags&ts.SymbolFlags.Alias)symbol=checker.getAliasedSymbol(symbol)
  if(symbol?.declarations?.length===1)return symbol.declarations[0]
 }
 // Bind through direct const declarations only. Reassigned variables and
 // conditional targets are intentionally left for review.
 function value(node){
  let n=unbox(node)
  for(let i=0;n&&ts.isIdentifier(n)&&i<10;i++){
   const d=declaration(n)
   if(!d||!ts.isVariableDeclaration(d)||!(d.parent.flags&ts.NodeFlags.Const)||!d.initializer)break
   n=unbox(d.initializer)
  }
  return n
 }
 let literalBudget=120000
 function literal(n,depth=0){
  if(!n||depth>6)return
  if(--literalBudget<0){limits.add('Static HTTP expression budget reached.');return}
  const x=value(n)
  if(ts.isStringLiteralLike(x))return x.text
  if(ts.isTemplateExpression(x)&&x.templateSpans.length<=8){
   let joined=x.head.text
   for(const span of x.templateSpans){
    const chunk=literal(span.expression,depth+1)
    if(chunk==null||joined.length+chunk.length+span.literal.text.length>2048)return
    joined+=chunk+span.literal.text
   }
   return joined
  }
  if(ts.isBinaryExpression(x)&&x.operatorToken.kind===K.PlusToken){
   const a=literal(x.left,depth+1),b=literal(x.right,depth+1)
   if(a!=null&&b!=null&&a.length+b.length<=2048)return a+b
  }
 }
 function members(n){
  // A const alias can still refer to a mutated object.
  const obj=unbox(n)
  if(!obj||!ts.isObjectLiteralExpression(obj)||obj.properties.length>96)return
  const props=new Map()
  for(const p of obj.properties){
   const k=name(p.name)
   if(!k||k==='__proto__'||props.has(k))return
   if(ts.isPropertyAssignment(p))props.set(k,p.initializer)
   else if(ts.isShorthandPropertyAssignment(p))props.set(k,p.name)
   else return
  }
  return props
 }
 function primitive(t){
  if(t.flags&F.StringLike)return 'string'
  if(t.flags&F.NumberLike)return 'number'
  if(t.flags&F.BooleanLike)return 'boolean'
  if(t.flags&F.Null)return 'null'
  if(checker.isArrayType(t)||checker.isTupleType(t))return 'array'
  if(t.flags&F.Object&&!t.getCallSignatures().length)return 'object'
  return 'unknown'
 }
 function field(n){
  const x=value(n)
  if(ts.isArrayLiteralExpression(x))return 'array'
  if(ts.isObjectLiteralExpression(x))return 'object'
  if(x.kind===K.NullKeyword)return 'null'
  const type=checker.getTypeAtLocation(n)
  if(!type.isUnion())return primitive(type)
  if(type.types.length>32)return 'unknown'
  const types=new Set(type.types.map(primitive))
  return types.size===1?[...types][0]:'unknown'
 }
 function shape(n){
  const props=members(n)
  if(!props){limits.add('Some JSON objects have unknown or dynamic shapes.');return}
  return Object.fromEntries([...props].map(([k,v])=>[k,field(v)]))
 }
 ctx.clientCalls=new WeakSet()
 const forwarded=[]
 function responseSite(n){
  const file=n.getSourceFile(),conditions=[]
  const at=x=>{
   const p=file.getLineAndCharacterOfPosition(x.getStart())
   return {line:p.line+1,column:p.character+1}
  }
  for(let x=n;x.parent&&!ts.isFunctionLike(x.parent)&&conditions.length<12;x=x.parent){
   const p=x.parent
   if(ts.isConditionalExpression(p)||ts.isIfStatement(p)){
    if(x===(p.thenStatement||p.whenTrue))conditions.unshift({...at(p),arm:'then'})
    if(x===(p.elseStatement||p.whenFalse))conditions.unshift({...at(p),arm:'else'})
   }else if(ts.isTryStatement(p))conditions.unshift({...at(p),arm:x===p.tryBlock?'try':x===p.catchClause?'catch':'finally'})
  }
  const {line,column}=at(n)
  return {responseLine:line,responseColumn:column,...conditions.length?{conditions}:{}}
 }
 const forward=responseForwarding(ctx,{declaration,unbox,members,global,field,loc,limits,responseSite})
 const adapters=contractAdapters(ctx,scan,{declaration,global,value,call,members,literal,localRoute,limits})
 function fetchSite(path,n,wrapper){
  const [url,init]=n.arguments
  const expr=value(url)
  const pattern=requestPattern(ts,expr,localRoute)
  const raw=literal(url)
  // Do not reintroduce substituted identifiers via constant folding. Only
  // retain the legacy base-relative ./api convention as a candidate.
  const concealed=(['unknown','configured'].includes(pattern.origin)&&pattern.segments.length>0&&!raw?.startsWith('./api/'))||
   ['relative','local'].includes(pattern.origin)&&pattern.segments.some(s=>s.kind!=='fixed')&&
   expr&&(ts.isTemplateExpression(expr)||ts.isBinaryExpression(expr))
  const column=n.getSourceFile().getLineAndCharacterOfPosition(n.getStart()).character+1
  if(patterns.length<4096)patterns.push({...loc(path,n),column,...pattern})
  else limits.add('URL pattern budget reached.')
  const relative=raw?.startsWith('./api/')
  const route=!concealed&&localRoute(relative?raw.slice(1):raw)
  if(!route){limits.add('Non-local, dynamic or private request paths omitted.');return}
  const options=init?members(init):new Map()
  const method=(options&&!options.has('method')?wrapper?wrapper.method:'GET':literal(options?.get('method')))?.toUpperCase()
  if(!method||!verb.test(method)){limits.add('Unknown request methods omitted.');return}
  const body=value(options.get('body')),item={...loc(path,n),column,method,route}
  if(relative){
   item.baseRelative=true
   item.confidence='candidate'
   limits.add('Base-relative API requests require the deployed document URL.')
  }
  if(body){
   if(wrapper&&!wrapper.raw)item.fields=shape(options.get('body'))
   else if(call(body)==='stringify'&&global(body.expression.expression,'JSON')&&body.arguments.length===1)
    item.fields=shape(body.arguments[0])
   else limits.add('Some request bodies are not direct JSON objects.')
  }
  requests.push({item,node:n})
 }
 // Resolve the originating fetch or handler parameter, not a variable's
 // spelling. Never infer absent fields from the subset an implementation reads.
 function receiver(n){
  const x=value(n)
  if(!x)return
  if(ts.isCallExpression(x))return x
  if(ts.isIdentifier(x)){
   const d=declaration(x)
   if(d&&ts.isParameter(d))return d
  }
 }
 function use(n,k,expr){
  if(!k||k==='__proto__')return
  const x=value(n)
  if(!x)return
  const json=call(x)==='json'&&!x.arguments.length
  if(!json&&property(x)!=='body')return
  const origin=receiver(json?x.expression.expression:x.expression)
  if(!origin||!json&&!ts.isParameter(origin))return
  if(!usage.has(origin))usage.set(origin,new Map())
  const used=usage.get(origin)
  if(used.size>=96){limits.add('Some JSON property reads exceeded the field limit.');return}
  const type=field(expr)
  used.set(k,used.has(k)&&used.get(k)!==type?'unknown':type)
 }
 function reads(origin){
  const used=usage.get(origin)
  if(used?.size)return Object.fromEntries(used)
 }

 function register(path,n,fn,method,route,style,detail={}){
  if(!fn||!ts.isFunctionLike(fn)||!fn.body){limits.add('Some HTTP handlers could not be resolved.');return}
  if(pending.length>=4096){limits.add('Handler registration limit reached.');return}
  const item={...loc(path,n),registerStart:n.getStart(),handlerStart:fn.getStart(),method,route,
   name:identifier(fn.name)||identifier(fn.parent?.name),...detail}
  if(fn.getSourceFile().fileName!==path)item.handlerPath=fn.getSourceFile().fileName
  pending.push({fn,style,item})
 }
 const express=expressRoutes(ctx,{value,literal,localRoute,loc,declaration,register,limits})
 function nextResponse(dest){
  if(global(dest,'Response')||global(dest,'NextResponse'))return true
  if(!ts.isIdentifier(dest))return false
  const d=checker.getSymbolAtLocation(dest)?.declarations?.[0]
  return d&&ts.isImportSpecifier(d)&&(d.propertyName||d.name).text==='NextResponse'&&
   d.parent.parent.parent.moduleSpecifier?.text==='next/server'
 }
 const modifiedStatus=new WeakSet()
 function respond(n,fn,wrapped){
  if(!fn||!n.arguments.length)return
  const dest=n.expression.expression
  let style,status,unresolved=false
  if(wrapped||nextResponse(dest)){
   let child=n,p=n.parent
   while(p&&(ts.isAwaitExpression(p)||ts.isParenthesizedExpression(p)||ts.isAsExpression(p)||ts.isConditionalExpression(p))){
    if(ts.isConditionalExpression(p)&&p.condition===child)return
    child=p;p=p.parent
   }
   if(!p||!ts.isReturnStatement(p)&&!(ts.isArrowFunction(fn)&&p===fn))return
   if(wrapped){
    style='worker'
    status=wrapped.status
    unresolved=!status
   }else{
    style='next'
    const init=members(n.arguments[1])
    status=init?.get('status')
    unresolved=!!n.arguments[1]&&!init
   }
  }else{
   const chained=call(dest)==='status'
   if(!fn.parameters[1]||receiver(chained?dest.expression.expression:dest)!==fn.parameters[1])return
   style='express'
   if(chained)status=dest.arguments[0]
   unresolved=chained?!status:modifiedStatus.has(fn)
  }
  const item={...responseSite(n),response:shape(wrapped?.data||n.arguments[0])}
  const code=value(status)
  if(code&&ts.isNumericLiteral(code)&&/^[1-5]\d\d$/.test(code.text))item.status=Number(code.text)
  else if(status||unresolved){
   item.statusKnown=false
   limits.add('Some explicit response statuses are unresolved. Their payloads are excluded from success checks.')
  }
  if(!outputs.has(fn))outputs.set(fn,[])
  if(outputs.get(fn).length<64)outputs.get(fn).push({style,item})
  else limits.add('Response observation limit reached.')
 }
 function inspect(path,n,fn){
  if(ts.isExportDeclaration(n)&&!n.isTypeOnly&&n.exportClause&&ts.isNamedExports(n.exportClause)&&routeOf(path)){
   for(const e of n.exportClause.elements){
    if(e.isTypeOnly||!verb.test(e.name.text))continue
    const d=declaration(e.name)
    const target=d&&ts.isVariableDeclaration(d)?value(d.initializer):d
    register(path,e,target,e.name.text,routeOf(path),'next')
   }
  }
  if(ts.isFunctionLike(n)&&n.body){
   const v=n.parent
   const method=ts.isVariableDeclaration(v)?identifier(v.name):identifier(n.name)
   const exported=isExport(n)&&!n.modifiers.some(m=>m.kind===K.DefaultKeyword)||ts.isVariableDeclaration(v)&&isExport(v.parent.parent)
   if(verb.test(method)&&exported&&!archivedRoute(path)){
    if(/(?:^|\/)route\.[cm]?[jt]sx?$/.test(path))register(path,n,n,method,routeOf(path),'next')
    else limits.add('HTTP exports outside route modules need review.')
   }
  }
  if(ts.isCallExpression(n)){
   const member=call(n)
   if(global(n.expression,'fetch')||member==='fetch'&&['globalThis','window','self'].some(id=>global(n.expression.expression,id))){
    if(!adapters.internal(fn,n))fetchSite(path,n)
    else ctx.ignoredRequests?.add(n)
   }else if(member==='json')respond(n,fn)
   else if(member){
    if(['status','writeHead'].includes(member)&&fn?.parameters[1]&&receiver(n.expression.expression)===fn.parameters[1]&&
     property(n.parent)!=='json')modifiedStatus.add(fn)
    express.collect(path,n,member)
   }else if(ts.isIdentifier(n.expression)){
    // A declared guard wrapper identifies the policy inspection point.
    // It does not establish that this callback produces the route's JSON.
    const v=n.parent
    if(ts.isVariableDeclaration(v)&&v.initializer===n&&isExport(v.parent.parent)&&verb.test(identifier(v.name))&&routeOf(path)){
     const d=checker.getSymbolAtLocation(n.expression)?.declarations?.[0]
     const imported=d&&ts.isImportSpecifier(d)?(d.propertyName||d.name).text:undefined
     const callback=n.arguments[0]
     if((imported||n.expression.text)==='withApiGuard'&&callback&&(ts.isArrowFunction(callback)||ts.isFunctionExpression(callback))){
      register(path,n,callback,v.name.text,routeOf(path),'policy',{policyOnly:true,confidence:'candidate'})
      limits.add('Guarded route callbacks require separate HTTP response verification.')
     }
    }
    const worker=adapters.registration(path,n,loc(path,n).line)
    if(worker)register(path,n,worker.handler,worker.method,worker.route,'worker')
    else{
     const wrapped=adapters.response(n,fn)||adapters.send(n,fn)
     if(wrapped)respond(n,fn,wrapped)
     else{
      const client=adapters.client(n)
      if(client&&!adapters.internal(fn,n)){
       ctx.clientCalls.add(n)
       fetchSite(path,n,client)
      }
     }
    }
   }
  }
  if(ts.isPropertyAccessExpression(n)||ts.isElementAccessExpression(n)){
   const k=ts.isPropertyAccessExpression(n)?identifier(n.name):n.argumentExpression&&ts.isStringLiteral(n.argumentExpression)?name(n.argumentExpression):undefined
   const base=n.expression
   if(k==='statusCode'&&fn?.parameters[1]&&receiver(base)===fn.parameters[1]&&
      ts.isBinaryExpression(n.parent)&&n.parent.left===n)modifiedStatus.add(fn)
   if(k&&property(base)==='env'&&(global(base.expression,'process')||
    ts.isMetaProperty(base.expression)&&base.expression.keywordToken===K.ImportKeyword&&base.expression.name.text==='meta'))
    environment.push({...loc(path,n),key:k,origin:ts.isMetaProperty(base.expression)?'import.meta.env':'process.env'})
   else use(base,k,n)
  }
  if(ts.isVariableDeclaration(n)&&n.initializer&&ts.isObjectBindingPattern(n.name)){
   for(const p of n.name.elements)if(!p.dotDotDotToken)use(n.initializer,name(p.propertyName||p.name),p.name)
  }
 }
 let count=0
 function visit(path,n,fn,depth){
  if(++count>600000||environment.length>=4096||requests.length>=4096){
   limits.add('Contract observation limit reached.')
   return true
  }
  if(depth>256){limits.add('Deep contract syntax omitted.');return}
  if(ts.isFunctionLike(n))fn=n
  try{inspect(path,n,fn)}catch{limits.add('Some static contract references could not be inspected.')}
  return ts.forEachChild(n,c=>visit(path,c,fn,depth+1))
 }
 adapters.vercel(register)
 for(const [path,file] of files)if(visit(path,file,null,0))break
 express.finish()
 for(const {fn,style,item} of pending){
  try{forward(fn,style,item,forwarded)}catch{limits.add('Some JSON helpers could not be resolved.')}
  if(style==='shared'||style==='policy'){handlers.push(item);continue}
  const request=reads(fn.parameters[0])
  if(request)item.request=request
  const list=outputs.get(fn)?.filter(r=>r.style===style||style==='worker'&&r.style==='next'||style==='hosted')
  if(list?.length){
   for(const hit of list){
    if(handlers.length>=4096)break
    handlers.push({...item,...hit.item})
   }
  }else handlers.push(item)
  if(handlers.length>=4096){limits.add('Handler observation limit reached.');break}
 }
 return {patterns,requests:requests.map(({node,item})=>{
  const seen=reads(node)
  if(seen)item.reads=seen
  return item
 }),handlers,environment,...forwarded.length?{forwarded}:{},limits:[...limits]}
}

// Adapt only locally bound functions with a complete forwarding path. Names
// alone ("api", "route", "json") are not evidence of an HTTP boundary.
export function contractAdapters(ctx,scan,tools){
 const {ts,checker}=ctx
 const {declaration,global,value,call,members,literal,localRoute,limits}=tools
 const wrappers=new WeakMap(),workers=new WeakSet(),sites=new Map()
 let budget=120000
 for(const e of (scan.endpoints||[]).slice(0,4096)){
  const reg=e.registration
  if(!reg?.line||!reg.registry||!e.source||!e.methods?.length)continue
  const k=e.source+'\0'+reg.line
  if(!sites.has(k))sites.set(k,[])
  sites.get(k).push(e)
 }
 function bound(n,parameter){
  if(!n||!parameter||!ts.isIdentifier(n))return false
  if(ts.isShorthandPropertyAssignment(n.parent))
   return checker.getShorthandAssignmentValueSymbol(n.parent)?.valueDeclaration===parameter
  return declaration(n)===parameter
 }
 function target(n){
  if(!ts.isIdentifier(n.expression))return
  const x=value(n.expression)
  const fn=ts.isIdentifier(x)?declaration(x):x
  if(fn&&ts.isFunctionLike(fn)&&fn.body)return fn
 }
 function serialization(n,parameter){
  return call(n)==='stringify'&&global(n.expression.expression,'JSON')&&
   n.arguments.length===1&&bound(n.arguments[0],parameter)
 }
 function forwarded(n,body){
  if(!n||!body)return false
  if(serialization(n,body))return true
  if(!ts.isConditionalExpression(n)||!ts.isBinaryExpression(n.condition))return false
  const {left,operatorToken,right}=n.condition
  return bound(left,body)&&operatorToken.kind===ts.SyntaxKind.ExclamationEqualsEqualsToken&&
   global(right,'undefined')&&serialization(n.whenTrue,body)&&global(n.whenFalse,'undefined')
 }
 function describe(fn,depth=0){
  if(!fn||fn.asteriskToken||depth>8||fn.parameters.length<1||fn.parameters.length>2)return
  if(wrappers.has(fn))return wrappers.get(fn)
  wrappers.set(fn,undefined)
  const [path,options]=fn.parameters
  if(!ts.isIdentifier(path.name)||path.dotDotDotToken||path.initializer)return
  if(!options||ts.isIdentifier(options.name)){
   if(options?.dotDotDotToken||options?.initializer&&members(options.initializer)?.size!==0)return
   const [only,...rest]=ts.isBlock(fn.body)?fn.body.statements:[]
   let expr=only&&!rest.length&&ts.isReturnStatement(only)?only.expression:fn.body
   if(expr&&ts.isAwaitExpression(expr))expr=expr.expression
   if(!expr||!ts.isCallExpression(expr)||expr.arguments.length!==fn.parameters.length||
      !bound(expr.arguments[0],path)||options&&!bound(expr.arguments[1],options))return
   const direct=global(expr.expression,'fetch')
   const next=direct?{method:'GET',defaultOptions:true,raw:true}:describe(target(expr),depth+1)
   if(!next||expr.arguments.length>(next.arity??2)||!options&&!next.defaultOptions)return
   const result={...next,fetch:expr,arity:fn.parameters.length,defaultOptions:next.defaultOptions||!!options?.initializer}
   wrappers.set(fn,result)
   return result
  }
  if(!ts.isObjectBindingPattern(options.name)||
    options.initializer&&members(options.initializer)?.size!==0)return
  const bindings=new Map(options.name.elements.map(el=>[(el.propertyName||el.name).text,el]))
  const method=bindings.get('method'),body=bindings.get('body')
  if(!method||!body||body.initializer)return
  let fetch,invalid=false,remaining=4096
  function visit(n,depth){
   if(invalid)return
   if(--budget<0||--remaining<0||depth>128){
    invalid=true
    limits.add('Some wrapper bodies exceeded the HTTP analysis budget.')
    return
   }
   if(ts.isCallExpression(n)&&global(n.expression,'fetch')){
    if(fetch)invalid=true
    fetch=n
   }
   if(ts.isBinaryExpression(n)&&ts.isAssignmentOperator(n.operatorToken.kind)||
      ts.isPrefixUnaryExpression(n)||ts.isPostfixUnaryExpression(n)){
    let left=n.left||n.operand
    while(ts.isPropertyAccessExpression(left)||ts.isElementAccessExpression(left))left=left.expression
    if([path,method,body].some(p=>bound(left,p)))invalid=true
   }
   ts.forEachChild(n,c=>visit(c,depth+1))
  }
  visit(fn.body,0)
  if(invalid||!fetch||!bound(fetch.arguments[0],path))return
  let parent=fetch.parent
  while(parent!==fn){
   if(!parent||ts.isFunctionLike(parent))return
   parent=parent.parent
  }
  const init=members(fetch.arguments[1])
  if(!init||!bound(init.get('method'),method)||!forwarded(init.get('body'),body))return
  const result={fetch,method:literal(method.initializer),defaultOptions:!!options.initializer}
  wrappers.set(fn,result)
  return result
 }
 function client(n){
  if(!n.arguments.length||n.arguments.length>2)return
  const descriptor=describe(target(n))
  if(!descriptor||n.arguments.length>(descriptor.arity||2)||!descriptor.defaultOptions&&n.arguments.length<2)return
  return descriptor
 }
 function registration(path,n,line){
  const entries=sites.get(path+'\0'+line)
  if(!entries||n.arguments.length<3)return
  const fn=target(n),handler=n.arguments[2]
  if(!fn||fn.name?.text!=='route'||!ts.isArrowFunction(handler))return
  const method=literal(n.arguments[0]),route=localRoute(literal(n.arguments[1]))
  if(!route||!method)return
  const matches=entries.filter(e=>e.registration.registry===fn.getSourceFile().fileName&&
   e.methods.includes(method)&&localRoute(e.route)===route)
  if(matches.length!==1)return
  workers.add(handler)
  return {method,route,handler}
 }
 function response(n,fn){
  if(!fn||!workers.has(fn)||!n.arguments.length)return
  const adapter=target(n)
  if(!adapter||adapter.parameters.length<2)return
  const [data,status]=adapter.parameters
  const body=adapter.body
  const result=ts.isBlock(body)?body.statements.length===1&&ts.isReturnStatement(body.statements[0])&&body.statements[0].expression:body
  if(!result||!ts.isNewExpression(result)||!global(result.expression,'Response')||
     !serialization(result.arguments?.[0],data))return
  const init=members(result.arguments[1])
  if(!init||!bound(init.get('status'),status))return
  return {status:n.arguments[1]||status.initializer}
 }
 const delegated=new WeakSet()
 const exported=new WeakMap()
 function definitions(file){
  if(exported.has(file))return exported.get(file)
  const items=new Map(),defaults=[]
  for(const stmt of file.statements){
   if(stmt.modifiers?.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword)||ts.isExportAssignment(stmt)&&!stmt.isExportEquals||
     ts.isExportDeclaration(stmt)&&stmt.exportClause&&ts.isNamedExports(stmt.exportClause)&&
      stmt.exportClause.elements.some(el=>el.name.text==='default'))defaults.push(stmt)
   if(ts.isFunctionDeclaration(stmt))items.set(stmt.name?.text||'default',stmt)
   if(ts.isVariableStatement(stmt))for(const d of stmt.declarationList.declarations){
    if(d.initializer&&ts.isArrowFunction(d.initializer))items.set(d.name.text,d.initializer)
   }
   if(ts.isExportAssignment(stmt)&&ts.isArrowFunction(stmt.expression))items.set('default',stmt.expression)
  }
  const report={items,entry:defaults.length===1?defaults[0]:null}
  exported.set(file,report)
  return report
 }
 // scan-vercel has already verified a default API export, static module
 // chain and a guarded allow-list. Keep opaque selectors opaque.
 function vercel(register){
  for(const route of (scan.endpoints||[]).slice(0,4096)){
   const {handler,guard,methods,source}=route
   if(route.registration||!guard?.path||!handler?.symbol||!methods?.length||
     !/(?:^|\/)api\/.+\.[cm]?[jt]s$/.test(source))continue
   const file=ctx.files.get(source),module=ctx.files.get(handler.path)
   const path=localRoute(route.route.replace(/\[([\w]+)\]/g,':$1'))
   const entry=file&&definitions(file).entry
   let fn=module&&definitions(module).items.get(handler.symbol)
   if(handler.factory&&fn?.body&&ts.isBlock(fn.body)){
    const statements=fn.body.statements
    fn=statements.length===1&&ts.isReturnStatement(statements[0])?statements[0].expression:null
    if(fn&&!ts.isArrowFunction(fn))fn=null
   }
   if(!path||!entry||!fn?.body){
    limits.add('Some hosted API declarations were unavailable in the syntax inventory.')
    continue
   }
   delegated.add(fn)
   if(handler.factory||handler.path!==guard.path||handler.symbol!==guard.symbol)
    limits.add('Delegated hosted handlers can have additional response branches.')
   if(methods.length>1)limits.add('Hosted handlers with shared methods require response branch review.')
   for(const method of methods)if(/^(?:GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH)$/.test(method))
    register(source,entry,fn,method,path,methods.length>1?'shared':'hosted')
  }
 }
 function send(n,fn){
  if(!fn||!delegated.has(fn)||n.arguments.length!==3||!bound(n.arguments[0],fn.parameters[1]))return
  const adapter=target(n)
  if(!adapter||adapter.parameters.length!==3||!ts.isBlock(adapter.body)||adapter.body.statements.length!==2)return
  const [client,status,data]=adapter.parameters
  const [write,end]=adapter.body.statements.map(s=>s.expression)
  if(call(write)!=='writeHead'||!bound(write.expression.expression,client)||!bound(write.arguments[0],status)||
    call(end)!=='end'||!bound(end.expression.expression,client)||!serialization(end.arguments[0],data))return
  return {status:n.arguments[1],data:n.arguments[2]}
 }
 return {client,registration,response,vercel,send,internal:(fn,n)=>describe(fn)?.fetch===n}
}

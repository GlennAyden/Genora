import {archivedRoute} from './route-source.mjs'
const eventName=/^(?:on[A-Z][\w$]{0,52}|action|formAction)$/
const safeTag=/^[A-Za-z][\w-]{0,63}$/
const appPage=/(?:^|\/)app\/(?:.*\/)?page\.[cm]?[jt]sx?$/
const httpRoute=/(?:^|\/)route\.[cm]?[jt]sx?$/
const verb=/^(?:GET|POST|PATCH|PUT|DELETE|HEAD|OPTIONS)$/

// Directives count only in the directive prologue. Looking for a string
// anywhere in the source would turn unrelated code into a server action.
function directive(ts,body){
 for(const s of body?.statements||[]){
  if(!ts.isExpressionStatement(s)||!ts.isStringLiteral(s.expression))break
  if(s.expression.text==='use server'||s.expression.text==='use client')return s.expression.text
 }
}

// Handler names are not identities. An anonymous middleware callback is
// identified by its defining module and exact syntax offset, even if several
// verbs are registered on the same line. Project registration metadata only.
export function registeredHandlers(ctx,active,nodes,observations,limits){
 const rows=observations?.handlers
 if(!Array.isArray(rows)||!rows.length)return []
 if(rows.length>4096){
  limits.add('HTTP handler registration budget exceeded. Narrow the scan scope.')
  return []
 }
 const positions=new Map(),registrations=new Map()
 const position=(path,start)=>path+'\0'+start
 for(const s of active){
  const n=nodes.get(s.id),file=ctx.files.get(s.path)
  if(!file||n.getSourceFile()!==file)continue
  const k=position(s.path,n.getStart(file))
  positions.set(k,positions.has(k)?null:s.id)
 }
 for(const r of rows){
  if(!r||!ctx.files.has(r.path)||!verb.test(r.method)||typeof r.route!=='string'||
     !r.route.startsWith('/')||r.route.length>512||/[?#\x00-\x20]/.test(r.route)){
   limits.add('Some HTTP registrations lack an inspected route or source.')
   continue
  }
  const {path,method,route,line,registerStart,handlerStart}=r
  const group=JSON.stringify([path,method,route])
  const id=Number.isSafeInteger(handlerStart)&&positions.get(position(r.handlerPath??path,handlerStart))
  if(!id||!Number.isSafeInteger(line)||line<1){
   limits.add('Some HTTP handler locations are unavailable in the syntax inventory.')
   registrations.set(group,null)
   continue
  }
  const confidence=r.policyOnly||r.confidence==='candidate'?'candidate':'observed'
  const prior=registrations.get(group)
  if(prior===null)continue
  if(!prior)registrations.set(group,{registerStart,item:{id,path,method,route,line,confidence,...r.framework?{framework:r.framework}:{},...r.middleware?{middleware:r.middleware}:{}}})
  else if(prior.item.id!==id||prior.registerStart!==registerStart||prior.item.line!==line){
   limits.add('Multiple HTTP registrations share a route and method. Review the handler manually.')
   registrations.set(group,null)
  }else if(confidence==='candidate')prior.item.confidence=confidence
 }
 return [...registrations.values()].filter(Boolean).map(r=>r.item)
}

export function flowRoles(ctx,nodes,limits,registered=[]){
 const {ts,files}=ctx
 function resolveExpression(n){
  try{return ctx.resolveExpression(n)}
  catch{limits.add('Some component or event bindings could not be resolved.')}
 }
 const defaults=new Set(),mode=new Map(),handlers=new Set(registered.map(row=>row.id))
 for(const [path,file] of files){
  mode.set(path,directive(ts,file))
  for(const s of file.statements){
   if(ts.isExportAssignment(s)&&!s.isExportEquals){
    const target=resolveExpression(s.expression)
    if(target?.path===path)defaults.add(target.id)
   }
   if(ts.isExportDeclaration(s)&&!s.isTypeOnly&&s.exportClause&&ts.isNamedExports(s.exportClause))
    for(const e of s.exportClause.elements)if(!e.isTypeOnly&&e.name.text==='default'){
     const target=resolveExpression(e.propertyName||e.name)
     if(target?.path===path)defaults.add(target.id)
    }
  }
 }
 function role(row,jsx){
  const {id,path,name}=row,node=nodes.get(id),boundary=mode.get(path)
  const primary=defaults.has(id)||node.modifiers?.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword)
  const entry=primary&&appPage.test(path)
  const server=directive(ts,node.body)==='use server'||boundary==='use server'&&row.exported
  if(server){
   if(boundary==='use client'){limits.add('Server directive in a client module requires review.');return}
   return {id,role:'server-action'}
  }
  if(entry||jsx&&(primary||/^[A-Z]/.test(name))){
   const kind=boundary==='use client'?'client-component':entry?'server-component':'component'
   return {id,role:kind,...entry?{entry:true}:primary?{defaultComponent:true}:{}}
  }
  if(handlers.has(id)||row.exported&&verb.test(name)&&httpRoute.test(path)&&!archivedRoute(path))return {id,role:'handler'}
 }
 // Only attribute the binding itself. An inline function owns its own
 // calls. A handler factory call does not identify the returned function.
 function event(n){
  const name=n.name.text
  if(!eventName.test(name))return
  const tag=n.parent.parent.tagName
  const element=ts.isIdentifier(tag)&&safeTag.test(tag.text)?tag.text:'element'
  if(name==='action'&&element!=='form'&&/^[a-z]/.test(element))return
  if(name==='formAction'&&!['button','input'].includes(element)&&/^[a-z]/.test(element))return
  const item={event:name,element}
  if(!n.initializer||!ts.isJsxExpression(n.initializer)||!n.initializer.expression)
   return {...item,confidence:'unmapped'}
  let expr=n.initializer.expression
  let possible=false
  if(ts.isCallExpression(expr)&&ts.isPropertyAccessExpression(expr.expression)&&expr.expression.name.text==='bind'){
   expr=expr.expression.expression
   possible=true
  }
  const target=callback(expr,n)
  if(!target)return {...item,confidence:'unmapped'}
  // A subsequent spread or repeated property can replace a static handler.
  const props=n.parent.properties
  if(props.length>128||props.some(p=>p.pos>n.pos&&(ts.isJsxSpreadAttribute(p)||p.name?.text===name)))possible=true
  handlers.add(target.id)
  return {...item,to:target.id,confidence:possible?'candidate':'observed'}
 }
 function callback(expr,n){
  const target=resolveExpression(expr)
  if(!target?.id||!nodes.has(target.id)||target.declarationOnly||!['function','arrow','method'].includes(target.kind))
   return
  if(target.path!==n.getSourceFile().fileName&&!ts.isExternalModule(nodes.get(target.id).getSourceFile()))
   return
  return target
 }
 return {event,role,callback}
}

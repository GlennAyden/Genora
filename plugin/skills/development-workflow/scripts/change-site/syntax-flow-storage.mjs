import {isQueryOperation} from './data-actions.mjs'
// Attribute explicit model calls to a function's lexical scope. Keep field
// identifiers only. A familiar CRUD method on a UI object is not a query.
const isClient=/^(?:prisma|db|tx|database)$/i
const safe=/^(?!__proto__$|prototype$|constructor$)[A-Za-z_$][\w$]{0,95}$/
const clauses=new Set(['where','select','data','create','update'])
const ignored=new Set(['OR','AND','NOT','_count'])

export function storageObserver({ts,checker},limits){
 const seen=new WeakMap()
 let remaining=80000
 function client(n,depth=0){
  if(depth>10||!ts.isIdentifier(n))return
  const sym=checker.getSymbolAtLocation(n)
  if(!sym)return isClient.test(n.text)?'candidate':undefined
  if(seen.has(sym))return seen.get(sym)
  seen.set(sym,undefined)
  const decl=sym.declarations?.length===1&&sym.declarations[0]
  if(!decl)return
  let confidence
  if(ts.isImportSpecifier(decl)&&!decl.isTypeOnly&&!decl.parent.parent.isTypeOnly){
   if(isClient.test((decl.propertyName||decl.name).text))confidence='observed'
  }else if(ts.isImportClause(decl)&&!decl.isTypeOnly&&isClient.test(n.text))confidence='observed'
  else if(ts.isParameter(decl)){
   const call=decl.parent.parent
   if(ts.isCallExpression(call)&&call.arguments[0]===decl.parent&&decl.parent.parameters[0]===decl&&
     ts.isPropertyAccessExpression(call.expression)&&call.expression.name.text==='$transaction')
    confidence=client(call.expression.expression,depth+1)
   else if(isClient.test(n.text))confidence='candidate'
  }else if(ts.isVariableDeclaration(decl)&&(decl.parent.flags&ts.NodeFlags.Const)){
   const init=decl.initializer
   if(init&&ts.isNewExpression(init)&&ts.isIdentifier(init.expression)){
    const ctor=checker.getSymbolAtLocation(init.expression)?.declarations?.[0]
    if(ctor&&ts.isImportSpecifier(ctor)&&!ctor.isTypeOnly&&!ctor.parent.parent.isTypeOnly&&
      (ctor.propertyName||ctor.name).text==='PrismaClient')confidence='observed'
    else if(!ctor&&init.expression.text==='PrismaClient')confidence='candidate'
   }else if(init&&ts.isIdentifier(init))confidence=client(init,depth+1)
   else if(isClient.test(n.text)&&(!init||ts.isCallExpression(init)))confidence='candidate'
  }
  seen.set(sym,confidence)
  return confidence
 }
 function fields(arg){
  const columns=new Set(),reads=[],writes=new Set()
  if(!arg||!ts.isObjectLiteralExpression(arg))return {columns:[]}
  for(const group of arg.properties){
   if(--remaining<0)break
   if(!ts.isPropertyAssignment(group)||!ts.isIdentifier(group.name)||!clauses.has(group.name.text)||
    !ts.isObjectLiteralExpression(group.initializer))continue
   for(const p of group.initializer.properties){
    if(--remaining<0||columns.size>=96){limits.add('Some query fields exceeded the flow analysis limit.');break}
    if(!(ts.isPropertyAssignment(p)||ts.isShorthandPropertyAssignment(p))||!ts.isIdentifier(p.name))continue
    const k=p.name.text
    if(!safe.test(k)||ignored.has(k))continue
    if(group.name.text==='select'&&p.initializer?.kind!==ts.SyntaxKind.TrueKeyword)continue
    if(p.initializer&&(ts.isObjectLiteralExpression(p.initializer)||ts.isArrayLiteralExpression(p.initializer))){
     const filter=group.name.text==='where'&&ts.isObjectLiteralExpression(p.initializer)&&p.initializer.properties.length>0&&
      p.initializer.properties.every(child=>ts.isPropertyAssignment(child)&&/^(equals|in|notIn|gt|gte|lt|lte|contains|startsWith|endsWith)$/.test(child.name.text))
     if(!filter){limits.add('Nested ORM input requires field review.');continue}
    }
    columns.add(k)
    if(group.name.text==='select'||group.name.text==='where')reads.push({field:k,role:group.name.text==='where'?'filter':'select'})
    else writes.add(k)
   }
  }
  if(remaining<0)limits.add('Some query fields exceeded the flow analysis limit.')
  return {columns:[...columns],reads,writes:[...writes]}
 }
 return call=>{
  const expr=call.expression
  if(!ts.isPropertyAccessExpression(expr))return
  if(['commit','rollback'].includes(expr.name.text)&&client(expr.expression))
   return {transaction:expr.name.text,confidence:'candidate'}
  if(!isQueryOperation(expr.name.text))return
  const model=expr.expression
  if(!ts.isPropertyAccessExpression(model)||!ts.isIdentifier(model.name)||!safe.test(model.name.text))return
  const confidence=client(model.expression)
  if(!confidence)return
  return {entity:model.name.text,operation:expr.name.text,...fields(call.arguments[0]),
   confidence:ts.isOptionalChain(call)||ts.isOptionalChain(expr)||ts.isOptionalChain(model)?'candidate':confidence}
 }
}

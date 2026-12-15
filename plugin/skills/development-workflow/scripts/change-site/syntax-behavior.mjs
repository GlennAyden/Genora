import {createHash} from 'node:crypto'

const digest=()=>createHash('sha256')
const maxNodes=64000,maxDepth=160,maxRows=64

// A structural comparison, never proof that a refactor preserves behavior.
// Only plain parameters and direct function-body locals can be normalized.
// Preserve property keys, method names, public names and ambiguous bindings.
function fingerprints(ts,root,file,limits){
 const K=ts.SyntaxKind,syntax=digest(),behavior=digest()
 const order=[],keep=new Set(),keys=new WeakSet()
 let dynamic=false,count=0,scopes=0,limited=false
 function visit(n,scope,depth){
  if(limited)return
  if(++count>maxNodes||depth>maxDepth){limited=true;return}
  if(ts.isFunctionLike(n))scope={fn:n,index:++scopes,names:new Map(),outer:scope,defaults:n.parameters.some(arg=>arg.initializer)}
  if(ts.isWithStatement(n)||ts.isCallExpression(n)&&n.expression.text==='eval')dynamic=true
  if(ts.isIdentifier(n)){
   const p=n.parent,name=n.text
   if(p?.name===n){
    if(ts.isPropertyAccessExpression(p)||ts.isPropertyAssignment(p)||ts.isMethodDeclaration(p)||
       ts.isPropertyDeclaration(p)||ts.isPropertySignature(p)||ts.isMethodSignature(p)){
     keys.add(n)
    }else if(scope?.fn.body&&(
     ts.isParameter(p)&&p.parent===scope.fn&&!p.modifiers?.length&&name!=='this'||
     ts.isVariableDeclaration(p)&&p.parent.parent?.parent===scope.fn.body&&
      ts.isVariableStatement(p.parent.parent)&&!scope.defaults&&
      !(p.initializer&&(ts.isFunctionLike(p.initializer)||ts.isClassExpression(p.initializer)))
    )){
     if(scope.names.has(name))keep.add(name)
     scope.names.set(name,scope.names.size)
    }else keep.add(name) // Includes shorthand object keys and destructuring.
   }else if(p?.propertyName===n||p?.tagName===n||p?.label===n||p?.right===n&&ts.isQualifiedName(p))keys.add(n)
   if(name==='arguments'||name==='eval')keep.add(name)
  }
  order.push([n,scope])
  ts.forEachChild(n,child=>visit(child,scope,depth+1))
  order.push(null)
 }
 visit(root,null,0)
 if(limited){
  limits.add('Syntax comparison reached its size or nesting limit. Only an exact source digest is available.')
  const exact=digest().update(file.text.slice(root.pos,root.end)).digest('hex')
  return {syntaxHash:exact,behaviorHash:exact,limited}
 }
 if(dynamic)limits.add('Dynamic scope prevents safe local rename comparison.')
 function value(n){
  if(ts.isSourceFile(n))return null
  if(ts.isVariableDeclarationList(n))return n.flags&(ts.NodeFlags.Let|ts.NodeFlags.Const|ts.NodeFlags.Using|ts.NodeFlags.AwaitUsing)
  if(ts.isPrefixUnaryExpression(n)||ts.isPostfixUnaryExpression(n)||ts.isTypeOperatorNode(n))return n.operator
  if(ts.isForStatement(n))return [!!n.initializer,!!n.condition,!!n.incrementor]
  if(ts.isExportAssignment(n))return !!n.isExportEquals
  if(n.isTypeOnly!==undefined)return n.isTypeOnly
  if(typeof n.text==='string')return n.rawText??n.text
  return null
 }
 for(const entry of order){
  if(!entry){syntax.update(')');behavior.update(')');continue}
  const [n,scope]=entry,part=JSON.stringify([n.kind,value(n)])
  let normalized=part
  if(!dynamic&&n.kind===K.Identifier&&!keys.has(n)&&!keep.has(n.text)){
   for(let s=scope;s;s=s.outer)if(s.names.has(n.text)){
    normalized=JSON.stringify([n.kind,'local',s.index,s.names.get(n.text)])
    break
   }
  }
  syntax.update(part)
  behavior.update(normalized)
 }
 return {syntaxHash:syntax.digest('hex'),behaviorHash:behavior.digest('hex')}
}

function unwrap(ts,n){
 while(n&&(ts.isParenthesizedExpression(n)||ts.isAsExpression(n)||ts.isNonNullExpression(n)||
  ts.isTypeAssertionExpression(n)||ts.isSatisfiesExpression(n)||ts.isAwaitExpression(n)))n=n.expression
 return n
}

function condition(ts,n){
 const x=unwrap(ts,n)
 if(!x)return 'unconditional'
 if(ts.isBinaryExpression(x))return ts.tokenToString(x.operatorToken.kind)||'binary'
 if(ts.isPrefixUnaryExpression(x))return ts.tokenToString(x.operator)||'unary'
 if(ts.isCallExpression(x))return 'predicate'
 if(ts.isPropertyAccessExpression(x)||ts.isElementAccessExpression(x))return 'property'
 return 'value'
}

function responseStatus(ts,x){
 const http=n=>n&&ts.isNumericLiteral(n)&&Number.isInteger(+n.text)&&+n.text>=100&&+n.text<=599?+n.text:undefined
 function property(obj,key){
  if(!obj||!ts.isObjectLiteralExpression(obj))return
  let value
  for(const p of obj.properties){
   if(!p.name||ts.isComputedPropertyName(p.name))return
   if(p.name.text===key)value=ts.isPropertyAssignment(p)?http(p.initializer):undefined
  }
  return value
 }
 if(!x)return
 if(ts.isObjectLiteralExpression(x))return property(x,'statusCode')
 if(ts.isNewExpression(x)&&ts.isIdentifier(x.expression)&&['Response','NextResponse'].includes(x.expression.text))
  return property(x.arguments?.[1],'status')
 if(!ts.isCallExpression(x)||!ts.isPropertyAccessExpression(x.expression))return
 const method=x.expression.name.text,receiver=x.expression.expression
 if(method==='json'&&ts.isIdentifier(receiver)&&['Response','NextResponse'].includes(receiver.text))return property(x.arguments[1],'status')
 const call=['send','end','json'].includes(method)?receiver:x
 if(!ts.isCallExpression(call)||!ts.isPropertyAccessExpression(call.expression))return
 const target=call.expression.expression
 if(ts.isIdentifier(target)&&['res','response','reply'].includes(target.text)&&['status','sendStatus','code'].includes(call.expression.name.text))
  return http(call.arguments[0])
}

export function explicitOutcome(ts,x){
 const status=responseStatus(ts,x)
 if(status!==undefined){
  const path=status>=400?'failure':status>=300?'redirect':status>=200?'success':'informational'
  return {kind:'response',status,path}
 }
 if(x&&ts.isCallExpression(x)&&ts.isPropertyAccessExpression(x.expression)){
  const receiver=x.expression.expression,method=x.expression.name.text
  if(ts.isIdentifier(receiver)&&receiver.text==='Promise'&&['reject','resolve'].includes(method))
   return {kind:method,path:method==='reject'?'failure':'success'}
 }
}

// Classify explicit syntax in this scope. HTTP outcomes are static response
// hints. No branch reachability or runtime execution is inferred here.
export function syntaxBehavior(ts,node){
 const file=node.getSourceFile(),limits=new Set(),branches=[],outcomes=[]
 const {syntaxHash,behaviorHash,limited}=fingerprints(ts,node,file,limits)
 const report=()=>({syntaxHash,behaviorHash,branches,outcomes,limits:[...limits]})
 if(limited)return report()
 const anchor=ts.isVariableDeclaration(node)||ts.isPropertyDeclaration(node)?unwrap(ts,node.initializer)||node:node
 function record(rows,n,kind,extra={}){
  if(rows.length>=maxRows){limits.add(rows===branches?'Branch evidence capped.':'Outcome evidence capped.');return}
  const line=file.getLineAndCharacterOfPosition(n.getStart(file)).line+1
  rows.push({line,kind,...extra})
 }
 function result(n,expr,implicit=false){
  const x=unwrap(ts,expr)
  if(x&&ts.isConditionalExpression(x)){
   result(x.whenTrue,x.whenTrue,implicit)
   result(x.whenFalse,x.whenFalse,implicit)
   return
  }
  const observed=explicitOutcome(ts,x)
  if(observed){
   const {kind,...extra}=observed
   return record(outcomes,n,kind,extra)
  }
  if(!implicit)record(outcomes,n,'return',{path:'unknown'})
 }
 function visit(n){
  if(n!==anchor&&(ts.isFunctionLike(n)||ts.isClassLike(n)))return
  const branch=(kind,expr)=>record(branches,n,kind,{condition:condition(ts,expr)})
  if(ts.isIfStatement(n))branch('if',n.expression)
  else if(ts.isConditionalExpression(n))branch('conditional',n.condition)
  else if(ts.isSwitchStatement(n))branch('switch',n.expression)
  else if(ts.isCaseClause(n))branch('case',n.expression)
  else if(ts.isDefaultClause(n))record(branches,n,'default')
  else if(ts.isForStatement(n))branch('loop',n.condition)
  else if(ts.isForOfStatement(n)||ts.isForInStatement(n)||ts.isWhileStatement(n)||ts.isDoStatement(n))branch('loop',n.expression)
  else if(ts.isBinaryExpression(n)&&['&&','||','??'].includes(ts.tokenToString(n.operatorToken.kind)))branch('logical',n)
  else if(ts.isCatchClause(n)){
   record(branches,n,'catch')
   record(outcomes,n,'catch',{path:'handled'})
  }else if(ts.isThrowStatement(n))record(outcomes,n,'throw',{path:'failure',constructed:ts.isNewExpression(n.expression)})
  else if(ts.isReturnStatement(n))result(n,n.expression)
  else if(ts.isArrowFunction(n)&&!ts.isBlock(n.body))result(n.body,n.body)
  else if(ts.isExpressionStatement(n))result(n,n.expression,true)
  ts.forEachChild(n,visit)
 }
 visit(anchor)
 return report()
}

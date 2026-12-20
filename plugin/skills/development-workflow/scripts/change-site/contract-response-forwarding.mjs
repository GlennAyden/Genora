// These observations describe the expression returned by a callback.
// A guard or framework can still replace it. Never evaluate a helper, read
// another file or resolve a function by its spelling.
export function responseForwarding(ctx,tools){
 const {ts,checker,files}=ctx,K=ts.SyntaxKind
 const {declaration,unbox,members,global,field,loc,limits}=tools
 let budget=64000
 const signature=new WeakMap()
 function imported(n){
  if(!n||!ts.isIdentifier(n))return
  const defs=checker.getSymbolAtLocation(n)?.declarations
  const d=defs?.length===1&&defs[0]
  if(d&&ts.isImportSpecifier(d)&&!d.isTypeOnly&&!d.parent.parent.isTypeOnly)return d
 }
 function jsonFactory(n){
  if(!ts.isPropertyAccessExpression(n)||n.name.text!=='json'||n.questionDotToken)return false
  if(global(n.expression,'Response'))return true
  const d=imported(n.expression)
  return d&&(d.propertyName||d.name).text==='NextResponse'&&d.parent.parent.parent.moduleSpecifier?.text==='next/server'
 }
 function descriptor(fn){
  if(!fn||!ts.isFunctionDeclaration(fn)||!fn.body||fn.asteriskToken||!ts.isSourceFile(fn.parent)||
    files.get(fn.getSourceFile().fileName)!==fn.getSourceFile()||fn.parameters.length>2||
    fn.parameters.some(p=>!ts.isIdentifier(p.name)||p.initializer||p.dotDotDotToken))return
  if(signature.has(fn))return signature.get(fn)
  signature.set(fn,null)
  const statements=fn.body.statements
  if(statements.length!==1||!ts.isReturnStatement(statements[0]))return
  const call=unbox(statements[0].expression)
  if(!call||!ts.isCallExpression(call)||call.questionDotToken||!jsonFactory(call.expression)||
    !call.arguments.length||call.arguments.length>2)return
  const props=members(call.arguments[0])
  if(!props?.size)return
  const result={call,props}
  signature.set(fn,result)
  return result
 }
 // null means unknown, undefined means no status override. A later spread
 // of an omitted optional parameter preserves the preceding literal status.
 function initStatus(expr,param,arg,depth=0){
  if(!expr)return
  if(depth>6||--budget<0)return null
  const x=unbox(expr)
  if(param&&ts.isIdentifier(x)&&declaration(x)===param)return initStatus(arg,null,null,depth+1)
  if(global(x,'undefined'))return
  if(!ts.isObjectLiteralExpression(x)||x.properties.length>64)return null
  let status,seen=false
  for(const p of x.properties){
   if(ts.isSpreadAssignment(p)){
    const other=initStatus(p.expression,param,arg,depth+1)
    if(other!==undefined)status=other
   }else if(!p.name||ts.isComputedPropertyName(p.name)||p.name.text==='__proto__')return null
   else if(p.name.text==='status'){
    if(seen||!ts.isPropertyAssignment(p))return null
    seen=true
    const v=unbox(p.initializer)
    status=ts.isNumericLiteral(v)&&/^[2-5]\d\d$/.test(v.text)&&![204,205,304].includes(+v.text)?+v.text:null
   }
  }
  return status
 }
 function literalType(n){
  if(ts.isStringLiteralLike(n)||ts.isNumericLiteral(n)||ts.isArrayLiteralExpression(n)||
    ts.isObjectLiteralExpression(n)||[K.TrueKeyword,K.FalseKeyword,K.NullKeyword].includes(n.kind))return field(n)
  return 'unknown'
 }
 function returned(expr){
  const n=unbox(expr)
  if(!n||!ts.isCallExpression(n)||n.questionDotToken||!imported(n.expression)||
    n.arguments.length>2||n.arguments.some(a=>ts.isSpreadElement(a)))return
  const fn=declaration(n.expression)
  const info=descriptor(fn)
  if(!info)return
  const {call,props}=info
  const [data,init]=fn.parameters
  const response={}
  for(const [k,v] of props){
   if(--budget<0)return
   const x=unbox(v)
   if(data&&ts.isIdentifier(x)&&declaration(x)===data){
    if(!n.arguments[0]||global(n.arguments[0],'undefined'))return
    response[k]=literalType(unbox(n.arguments[0]))
   }else{
    const type=literalType(x)
    if(type==='unknown')return
    response[k]=type
   }
  }
  const status=initStatus(call.arguments[1],init,n.arguments[1])
  if(status===null)limits.add('Some forwarded JSON statuses depend on runtime options.')
  return {confidence:'candidate',basis:'returned JSON helper',...tools.responseSite(n),
   helperPath:fn.getSourceFile().fileName,helperLine:loc('',call).line,response,
   ...status===null?{statusKnown:false}:{status:status??200}}
 }
 function collect(fn,style,item,rows){
  if(!['policy','next'].includes(style))return
  if(style==='policy'&&(!ts.isCallExpression(fn.parent)||!imported(fn.parent.expression)))return
  function observe(expr,depth=0){
   if(depth>32){limits.add('Nested forwarded response limit reached.');return}
   if(--budget<0||rows.length>=4096){limits.add('Forwarded response limit reached.');return}
   const branch=unbox(expr)
   if(branch&&ts.isConditionalExpression(branch)){
    observe(branch.whenTrue,depth+1);observe(branch.whenFalse,depth+1)
    return
   }
   const result=returned(expr)
   if(result)rows.push({...item,...result,policyOnly:false})
  }
  if(!ts.isBlock(fn.body)){observe(fn.body);return}
  // Only direct returns and simple guard clauses. A nested callback or a
  // discarded call can never supply response evidence for its parent.
  for(const s of fn.body.statements){
   if(--budget<0){limits.add('Forwarded response limit reached.');return}
   if(ts.isReturnStatement(s)){observe(s.expression);return}
   if(ts.isThrowStatement(s))return
   if(ts.isIfStatement(s)&&!s.elseStatement){
    const branch=ts.isBlock(s.thenStatement)&&s.thenStatement.statements.length===1?s.thenStatement.statements[0]:s.thenStatement
    if(s.expression.kind===K.FalseKeyword)continue
    if(ts.isReturnStatement(branch))observe(branch.expression)
    else if(!ts.isThrowStatement(branch))return
    if(s.expression.kind===K.TrueKeyword)return
   }else if(!ts.isVariableStatement(s)&&!ts.isExpressionStatement(s))return
  }
 }
 return collect
}

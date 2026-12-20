// Local, immutable bindings only. Keep identifiers and coordinates, never
// values, expressions, bodies, or guessed transformations across a call.
export function fieldTrace({ts,checker},limits){
 let remaining=50000
 const safe=x=>x&&ts.isIdentifier(x)&&/^[A-Za-z_$][\w$]{0,95}$/.test(x.text)
 const strip=x=>{
  while(x&&(ts.isAwaitExpression(x)||ts.isParenthesizedExpression(x)||ts.isAsExpression(x)))x=x.expression
  return x
 }
 const decl=n=>{
  const d=checker.getSymbolAtLocation(n)?.declarations
  return d?.length===1?d[0]:null
 }
 const immutable=x=>x&&ts.isVariableDeclaration(x)&&!!(x.parent.flags&ts.NodeFlags.Const)
 return (fn,call,item,loc)=>{
  const data=call.arguments[0]
  if(!data||!ts.isObjectLiteralExpression(data)||!ts.isBlock(fn.body))return
  const inputs=[],outputs=[]
  const parameter=fn.parameters[0]
  const request=n=>n&&safe(n)&&decl(n)===parameter&&/^(req|request)$/i.test(n.text)
  function body(n){
   const x=strip(n)
   if(!x||mutated.has(parameter))return false
   if(ts.isCallExpression(x)&&ts.isPropertyAccessExpression(x.expression))
    return x.expression.name.text==='json'&&request(x.expression.expression)
   return ts.isPropertyAccessExpression(x)&&x.name.text==='body'&&request(x.expression)
  }
  const guard=new Map(),mutated=new Set()
  function changes(n,depth=0){
   if(--remaining<0||depth>64){remaining=-1;return}
   const write=ts.isBinaryExpression(n)&&n.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&n.operatorToken.kind<=ts.SyntaxKind.LastAssignment?n.left:
    ts.isDeleteExpression(n)?n.expression:ts.isPostfixUnaryExpression(n)||ts.isPrefixUnaryExpression(n)&&[ts.SyntaxKind.PlusPlusToken,ts.SyntaxKind.MinusMinusToken].includes(n.operator)?n.operand:null
   if(write){
    let base=strip(write)
    while(ts.isPropertyAccessExpression(base)||ts.isElementAccessExpression(base))base=strip(base.expression)
    if(safe(base))mutated.add(decl(base))
   }
   ts.forEachChild(n,c=>changes(c,depth+1))
  }
  changes(fn.body)
  if(remaining<0){limits.add('Field lineage budget reached.');return {inputs:[],outputs:[],gap:'inspection limit'}}
  const top=fn.body.statements
  for(const s of top){
   if(--remaining<0)break
   if(s.end>=call.pos||!ts.isIfStatement(s)||s.elseStatement)continue
   const condition=s.expression
   const stop=ts.isBlock(s.thenStatement)?s.thenStatement.statements[0]:s.thenStatement
   if(stop&&(ts.isThrowStatement(stop)||ts.isReturnStatement(stop))&&ts.isPrefixUnaryExpression(condition)&&
      condition.operator===ts.SyntaxKind.ExclamationToken&&safe(condition.operand)){
    const d=decl(condition.operand)
    if(d)guard.set(d,loc(condition))
   }
  }
  function resolve(n,depth=0){
   const gap={sources:[],steps:[],gap:'unresolved expression'}
   const x=strip(n)
   if(!x||depth>10||--remaining<0)return gap
   const next=value=>resolve(value,depth+1)
   const origin=(field,at)=>({sources:[{field,...loc(at)}],steps:[]})
   if(ts.isPropertyAccessExpression(x)&&safe(x.name)){
    const base=x.expression,d=safe(base)&&decl(base)
    if(d&&mutated.has(d))return {...gap,gap:'mutable input'}
    if(body(base)||immutable(d)&&body(d.initializer))return origin(x.name.text,x)
   }
   if(safe(x)){
    let d=decl(x)
    if(x.parent&&ts.isShorthandPropertyAssignment(x.parent))d=checker.getShorthandAssignmentValueSymbol(x.parent)?.valueDeclaration
    let result
    if(d&&ts.isBindingElement(d)&&!d.initializer&&!d.dotDotDotToken&&ts.isObjectBindingPattern(d.parent)&&
     immutable(d.parent.parent)&&body(d.parent.parent.initializer)&&safe(d.propertyName||d.name))
     result=origin((d.propertyName||d.name).text,d)
    else if(immutable(d))result=next(d.initializer)
    if(result){
     if(guard.has(d))result.steps.push({kind:'presence guard',...guard.get(d)})
     return result
    }
   }
   if(ts.isBinaryExpression(x)&&x.operatorToken.kind===ts.SyntaxKind.PlusToken){
    const parts=[x.left,x.right].filter(p=>!ts.isLiteralExpression(p)).map(next)
    if(parts.length)return {sources:parts.flatMap(p=>p.sources),steps:[...parts.flatMap(p=>p.steps),{kind:'addition or concatenation',...loc(x.operatorToken)}],
     ...parts.some(p=>p.gap)&&{gap:'partial operands'}}
   }
   if(ts.isCallExpression(x)){
    const expr=x.expression
    if(ts.isPropertyAccessExpression(expr)&&!x.arguments.length&&['trim','toLowerCase','toUpperCase'].includes(expr.name.text)){
     const result=next(expr.expression)
     result.steps.push({kind:expr.name.text,...loc(x)})
     return result
    }
    return {...gap,gap:'unknown transformation'}
   }
   return gap
  }
  for(const group of data.properties){
   if(--remaining<0)break
   if(!ts.isPropertyAssignment(group)||!['data','create','update'].includes(group.name.text)||!ts.isObjectLiteralExpression(group.initializer))continue
   for(const prop of group.initializer.properties){
    if(--remaining<0||inputs.length>=96)break
    if(!safe(prop.name)||!item.writes?.includes(prop.name.text))continue
    inputs.push({field:prop.name.text,...loc(prop),...resolve(prop.initializer||prop.name)})
   }
  }
  for(const stmt of top){
   if(--remaining<0)break
   if(!ts.isReturnStatement(stmt)||stmt.pos<call.end)continue
   const expr=strip(stmt.expression)
   if(!expr||!ts.isCallExpression(expr)||!ts.isPropertyAccessExpression(expr.expression)||expr.expression.name.text!=='json')continue
   const record=expr.arguments[0]
   if(!record||!ts.isObjectLiteralExpression(record)){
    outputs.push({gap:'response projection unavailable',...loc(expr)})
    continue
   }
   for(const p of record.properties){
    if(--remaining<0||outputs.length>=96)break
    if(!safe(p.name)||!(ts.isPropertyAssignment(p)||ts.isShorthandPropertyAssignment(p))){
     outputs.push({gap:'response key unverified',...loc(p)})
     continue
    }
    const alias=ts.isShorthandPropertyAssignment(p)?checker.getShorthandAssignmentValueSymbol(p)?.valueDeclaration:undefined
    const value=strip(p.initializer||(immutable(alias)&&alias.initializer))
    if(!value){outputs.push({as:p.name.text,gap:'unknown response alias',...loc(p)});continue}
    const d=ts.isPropertyAccessExpression(value)&&safe(value.expression)&&decl(value.expression)
    if(immutable(d)&&!mutated.has(d)&&strip(d.initializer)===call&&safe(value.name))outputs.push({field:value.name.text,as:p.name.text,...loc(p)})
    else outputs.push({as:p.name.text,gap:'response origin unverified',...loc(p)})
   }
  }
  if(remaining<0)limits.add('Field lineage budget reached.')
  if(inputs.length||outputs.length)return {inputs,outputs,scope:'Static local bindings only'}
 }
}

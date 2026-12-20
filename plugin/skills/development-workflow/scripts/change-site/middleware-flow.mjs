// Preserve order only where a registration supplies it. An unresolved
// middleware never proves that execution reached the next callback.
export function middleware(ts,args,{value,declaration,loc}){
 return args.slice(0,32).map(arg=>{
  const expr=value(arg)
  const fn=ts.isIdentifier(expr)?declaration(expr):expr
  if(!fn||!ts.isFunctionLike(fn)||!fn.body)return {state:'unknown',...loc(arg.getSourceFile().fileName,arg)}
  const e={...loc(fn.getSourceFile().fileName,fn),state:'unknown',exits:[]}
  const next=fn.parameters[2],res=fn.parameters[1]
  if(!res||fn.parameters.length>3)return e
  function exit(n){
   if(!n)return
   if(ts.isBlock(n))return n.statements.length===1?exit(n.statements[0]):undefined
   if(ts.isThrowStatement(n))return 'Throw'
   const x=ts.isReturnStatement(n)?n.expression:n===fn.body?n:undefined
   if(!x||!ts.isCallExpression(x)||!ts.isPropertyAccessExpression(x.expression))return
   const status=x.expression.expression
   if(!ts.isCallExpression(status)||!ts.isPropertyAccessExpression(status.expression)||
      status.expression.name.text!=='status'||declaration(status.expression.expression)!==res)return
   const code=status.arguments[0]
   if(code&&ts.isNumericLiteral(code)&&/^[45]\d\d$/.test(code.text)&&['json','send','end'].includes(x.expression.name.text))
    return 'HTTP '+code.text
  }
  for(const n of ts.isBlock(fn.body)?fn.body.statements.slice(0,32):[fn.body]){
   const conditional=ts.isIfStatement(n)&&!n.elseStatement
   const stop=exit(conditional?n.thenStatement:n)
   if(stop){
    e.exits.push({...loc(e.path,n),label:stop})
    if(conditional)continue
    e.state='terminal';break
   }
   const call=ts.isReturnStatement(n)||ts.isExpressionStatement(n)?n.expression:n
   if(next&&call&&ts.isCallExpression(call)&&!call.arguments.length&&ts.isIdentifier(call.expression)&&declaration(call.expression)===next)e.state='next'
   break
  }
  return e
 })
}
export function guardedFlow(root,registration,handler,{add,edge,identity,at,limits}){
 const guards=registration?.middleware
 if(!guards?.length)return false
 let prior=root
 for(const [i,g] of guards.entries()){
  const id=add(identity('guard',root,i),'handler','Middleware '+(i+1),'candidate',{source:at(g.path,g.line),detail:'Static registration · runtime unverified'})
  edge(prior,id,'handle','candidate',i?'continue':undefined)
  for(const [j,exit] of (g.exits||[]).entries()){
   const deny=add(identity('guard-exit',root,i,j),'branch',exit.label,'candidate',{source:at(exit.path,exit.line),outcome:'error',...exit.label.startsWith('HTTP ')?{status:Number(exit.label.slice(5))}:{}})
   edge(id,deny,'branch','candidate','stop')
  }
  if(g.state!=='next'){
   if(g.state==='unknown'){
    limits.add('Middleware continuation unresolved. Confirm the access path.')
    const hole=add(identity('middleware-gap',root,i),'unknown','Continuation not verified','unmapped',{candidateIds:[handler]})
    edge(id,hole,'handle','unmapped')
   }
   return true
  }
  prior=id
 }
 edge(prior,handler,'handle','candidate','continue')
 return true
}

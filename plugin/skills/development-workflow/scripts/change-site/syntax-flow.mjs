import {explicitOutcome} from './syntax-behavior.mjs'
import {flowRoles,registeredHandlers} from './syntax-flow-events.mjs'
import {fieldTrace} from './value-lineage.mjs'
import {storageObserver} from './syntax-flow-storage.mjs'

const activity=new Set(['function','arrow','method','constructor'])

// Reuse the program, symbols and lexical resolver from syntaxSymbols.
// Keep declarations and expressions in memory. Emit bounded locations,
// typed control-flow hints and symbol IDs only.
export function syntaxFlow(ctx,graph,nodes,observations){
 const {ts,checker}=ctx,K=ts.SyntaxKind
 const limits=new Set(),roles=[],events=[],queries=[],branches=[],conditions=[],requests=[],callbacks=[]
 const transactions=[],unreachable=[],deferred=[],timers=new Map()
 let handlers=[]
 const result=()=>({roles,events,queries,branches,conditions,requests,callbacks,handlers,transactions,unreachable,deferred,limits:[...limits]})
 if(!nodes?.size)return result()
 if(!ctx.resolveExpression){limits.add('No lexical resolver available for UI events.');return result()}
 const active=graph.symbols.filter(s=>activity.has(s.kind)&&!s.declarationOnly&&nodes.get(s.id)?.body)
 handlers=registeredHandlers(ctx,active,nodes,observations,limits)
 const {role,event,callback}=flowRoles(ctx,nodes,limits,handlers)
 const lineage=fieldTrace(ctx,limits)
 const query=storageObserver(ctx,limits),rendering=new Set()
 const byNode=new WeakMap([...nodes].map(([id,node])=>[node,id]))
 let budget=600000
 function add(list,row){
  if(list.length<8192)list.push(row)
  else limits.add('Some source flow details reached the inventory limit.')
 }
 function global(n){
  return ts.isIdentifier(n)&&!checker.getSymbolAtLocation(n)?.declarations?.length
 }
 function isFetch(n){
  const x=n.expression
  return ts.isIdentifier(x)&&x.text==='fetch'&&global(x)||
   ts.isPropertyAccessExpression(x)&&x.name.text==='fetch'&&['window','self','globalThis'].includes(x.expression.text)&&global(x.expression)
 }
 function redirect(x){
  if(!x||!ts.isCallExpression(x))return false
  if(ts.isPropertyAccessExpression(x.expression)){
   const p=x.expression
   return p.name.text==='redirect'&&p.expression.text==='Response'&&global(p.expression)
  }
  if(!ts.isIdentifier(x.expression))return false
  const d=checker.getSymbolAtLocation(x.expression)?.declarations?.[0]
  return d&&ts.isImportSpecifier(d)&&!d.isTypeOnly&&!d.parent.parent.isTypeOnly&&
    d.parent.parent.parent.moduleSpecifier.text==='next/navigation'&&['redirect','permanentRedirect'].includes((d.propertyName||d.name).text)
 }
 function unwrap(x){
  while(x&&(ts.isParenthesizedExpression(x)||ts.isAsExpression(x)||ts.isTypeAssertionExpression(x)||
   ts.isNonNullExpression(x)||ts.isSatisfiesExpression(x)||ts.isAwaitExpression(x)))x=x.expression
  return x
 }
 function jsx(x){return ts.isJsxElement(x)||ts.isJsxSelfClosingElement(x)||ts.isJsxFragment(x)}
 const stops=new WeakMap()
 function abrupt(s,depth=0){
  if(!s||depth>128)return false
  if(stops.has(s))return stops.get(s)
  const terminal=ts.isReturnStatement(s)||ts.isThrowStatement(s)||
   ts.isBlock(s)&&s.statements.some(child=>abrupt(child,depth+1))||
   ts.isIfStatement(s)&&abrupt(s.thenStatement,depth+1)&&abrupt(s.elseStatement,depth+1)
  stops.set(s,terminal)
  return terminal
 }
 // Timers register a future trigger. A registration is never an inline call.
 function binding(x,pkg,member){
  if(!x)return false
  if(ts.isPropertyAccessExpression(x)&&x.name.text===member)return binding(x.expression,pkg,'*')
  if(!ts.isIdentifier(x))return false
  const ds=checker.getSymbolAtLocation(x)?.declarations
  if(ds?.length!==1)return false
  const [d]=ds
  if(ts.isNamespaceImport(d))return member==='*'&&!d.parent.isTypeOnly&&d.parent.parent.moduleSpecifier.text===pkg
  if(ts.isImportSpecifier(d))return !d.isTypeOnly&&!d.parent.parent.isTypeOnly&&
   (d.propertyName||d.name).text===member&&d.parent.parent.parent.moduleSpecifier.text===pkg
  return !member&&ts.isImportClause(d)&&!d.isTypeOnly&&d.parent.moduleSpecifier.text===pkg
 }
 function command(x){
  for(let i=0;i<8;i++){
   if(binding(x,'commander','program'))return true
   if(!ts.isCallExpression(x)||!ts.isPropertyAccessExpression(x.expression)||x.expression.name.text!=='command')return false
   x=x.expression.expression
  }
  return false
 }
 function trigger(n,at){
  const x=n.expression
  if(!n.arguments?.length)return
  let label,op,index
  if(ts.isNewExpression(n)&&binding(x,'bullmq','Worker')){
   label='Queue';op='Worker';index=1
  }else if(ts.isCallExpression(n)){
   const member=ts.isPropertyAccessExpression(x)&&x.name.text
   if(binding(x,'node-cron','schedule')||member==='schedule'&&binding(x.expression,'node-cron')){
    label='Schedule';op='cron';index=1
   }else if(member==='action'&&command(x.expression)){
    label='CLI';op='action';index=0
   }else return timer(n,at)
  }else return
  const cb=unwrap(n.arguments[index])
  if(!cb||cb.kind===K.NullKeyword||ts.isVoidExpression(cb)||cb.text==='undefined'&&global(cb))return
  const target=byNode.get(cb)||callback(cb,n)?.id
  add(events,{...at,element:label,event:op,to:target||null,confidence:'candidate',scheduled:true})
 }
 function timer(n,at){
  const x=n.expression
  const name=ts.isIdentifier(x)&&global(x)?x.text:
   ts.isPropertyAccessExpression(x)&&['window','self','globalThis'].includes(x.expression.text)&&global(x.expression)?x.name.text:null
  if(['clearTimeout','clearInterval'].includes(name)){
   const handle=n.arguments[0]
   const item=handle&&timers.get(checker.getSymbolAtLocation(handle))
   if(item&&item.from===at.from)item.cancellation={line:at.line,column:at.column,...at.conditions?{conditions:at.conditions}:{}}
   return
  }
  if(!['setInterval','setTimeout'].includes(name))return
  const cb=unwrap(n.arguments[0])
  if(!cb||ts.isStringLiteralLike(cb))return
  const target=(ts.isArrowFunction(cb)||ts.isFunctionExpression(cb))?byNode.get(cb):callback(cb,n)?.id
  const item={...at,element:'Timer',event:name,to:target||null,confidence:'candidate',scheduled:true}
  add(events,item)
  if(ts.isVariableDeclaration(n.parent)&&ts.isIdentifier(n.parent.name)&&n.parent.parent.flags&ts.NodeFlags.Const){
   const handle=checker.getSymbolAtLocation(n.parent.name)
   if(handle)timers.set(handle,item)
  }
 }
 for(const s of graph.symbols){
  if(s.kind!=='module')continue
  const file=nodes.get(s.id)
  if(!file?.statements)continue
  function top(n,depth){
   if(--budget<0||depth>160){limits.add('Timer registration budget reached.');return}
   if(ts.isFunctionLike(n)||ts.isClassLike(n))return
   if(ts.isCallExpression(n)||ts.isNewExpression(n)){
    const pos=file.getLineAndCharacterOfPosition(n.getStart(file))
    trigger(n,{from:s.id,line:pos.line+1,column:pos.character+1})
   }
   ts.forEachChild(n,c=>top(c,depth+1))
  }
  top(file,0)
 }
 function inspect({id},node){
  const file=node.getSourceFile()
  let local=0
  function loc(n){
   const p=file.getLineAndCharacterOfPosition(n.getStart(file))
   return {line:p.line+1,column:p.character+1}
  }
  const site=(n,arms)=>({from:id,...loc(n),...arms.length?{conditions:arms}:{}})
  function arm(arms,n,side){
   if(arms.length>=12){
    limits.add('Some deeply nested flow conditions were omitted.')
    return arms
   }
   return [...arms,{...loc(n),arm:side}]
  }
  function branch(n,arms,outcome,label,status){
   if(++local>64){limits.add('Source branch evidence capped for a function.');return}
   const expr=ts.isIfStatement(n)&&n.expression
   const test=expr&&ts.isPrefixUnaryExpression(expr)&&expr.operator===K.ExclamationToken?expr.operand:null
   const guard=test&&ts.isIdentifier(test)&&/^[A-Za-z][A-Za-z0-9]{0,45}$/.test(test.text)&&
    !/private|secret|password|credential|token|key/i.test(test.text)?'!'+test.text:null
   add(branches,{...site(n,arms),outcome,label,...status?{status}:{},...guard?{guard}:{ },...arms.length?{conditional:true}:{}})
  }
  function outcome(n,expr,arms,implicit){
   const x=unwrap(expr)
   if(x&&(jsx(x)||ts.isConditionalExpression(x)))return
   if(redirect(x))return branch(n,arms,'redirect','Redirect')
   const observed=explicitOutcome(ts,x)
   if(observed&&observed.path!=='informational'){
    const kind=observed.path==='failure'?'error':observed.path
    const label=observed.status?'HTTP '+observed.status:kind==='success'?'Promise resolved':'Promise rejected'
    return branch(n,arms,kind,label,observed.status)
   }
   if(x&&ts.isObjectLiteralExpression(x)&&x.properties.length<=64&&x.properties.every(p=>p.name&&ts.isIdentifier(p.name))){
    const flags=x.properties.filter(p=>['ok','success'].includes(p.name.text))
    const value=flags.length===1&&flags[0].initializer?.kind
    if(value===K.TrueKeyword||value===K.FalseKeyword)
     return value===K.TrueKeyword?branch(n,arms,'success','Success result'):branch(n,arms,'error','Error result')
    if(!flags.length&&x.properties.some(p=>p.name.text==='error'&&p.initializer&&ts.isStringLiteral(p.initializer)&&p.initializer.text))
     return branch(n,arms,'error','Error result')
   }
   if(arms.length&&!implicit)branch(n,arms,'return','Return')
  }
  function visit(n,arms,depth,returned=false){
   if(!n||ts.isFunctionLike(n)||ts.isClassLike(n))return
   if(--budget<0||depth>192){limits.add('Source flow syntax budget reached.');return}
   const next=(x,scope=arms,ret=false)=>visit(x,scope,depth+1,ret)
   if(ts.isBlock(n)){
    let active=arms
    for(const s of n.statements){
     if(budget<0)return
     next(s,active)
     if(abrupt(s)){
      if(s!==n.statements.at(-1)){
       const start=file.getLineAndCharacterOfPosition(s.end),end=file.getLineAndCharacterOfPosition(n.end)
       add(unreachable,{from:id,line:start.line+1,column:start.character+1,endLine:end.line+1,endColumn:end.character+1})
      }
      break
     }
     if(ts.isIfStatement(s)){
      const left=abrupt(s.thenStatement),right=abrupt(s.elseStatement)
      if(left||right)active=arm(active,s,left?'else':'then')
     }
    }
    return
   }
   if(ts.isIfStatement(n)||ts.isConditionalExpression(n)){
    const test=ts.isIfStatement(n)
    branch(n,arms,'condition',test?'If':'Conditional expression')
    next(test?n.expression:n.condition)
    next(test?n.thenStatement:n.whenTrue,arm(arms,n,'then'),returned)
    next(test?n.elseStatement:n.whenFalse,arm(arms,n,'else'),returned)
    return
   }
   if(ts.isSwitchStatement(n)){
    branch(n,arms,'condition','Switch')
    next(n.expression)
    for(const [i,clause] of n.caseBlock.clauses.entries()){
     const scope=arm(arms,n,ts.isDefaultClause(clause)?'default':'case '+(i+1))
     let terminal=false
     for(const stmt of clause.statements){
      next(stmt,scope)
      if(abrupt(stmt)||ts.isBreakStatement(stmt)){terminal=true;break}
     }
     if(!terminal&&i<n.caseBlock.clauses.length-1)limits.add('Switch fallthrough requires review.')
    }
    return
   }
   if(ts.isTryStatement(n)){
    branch(n,arms,'condition','Try')
    next(n.tryBlock,arm(arms,n,'try'))
    if(n.catchClause){
     const failed=arm(arms,n,'catch')
     branch(n.catchClause,failed,'error','Catch')
     next(n.catchClause.block,failed)
    }
    next(n.finallyBlock)
    return
   }
   if(ts.isBinaryExpression(n)&&[K.AmpersandAmpersandToken,K.BarBarToken,K.QuestionQuestionToken].includes(n.operatorToken.kind)){
    branch(n,arms,'condition','Short circuit')
    next(n.left)
    next(n.right,arm(arms,n,n.operatorToken.kind===K.AmpersandAmpersandToken?'then':'else'))
    return
   }
   if(ts.isReturnStatement(n)){
    const value=unwrap(n.expression)
    if(!value){outcome(n,value,arms,false);return}
    if(!ts.isConditionalExpression(value))outcome(n,value,arms,false)
    next(value,arms,ts.isConditionalExpression(value))
    return
   }
   if(returned)outcome(n,n,arms,ts.isArrowFunction(node)&&n===node.body)
   if(ts.isThrowStatement(n))branch(n,arms,'throw','Throw')
   if(ts.isExpressionStatement(n)&&redirect(unwrap(n.expression)))branch(n,arms,'redirect','Redirect')
   if(jsx(n))rendering.add(id)
   if(ts.isJsxAttribute(n)){
    const item=event(n)
    if(item)add(events,{...site(n,arms),...item})
   }
   const call=ts.isCallExpression(n)
   if(arms.length&&(call||ts.isNewExpression(n)||ts.isTaggedTemplateExpression(n)||
      ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)))add(conditions,site(n,arms))
   if(call||ts.isNewExpression(n))trigger(n,site(n,arms))
   if(call){
    let outer=n.parent
    while(ts.isParenthesizedExpression(outer)||ts.isAsExpression(outer)||ts.isNonNullExpression(outer)||ts.isSatisfiesExpression(outer))outer=outer.parent
    const awaited=ts.isAwaitExpression(outer)
    if(awaited){
     const p=file.getLineAndCharacterOfPosition(n.end)
     add(deferred,{...site(n,arms),endLine:p.line+1,endColumn:p.character+1,kind:'await'})
    }
    const requestSite=()=>({...site(n,arms),...awaited?{awaited:true}:{}})
    // Only known callback positions can connect a nested function. The
    // containing function alone does not imply the callback is invoked.
    if(ts.isPropertyAccessExpression(n.expression)&&n.arguments.length){
     const op=n.expression.name.text,cb=n.arguments[0]
     if(['then','catch','finally'].includes(op)){
      for(const [i,expr] of n.arguments.slice(0,op==='then'?2:1).entries()){
       const to=byNode.get(expr)||callback(expr,n)?.id
       if(to)add(callbacks,{...site(n,arms),to,kind:op,state:op==='finally'?'settled':i===1||op==='catch'?'rejected':'fulfilled'})
      }
     }else if(['$transaction','map','flatMap','forEach'].includes(op)&&
       (ts.isArrowFunction(cb)||ts.isFunctionExpression(cb))&&byNode.has(cb))
      add(callbacks,{...site(n,arms),to:byNode.get(cb),kind:op})
     if(op==='add'&&ts.isIdentifier(n.expression.expression)){
      const d=checker.getSymbolAtLocation(n.expression.expression)?.valueDeclaration
      const q=d&&ts.isVariableDeclaration(d)&&d.parent.flags&ts.NodeFlags.Const&&d.initializer
      if(q&&ts.isNewExpression(q)&&binding(q.expression,'bullmq','Queue'))
       add(deferred,{...site(n,arms),kind:'enqueue',awaited})
     }
    }
    const item=query(n)
    if(item?.transaction)add(transactions,{...site(n,arms),...item})
    else if(item)add(queries,{...site(n,arms),...item,lineage:lineage(node,n,item,loc)})
    if(isFetch(n)){
     // The contract reader already identified verified adapters. Only
     // the caller is an HTTP boundary for those helpers.
     if(!ctx.ignoredRequests?.has(n))add(requests,requestSite())
    }else if(ctx.clientCalls?.has(n))add(requests,requestSite())
   }
   ts.forEachChild(n,child=>next(child))
  }
  visit(node.body,[],0,ts.isArrowFunction(node)&&!ts.isBlock(node.body))
 }
 for(const s of active){
  if(budget<0)break
  try{inspect(s,nodes.get(s.id))}
  catch{limits.add('Some source expressions could not be inspected.')}
 }
 for(const s of active){
  const item=role(s,rendering.has(s.id))
  if(item)roles.push(item)
 }
 return result()
}

import {explicitOutcome} from './syntax-behavior.mjs'
import {flowRoles,registeredHandlers} from './syntax-flow-events.mjs'
import {storageObserver} from './syntax-flow-storage.mjs'

const activity=new Set(['function','arrow','method','constructor'])
const key=(from,line,column)=>from+':'+line+':'+column

// Reuse the program, symbols and lexical resolver from syntaxSymbols.
// Keep declarations and expressions in memory. Emit bounded locations,
// typed control-flow hints and symbol IDs only.
export function syntaxFlow(ctx,graph,nodes,observations){
 const {ts,checker}=ctx,K=ts.SyntaxKind
 const limits=new Set(),roles=[],events=[],queries=[],branches=[],conditions=[],requests=[],callbacks=[]
 let handlers=[]
 const result=()=>({roles,events,queries,branches,conditions,requests,callbacks,handlers,limits:[...limits]})
 if(!nodes?.size)return result()
 if(!ctx.resolveExpression){limits.add('No lexical resolver available for UI events.');return result()}
 const active=graph.symbols.filter(s=>activity.has(s.kind)&&!s.declarationOnly&&nodes.get(s.id)?.body)
 handlers=registeredHandlers(ctx,active,nodes,observations,limits)
 const {role,event}=flowRoles(ctx,nodes,limits,handlers)
 const query=storageObserver(ctx,limits),rendering=new Set()
 const clientOwners=new Set(),potential=new Map()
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
 function abrupt(s){
  if(!s)return false
  if(ts.isBlock(s))s=s.statements.at(-1)
  return !!s&&(ts.isReturnStatement(s)||ts.isThrowStatement(s))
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
  function branch(n,arms,outcome,label){
   if(++local>64){limits.add('Source branch evidence capped for a function.');return}
   add(branches,{...site(n,arms),outcome,label,...arms.length?{conditional:true}:{}})
  }
  function outcome(n,expr,arms,implicit){
   const x=unwrap(expr)
   if(x&&(jsx(x)||ts.isConditionalExpression(x)))return
   if(redirect(x))return branch(n,arms,'redirect','Redirect')
   const observed=explicitOutcome(ts,x)
   if(observed&&observed.path!=='informational'){
    const kind=observed.path==='failure'?'error':observed.path
    const label=observed.status?'HTTP '+observed.status:kind==='success'?'Promise resolved':'Promise rejected'
    return branch(n,arms,kind,label)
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
     if(abrupt(s))break
     if(ts.isIfStatement(s)){
      const left=abrupt(s.thenStatement),right=abrupt(s.elseStatement)
      if(left&&right)break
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
   if(call){
    // Only known callback positions can connect a nested function. The
    // containing function alone does not imply the callback is invoked.
    if(ts.isPropertyAccessExpression(n.expression)&&n.arguments.length){
     const op=n.expression.name.text,cb=n.arguments[0]
     if(['$transaction','map','flatMap','forEach','then','catch','finally'].includes(op)&&
       (ts.isArrowFunction(cb)||ts.isFunctionExpression(cb))&&byNode.has(cb))
      add(callbacks,{...site(n,arms),to:byNode.get(cb),kind:op})
    }
    const item=query(n)
    if(item)add(queries,{...site(n,arms),...item})
    if(isFetch(n)){
     // The contract reader already identified verified adapters. Only
     // the caller is an HTTP boundary for those helpers.
     if(ctx.ignoredRequests?.has(n))clientOwners.add(id)
     else add(requests,site(n,arms))
    }else if(ts.isIdentifier(n.expression)&&n.arguments.length>0&&n.arguments.length<=2){
     const ref=site(n,arms)
     if(potential.size<24000)potential.set(key(id,ref.line,ref.column),ref)
     else limits.add('HTTP wrapper location inventory capped.')
    }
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
 // Bind only the source location. The contract reader independently
 // verifies HTTP forwarding, method and URL before a link can be drawn.
 for(const c of graph.calls)if(c.kind==='call'&&clientOwners.has(c.to)){
  const site=potential.get(key(c.from,c.line,c.column))
  if(site)add(requests,site)
 }
 return result()
}

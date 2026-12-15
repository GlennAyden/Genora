import {syntaxProgram} from './syntax-program.mjs'

// A caller with no guards does not need a second parser. Count only
// unambiguous positional arguments. Never retain the argument expressions.
export function callInputs({words:w,match,values},i,row){
 const end=match.get(i+1)
 if(!end||end-i>768)return
 const inputs=[]
 for(let j=i+2;j<end;j++){
  if(w[j]==='<'||w[j]==='>'||w[j]==='.'&&w[j+1]==='.')return
  if(j===i+2||w[j-1]===','){
   let flag
   if(w[j+1]===','||j+1===end){
    if(['false','null','0'].includes(w[j]))flag=false
    else if(w[j]==='true'||/^[1-9]\d*$/.test(w[j]))flag=true
    else if(values.has(j)&&!values.get(j).includes('\\'))flag=!!values.get(j)
   }
   inputs.push(flag)
  }
  if(match.get(j)>j)j=match.get(j)
 }
 if(inputs.length<=24){
  row.arity=inputs.length
  if(inputs.some(x=>x!==undefined))row.inputs=inputs
 }
}

// A small, single-file syntax program resolves lexical binding identity.
// Do not match parameters by spelling across a callback or a shadowing block.
export function bindInputs(path,body,offsets,regions,sites){
 if(!sites.size)return
 const guarded=/\bif\s*\(|\?|&&|\|\|/.test(body)
 if(![...sites.values()].some(s=>guarded&&(s.effect||s.row.conditionLine))&&
   !/\bparams\b|\bundefined\b|\w\s*\?\s*:/.test(body))return
 if(body.length>262144||sites.size>2048)return false
 // The discovery reader already authorized this in-memory body. A local
 // binding needs only the language mode, never a path for disk resolution
 // or permission to add the module to a checkpoint or public inventory.
 const ext=/\.(?:[cm]?[jt]s|[jt]sx)$/i.exec(path)?.[0]
 if(!ext)return false
 const virtual='module'+ext.toLowerCase()
 const {ts,checker,files}=syntaxProgram(new Map([[virtual,body]]))
 const file=files.get(virtual)
 if(!file)return false
 const definitions=new Map([...regions].map(([i,r])=>[offsets[i],r.fn]))
 const calls=[],mutated=new Set(),owners=new Map()
 const symbol=n=>checker.getSymbolAtLocation(n)
 const K=ts.SyntaxKind
 let remaining=48000,unsafe=false
 function write(n){
  if(ts.isIdentifier(n))mutated.add(symbol(n))
  else if(ts.isPropertyAccessExpression(n)||ts.isElementAccessExpression(n))write(n.expression)
  else unsafe=true
 }
 function visit(n,depth){
  if(--remaining<0||depth>144)return true
  if(ts.isFunctionLike(n)&&n.body){
   const fn=definitions.get(n.body.getStart(file))
   if(fn)owners.set(n,fn)
  }
  if(ts.isBinaryExpression(n)&&n.operatorToken.kind>=K.FirstAssignment&&n.operatorToken.kind<=K.LastAssignment)write(n.left)
  if((ts.isPrefixUnaryExpression(n)||ts.isPostfixUnaryExpression(n))&&[K.PlusPlusToken,K.MinusMinusToken].includes(n.operator))write(n.operand)
  if(ts.isForOfStatement(n)||ts.isForInStatement(n)){
   if(!ts.isVariableDeclarationList(n.initializer))write(n.initializer)
  }
  if(ts.isWithStatement(n)||ts.isIdentifier(n)&&n.text==='arguments')unsafe=true
  if(ts.isCallExpression(n)){
   if(n.expression.text==='eval')unsafe=true
   const target=ts.isPropertyAccessExpression(n.expression)?n.expression.name:n.expression
   const site=sites.get(target.getStart(file))
   if(site)calls.push([n,site])
  }
  return ts.forEachChild(n,child=>visit(child,depth+1))
 }
 if(visit(file,0))return false
 function declaration(n){
  if(unsafe||!ts.isIdentifier(n))return
  const s=symbol(n)
  if(!mutated.has(s)&&s?.declarations?.length===1)return s.declarations[0]
 }
 function param(n){
  const p=declaration(n)
  if(!p||!ts.isParameter(p)||p.initializer||p.dotDotDotToken||!ts.isIdentifier(p.name))return
  const fn=owners.get(p.parent),index=p.parent.parameters.indexOf(p)
  if(!fn||index<0||index>=24||p.parent.parameters[0]?.name.text==='this')return
  if(!fn.slots?.includes(index))(fn.slots??=[]).push(index)
  return {owner:fn.symbol,index}
 }
 function argument(n,caller){
  if(ts.isPropertyAccessExpression(n)&&!n.questionDotToken){
   const d=declaration(n.expression)
   if(d&&ts.isBindingElement(d)&&!d.initializer&&!d.dotDotDotToken&&ts.isObjectBindingPattern(d.parent)&&
     (d.propertyName||d.name).text==='params'&&ts.isParameter(d.parent.parent)&&owners.get(d.parent.parent.parent)===caller)
    return {segment:n.name.text}
  }
  if(ts.isStringLiteralLike(n))return !!n.text
  if(ts.isNumericLiteral(n))return Number(n.text)!==0
  if([K.TrueKeyword,K.FalseKeyword,K.NullKeyword].includes(n.kind))return n.kind===K.TrueKeyword
  if(ts.isIdentifier(n)&&n.text==='undefined'&&!symbol(n)?.declarations?.length)return false
  return param(n)
 }
 function guard(row,test,invert){
  while(ts.isParenthesizedExpression(test)||ts.isPrefixUnaryExpression(test)&&test.operator===K.ExclamationToken){
   if(ts.isParenthesizedExpression(test))test=test.expression
   else{invert=!invert;test=test.operand}
  }
  const binding=param(test)
  if(binding)(row.guards??=[]).push({...binding,invert})
  else if(!row.when?.length)row.uncertain=true
 }
 for(const [n,{row,effect,caller}] of calls){
  if(!effect&&row.arity!==undefined&&n.arguments.length===row.arity){
   const args=n.arguments.map(a=>argument(a,caller))
   if(args.some(v=>v!==undefined))row.inputs=args
  }
  for(let c=n,p=c.parent;p&&!ts.isSourceFile(p);c=p,p=p.parent){
   if(ts.isFunctionLike(p)&&owners.get(p)===caller)break
   if(ts.isIfStatement(p)&&c!==p.expression)guard(row,p.expression,c===p.elseStatement)
   if(ts.isConditionalExpression(p)&&c!==p.condition)guard(row,p.condition,c===p.whenFalse)
   if(ts.isBinaryExpression(p)&&c===p.right){
    if(p.operatorToken.kind===K.AmpersandAmpersandToken)guard(row,p.left,false)
    if(p.operatorToken.kind===K.BarBarToken)guard(row,p.left,true)
   }
  }
 }
 // Local callbacks may capture an enclosing argument through several levels.
 for(const [node,fn] of owners){
  for(let p=node.parent;p;p=p.parent){
   const owner=owners.get(p)
   if(owner)(fn.captures??=[]).push(owner.symbol)
  }
 }
}

const slot=({owner,index})=>owner+'\0'+index
export function inputState(item,env){
 let uncertain=!!item.uncertain
 for(const guard of item.guards||[]){
  const value=env[slot(guard)]
  if(value===undefined)uncertain=true
  else if(value===guard.invert)return 'excluded'
 }
 return uncertain?'conditional':'possible'
}

export function forwardInputs(caller,call,next,env,entry,op){
 const out={}
 if(next.path===caller.path&&next.captures?.length)
  for(const key of Object.keys(env))if(next.captures.includes(key.split('\0')[0]))out[key]=env[key]
 if(call.arity===undefined)return out
 for(const i of next.slots||[]){
  const arg=call.inputs?.[i]
  let value=i>=call.arity?false:undefined
  if(typeof arg==='boolean')value=arg
  else if(arg?.owner)value=env[slot(arg)]
  else if(arg?.segment&&caller===entry&&typeof op.path==='string'){
   const name=arg.segment
   if(op.path.split('/').some(p=>p==='['+name+']'||p===':'+name||p==='{'+name+'}'))value=true
  }
  if(value!==undefined)out[slot({owner:next.symbol,index:i})]=value
 }
 return out
}

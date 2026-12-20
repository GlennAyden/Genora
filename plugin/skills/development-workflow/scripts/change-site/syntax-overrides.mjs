// Resolve only declarations known to the compiler in this program.
// For virtual calls preserve possible overrides as candidates, never edges.
export function overrideCandidates(ts,checker,rows,methods){
 const overrides=new Map()
 for(const [decl,row]of methods){
  if(row.declarationOnly||row.accessor||!ts.isMethodDeclaration(decl)||
     decl.modifiers?.some(m=>m.kind===ts.SyntaxKind.StaticKeyword))continue
  const bases=decl.parent.heritageClauses?.find(h=>h.token===ts.SyntaxKind.ExtendsKeyword)
  if(bases?.types.length!==1)continue
  try{
   const type=checker.getTypeAtLocation(bases.types[0])
   const target=checker.getPropertyOfType(type,row.name)
   for(const item of target?.declarations||[]){
    const base=rows.get(item)
    if(!base||base.declarationOnly||base.id===row.id)continue
    if(!overrides.has(base.id))overrides.set(base.id,new Set())
    overrides.get(base.id).add(row.id)
   }
  }catch{/* Unavailable base classes provide no additional candidates. */}
 }
 return function candidates(callee,target,depth=0){
  if(ts.isIdentifier(callee)&&depth<12){
   const decl=checker.getSymbolAtLocation(callee)?.valueDeclaration
   if(decl&&ts.isVariableDeclaration(decl)&&decl.initializer&&decl.parent.flags&ts.NodeFlags.Const){
    let init=decl.initializer
    while(ts.isParenthesizedExpression(init)||ts.isAsExpression(init)||ts.isNonNullExpression(init))init=init.expression
    return candidates(init,target,depth+1)
   }
  }
  if(!ts.isPropertyAccessExpression(callee)&&!ts.isElementAccessExpression(callee))return
  const recv=callee.expression
  if(recv.kind===ts.SyntaxKind.SuperKeyword||ts.isNewExpression(recv))return
  const ids=new Set()
  if(typeof target==='object'&&overrides.has(target.id))ids.add(target.id)
  const member=ts.isPropertyAccessExpression(callee)?callee.name.text:
   callee.argumentExpression&&ts.isStringLiteral(callee.argumentExpression)?callee.argumentExpression.text:null
  if(target==='ambiguous receiver'&&member){
   for(const type of checker.getTypeAtLocation(recv).types||[]){
    const prop=checker.getPropertyOfType(type,member)
    for(const item of prop?.declarations||[]){
     const candidate=rows.get(item)
     if(candidate&&!candidate.declarationOnly&&!candidate.accessor)ids.add(candidate.id)
    }
   }
  }
  for(const id of ids){
   if(ids.size>64)break
   for(const other of overrides.get(id)||[])ids.add(other)
  }
  if(ids.size)return [...ids].sort()
 }
}

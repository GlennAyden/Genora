import {overrideCandidates} from './syntax-overrides.mjs'
import {createHash} from 'node:crypto'

// Keep identities independent of offsets, build output, argument text and comments.
// Ordinals distinguish repeated declarations of the same name in the same scope.
import {scanBudget} from './scan-budget.mjs'
const maxNodes=1000000
const digest=value=>'SYM-'+createHash('sha256').update(value).digest('hex').slice(0,20)
const valid=/^#?[$_\p{ID_Start}][$\u200c\u200d_\p{ID_Continue}]{0,95}$/u

export function syntaxSymbols(context){
 const {ts,checker,files,onSymbol}=context
 const {caps:{symbols:maxSymbols,calls:maxCalls,unresolved:maxUnknown},hit}=context.allocation??scanBudget()
 const symbols=[],calls=[],imports=[],unresolved=[],limits=new Set(context.limits)
 const result=()=>({symbols,calls,imports,unresolved,limits:[...limits]})
 if(!files?.size)return result()
 if(!ts||!checker){limits.add('Type information unavailable.');return result()}
 const K=ts.SyntaxKind
 const ambiguous=new WeakMap()
 const methods=[],rows=new WeakMap(),ctors=new Map(),duplicates=new Map(),pending=[],writes=[]
 const exported=new WeakSet(),reassigned=new WeakSet()
 const mod=(node,kind)=>node?.modifiers?.some(m=>m.kind===kind)
 const identifier=node=>node&&(ts.isIdentifier(node)||ts.isPrivateIdentifier(node))&&valid.test(node.text)?node.text:null
 const wrapper=n=>ts.isParenthesizedExpression(n)||ts.isNonNullExpression(n)||ts.isAsExpression(n)||
  ts.isTypeAssertionExpression(n)||ts.isSatisfiesExpression(n)
 const unwrap=node=>{while(wrapper(node))node=node.expression;return node}
 const location=(file,node)=>{
  const {line,character}=file.getLineAndCharacterOfPosition(node.getStart(file))
  const end=file.getLineAndCharacterOfPosition(node.end)
  return {line:line+1,column:character+1,endLine:end.line+1,endColumn:end.character+1}
 }
 function kindOf(n){
  if(ts.isSourceFile(n))return 'module'
  if(ts.isClassDeclaration(n)||ts.isClassExpression(n))return 'class'
  if(ts.isInterfaceDeclaration(n))return 'interface'
  if(ts.isConstructorDeclaration(n))return 'constructor'
  if(ts.isMethodDeclaration(n)||ts.isMethodSignature(n)||ts.isGetAccessorDeclaration(n)||ts.isSetAccessorDeclaration(n))return 'method'
  if(ts.isFunctionDeclaration(n)||ts.isFunctionExpression(n))return 'function'
  if(ts.isArrowFunction(n))return 'arrow'
 }
 function binding(n){
  let outer=n
  while(outer.parent&&wrapper(outer.parent))outer=outer.parent
  const p=outer.parent
  if(p&&(ts.isVariableDeclaration(p)||ts.isPropertyAssignment(p)||ts.isPropertyDeclaration(p))&&p.initializer===outer)return p
  if(p&&ts.isExportAssignment(p)&&p.expression===outer)return p
  return n
 }
 // Object literal methods in separate objects can share names and a lexical parent.
 function objectScope(n){
  const parts=[]
  while(n.parent&&ts.isObjectLiteralExpression(n.parent)&&parts.length<16){
   n=binding(n.parent)
   parts.push(identifier(n.name))
  }
  return parts
 }
 function register(file,path,node,kind,parent){
  const owner=binding(node)
  const declaration=ts.isVariableDeclaration(owner)?owner.parent.parent:owner
  const named=identifier(owner.name)||identifier(node.name)
  const isExport=!!(mod(declaration,K.ExportKeyword)||ts.isExportAssignment(owner)||exported.has(owner)||exported.has(node))
  const name=kind==='module'?'<module>':kind==='constructor'?'constructor':named||
   (mod(declaration,K.DefaultKeyword)||ts.isExportAssignment(owner)?'<default>':'<anonymous>')
  const declarationOnly=!!file.isDeclarationFile||!!(node.flags&ts.NodeFlags.Ambient)||!!mod(declaration,K.DeclareKeyword)||kind==='interface'||
   !['module','class'].includes(kind)&&!node.body
  const parentId=parent?.id||null
  const key=JSON.stringify([path,parentId,objectScope(owner),kind,name,!!mod(owner,K.StaticKeyword),declarationOnly])
  const serial=duplicates.get(key)||0
  duplicates.set(key,serial+1)
  const row={id:digest(key+':'+serial),path,parentId,name,kind,...location(file,node),exported:isExport}
  if(declarationOnly)row.declarationOnly=true
  if(ts.isGetAccessorDeclaration(node)||ts.isSetAccessorDeclaration(node))row.accessor=true
  if(kind==='constructor'&&!declarationOnly&&parentId)ctors.set(parentId,ctors.has(parentId)?null:row)
  if(kind==='method')methods.push([node,row])
  rows.set(node,row)
  if(owner!==node)rows.set(owner,row)
  symbols.push(row)
  onSymbol?.(row,node)
  return row
 }
 function exportedLocals(file){
  for(const n of file.statements){
   if(ts.isExportDeclaration(n)&&n.exportClause&&ts.isNamedExports(n.exportClause)&&!n.moduleSpecifier){
    for(const spec of n.exportClause.elements){
     const symbol=checker.getExportSpecifierLocalTargetSymbol(spec)
     for(const decl of symbol?.declarations||[])exported.add(decl)
    }
   }else if(ts.isExportAssignment(n)&&ts.isIdentifier(n.expression)){
    for(const decl of checker.getSymbolAtLocation(n.expression)?.declarations||[])exported.add(decl)
   }
  }
 }
 function invocation(n){
  if(ts.isCallExpression(n))return [n.expression.kind===K.SuperKeyword?'new':'call',n.expression]
  if(ts.isNewExpression(n))return ['new',n.expression]
  if(ts.isTaggedTemplateExpression(n))return ['tag',n.tag]
  if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
   const tag=n.tagName
   if(!ts.isJsxNamespacedName(tag)&&!(ts.isIdentifier(tag)&&/^[a-z]|-/.test(tag.text)))return ['jsx',tag]
  }
 }
 let scanned=0,incomplete=false
 function visit(file,path,node,parent,depth){
  if(++scanned>maxNodes){limits.add('AST traversal limit reached.');return true}
  if(depth>384){limits.add('Deep syntax omitted.');incomplete=true;return}
  const type=kindOf(node)
  if(type&&symbols.length>=maxSymbols){hit('scripts','symbols',symbols.length,path);limits.add('Symbol limit reached.');return true}
  const owner=type?register(file,path,node,type,parent):parent
  const site=invocation(node)
  if(site){
   if(pending.length<maxCalls+maxUnknown)pending.push({from:owner.id,path,file,node,kind:site[0],callee:site[1]})
   else{hit('scripts','pending',pending.length,path);limits.add('Call site limit reached.')}
  }
  if(ts.isBinaryExpression(node)&&node.operatorToken.kind>=K.FirstAssignment&&node.operatorToken.kind<=K.LastAssignment){
   if(writes.length<maxCalls)writes.push(node.left)
   else{incomplete=true;limits.add('Assignment tracking limit reached.')}
  }
  return ts.forEachChild(node,child=>visit(file,path,child,owner,depth+1))
 }
 for(const [path,file] of files){
  try{exportedLocals(file)}catch{limits.add('Some export aliases could not be inspected.')}
  if(visit(file,path,file,null,0)){incomplete=true;break}
 }

 const optionalBindings=new Set()
 // Match static imports through the same bounded compiler program as calls.
 for(const [path,file] of files){
  const from=rows.get(file)?.id
  if(!from)continue
  for(const statement of file.statements){
   const reexport=ts.isExportDeclaration(statement)
   if(!ts.isImportDeclaration(statement)&&!reexport||!statement.moduleSpecifier)continue
   if(imports.length>=maxCalls){limits.add('Static import limit reached.');break}
   const clause=statement.importClause
   const members=clause?.namedBindings
   const exports=statement.exportClause
   const typeOnly=statement.isTypeOnly||exports&&ts.isNamedExports(exports)&&exports.elements.length>0&&exports.elements.every(el=>el.isTypeOnly)||clause?.isTypeOnly||(!clause?.name&&members&&ts.isNamedImports(members)&&
    members.elements.length>0&&members.elements.every(el=>el.isTypeOnly))
   const site={from,path,...location(file,statement),...reexport&&{reason:'re-export'},...typeOnly&&{typeOnly:true}}
   try{
    if(ts.isStringLiteral(statement.moduleSpecifier)&&context.dependency?.(path,statement.moduleSpecifier.text)?.localPackage?.optional){
     site.confidence='candidate'
     for(const binding of [clause?.name,members?.name,...(members?.elements||[]).map(el=>el.name)]){
      const sym=binding&&checker.getSymbolAtLocation(binding)
      if(sym)optionalBindings.add(sym)
     }
    }
    const declarations=checker.getSymbolAtLocation(statement.moduleSpecifier)?.declarations||[]
    if(declarations.length===1)site.to=rows.get(declarations[0])?.id
   }catch{limits.add('Some module imports could not be resolved.')}
   imports.push(site)
  }
 }
 // Ask the checker about bindings, never resolve a name by spelling alone.
 // A type signature or a possible function value is not an implementation.
 function lookup(node){
  if(ts.isPropertyAccessExpression(node))return checker.getSymbolAtLocation(node.name)
  if(ts.isElementAccessExpression(node)){
   const key=node.argumentExpression
   if(key&&ts.isStringLiteral(key))return checker.getPropertyOfType(checker.getTypeAtLocation(node.expression),key.text)
   return
  }
  return checker.getSymbolAtLocation(node)
 }
 for(const write of writes)try{
  const symbol=lookup(unwrap(write))
  if(symbol)reassigned.add(symbol)
 }catch{limits.add('Some assignments could not be resolved.')}
 function resolveSymbol(symbol,depth){
  if(!symbol)return 'unresolved binding'
  if(depth>12)return 'alias depth limit'
  if(symbol.flags&ts.SymbolFlags.Alias){
   if(checker.getTypeOnlyAliasDeclaration?.(symbol))return 'type-only import'
   symbol=checker.getAliasedSymbol(symbol)
  }
  if(reassigned.has(symbol))return 'reassigned binding'
  const declarations=symbol.declarations||[]
  if(declarations.length>32)return 'ambiguous binding'
  if(!declarations.length)return 'no declaration in selected syntax scope'
  const matches=new Set()
  let signature=false
  for(const decl of declarations){
   if(ts.isVariableDeclaration(decl)&&!(decl.parent.flags&ts.NodeFlags.Const))return 'mutable binding'
   let hit=rows.get(decl)
   if(hit?.accessor)return 'dynamic accessor'
   if(hit?.declarationOnly){signature=true;continue}
   if(!hit&&ts.isShorthandPropertyAssignment(decl))hit=resolveSymbol(checker.getShorthandAssignmentValueSymbol(decl),depth+1)
   if(!hit&&(ts.isVariableDeclaration(decl)||ts.isPropertyAssignment(decl)||ts.isExportAssignment(decl))){
    const initializer=ts.isExportAssignment(decl)?decl.expression:decl.initializer
    if(initializer)hit=resolveExpression(initializer,depth+1)
   }
   if(!hit)return ts.isParameter(decl)?'dynamic parameter':'unknown implementation'
   if(typeof hit==='string')return hit
   matches.add(hit)
  }
  if(!matches.size&&signature)return 'declaration only'
  if(matches.size>1)ambiguous.set(symbol,[...matches].map(s=>s.id).sort())
  return matches.size===1?[...matches][0]:'ambiguous binding'
 }
 function resolveExpression(target,depth=0){
  const node=unwrap(target)
  if(rows.has(node))return rows.get(node)
  if(ts.isPropertyAccessExpression(node)||ts.isElementAccessExpression(node)){
   if(ts.isElementAccessExpression(node)&&(!node.argumentExpression||!ts.isStringLiteral(node.argumentExpression)))return 'dynamic key'
   let root=unwrap(node.expression)
   while(ts.isPropertyAccessExpression(root)||ts.isElementAccessExpression(root))root=unwrap(root.expression)
   if(ts.isIdentifier(root)){
    const symbol=checker.getSymbolAtLocation(root)
    if(symbol?.flags&ts.SymbolFlags.Alias&&checker.getTypeOnlyAliasDeclaration?.(symbol))return 'type-only import'
   }
   const type=checker.getTypeAtLocation(node.expression)
   if(type.isUnion?.()&&type.types.filter(t=>!(t.flags&(ts.TypeFlags.Null|ts.TypeFlags.Undefined))).length>1)return 'ambiguous receiver'
  }else if(!ts.isIdentifier(node)&&node.kind!==K.SuperKeyword)return 'dynamic expression'
  return resolveSymbol(lookup(node),depth)
 }
 const potentialOverrides=overrideCandidates(ts,checker,rows,methods)
 for(const {from,path,file,node,kind,callee} of pending){
  const site={from,path,kind,...location(file,node)}
  let target
  try{
   if(optionalBindings.size){
    let base=unwrap(callee)
    while(ts.isPropertyAccessExpression(base)||ts.isElementAccessExpression(base))base=unwrap(base.expression)
    if(optionalBindings.has(checker.getSymbolAtLocation(base)))site.confidence='candidate'
   }
   target=callee.kind===K.ImportKeyword?'dynamic import':resolveExpression(callee)
   let candidates=potentialOverrides(unwrap(callee),target)
   if(!candidates&&target==='ambiguous binding'){
    const symbol=lookup(unwrap(callee))
    candidates=ambiguous.get(symbol?.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(symbol):symbol)
   }
   if(candidates){
    if(candidates.length>64){
     site.candidatesTruncated=true
     limits.add('Only the first 64 possible overrides are shown per call.')
    }
    site.candidateIds=candidates.slice(0,64)
    if(typeof target!=='string')target='possible method override'
   }
   if(typeof target!=='string'){
    if(target.kind==='class'&&kind==='new'&&ctors.has(target.id))target=ctors.get(target.id)||'ambiguous constructor'
    else if(target.kind==='class'&&!['new','jsx'].includes(kind))target='class called without new'
    else if(target.kind==='arrow'&&kind==='new')target='non-constructible arrow'
    if(typeof target!=='string'&&target.path!==path){
     const source=files.get(target.path)
     if(!ts.isExternalModule(source)&&!source.commonJsModuleIndicator)target='unconfirmed global binding'
    }
   }
  }catch{target='checker limit';limits.add('Some calls exceeded type resolution limits.')}
  if(typeof target==='string'){
   if(unresolved.length<maxUnknown)unresolved.push({...site,reason:target})
   else{hit('scripts','unresolved',unresolved.length,path);limits.add('Unresolved call limit reached.')}
  }else if(calls.length<maxCalls)calls.push({...site,to:target.id})
  else{hit('scripts','calls',calls.length,path);limits.add('Resolved call limit reached.')}
 }
 // Share the same lexical checks with JSX event mapping without serializing compiler nodes.
 context.onResolver?.(resolveExpression)
 if(incomplete)limits.add('Call graph incomplete. Review uninspected assignments and declarations.')
 return result()
}

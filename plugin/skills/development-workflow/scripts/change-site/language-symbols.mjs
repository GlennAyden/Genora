// Portions adapted from Graphify 0.9.130, symbol_resolution.py
// (parse_python_import_aliases, build_python_symbol_index, find_unique_python_symbol,
// resolve_python_import_guided_calls). Copyright 2026 Safi Shamsi and the
// Graphify contributors. Apache-2.0. See SCANNER-NOTICES.md.
// Modified for Genora: Node, in-memory Tree-sitter trees, lexical shadows,
// relative module paths, Genora identities and separate call sites.
import {createHash} from 'node:crypto'
import {kotlinSignature,kotlinArguments} from './language-overloads.mjs'
import {profiles,ident} from './native-symbols.mjs'
import {grammarFor} from './language-profiles.mjs'
import {grammarLoader} from './grammar-loader.mjs'
import {linkLanguages} from './language-linker.mjs'
import {fastAPI} from './fastapi-routes.mjs'
import {Parser} from 'web-tree-sitter'

const hash=s=>createHash('sha256').update(s).digest('hex')
const grammar=grammarLoader()
let initialized
// Web Tree-sitter and TS report offsets in UTF-16 code units for JS strings.
const loc=n=>({line:n.startPosition.row+1,column:n.startPosition.column+1,
 endLine:n.endPosition.row+1,endColumn:n.endPosition.column+1})
const field=(n,key)=>n.childForFieldName(key)
const put=(map,key,item)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(item)}
const identifier=s=>/^[_\p{ID_Start}][_\p{ID_Continue}]{0,127}$/u.test(s||'')
function fragment(path,root,language,caps){
 const py=language==='python'
 function check(resource,used){
  if(used>=caps[resource])throw Object.assign(Error('Language file limit'),{resource,used})
 }
 const symbols=[],raw=[],notes=new Set(),extraImports=[],aliases=new Map(),bindings=new Map(),serial=new Map()
 const receivers=new Set(),unsafeMembers=new Set(),parentNames=new Map()
 let namespace=''
 const native=profiles[language]?{language,namespace:'',receivers:new Map(),uses:new Map()}:null
 function declare(node,parent,name,kind,receiver){
  check('fileSymbols',symbols.length)
  const key=JSON.stringify([path,parent?.id,name,kind,...receiver?[receiver]:[]])
  const count=serial.get(key)||0
  serial.set(key,count+1)
  const digest=hash(node.text)
  const row={path,id:'SYM-'+hash(key+':'+count).slice(0,20),parentId:parent?.id,name,kind,language,
   ...loc(node),exported:parent?.kind==='module'&&(py||!node.namedChildren.some(n=>n.type==='modifiers'&&/\bprivate\b/.test(n.text))),syntaxHash:digest,behaviorHash:digest}
  if(receiver)row.receiver=receiver
  if(language==='kotlin'&&node.type==='function_declaration')row.signature=kotlinSignature(node)
  if(language==='kotlin'&&node.namedChildren.some(n=>n.type==='modifiers'&&/\binternal\b/.test(n.text)))row.internal=true
  if(!parent)row.fileHash=digest
  symbols.push(row)
  return row
 }
 const module=declare(root,null,'<module>','module')
 function shadow(owner,name){
  if(!bindings.has(owner.id))bindings.set(owner.id,new Set())
  if(name)bindings.get(owner.id).add(name)
 }
 const api={info:native,shadow,notes,
  declare(node,owner,name,kind,receiver){
   if(!ident(name)){notes.add('Unsupported declaration: '+path);return owner}
   return declare(node,owner,name,kind,receiver)
  },
  call(node,owner,name,options={}){
   check('fileCalls',raw.length)
   raw.push({owner,name:ident(name)?name:null,...loc(node),...options})
  },
  use(node,alias,name){
   put(native.uses,alias,name)
   extraImports.push({from:module.id,path,alias,module:name,...loc(node)})
  }
 }
 let visited=0
 function visit(node,owner,depth,implicitScope=false){
  if(!py&&['lambda_literal','anonymous_function'].includes(node.type))implicitScope=true
  if(++visited>150000||depth>240)throw Error('Input limit')
  if(native){
   owner=profiles[language](node,owner,api)
   for(const child of node.namedChildren)visit(child,owner,depth+1)
   return
  }
  const kind=node.type
  if(!py&&kind==='package_header'){
   namespace=node.namedChildren.find(n=>n.type==='qualified_identifier')?.text||''
   return
  }
  if(!py&&kind==='import'){
   const target=node.namedChildren.find(n=>n.type==='qualified_identifier')
   if(!target||node.text.includes('*')){
    notes.add('Unresolved wildcard or unnamed import: '+path)
    return
   }
   const names=target.text.split('.'),name=names.pop()
   const alias=node.namedChildren.find(n=>n.type==='identifier')?.text||name
   if(identifier(name)&&identifier(alias))put(aliases,alias,{base:names.join('.'),name,...loc(node)})
   return
  }
  if(!py&&['parameter','variable_declaration','class_parameter'].includes(kind))
   shadow(owner,node.namedChildren.find(n=>n.type==='identifier')?.text)
  if(!py&&kind==='call_expression'){
   const first=node.firstNamedChild
   check('fileCalls',raw.length)
   const self=first?.type==='navigation_expression'&&first.firstNamedChild?.type==='this_expression'&&
    first.firstNamedChild.text==='this'&&first.lastNamedChild?.type==='identifier'
   const viaSuper=first?.type==='navigation_expression'&&first.firstNamedChild?.type==='super_expression'&&first.firstNamedChild.text==='super'
   const member=self||viaSuper?first.lastNamedChild.text:null
   raw.push({owner,name:first?.type==='identifier'?first.text:null,member:implicitScope?null:member,args:kotlinArguments(node),viaSuper,...loc(node)})
  }
  if(py&&kind==='import_statement'){
   for(const part of node.childrenForFieldName('name')){
    const base=field(part,'name')?.text||part.text
    const alias=field(part,'alias')?.text||base.split('.')[0]
    shadow(owner,alias)
    if(alias==='self')receivers.delete(owner.id)
    if(identifier(alias)&&base.split('.').every(identifier))
     extraImports.push({from:owner.id,path,alias,module:base,...loc(part)})
   }
   notes.add('Module member resolution is limited: '+path)
   return
  }
  if(py&&kind==='import_from_statement'){
   if(node.namedChildren.some(n=>n.type==='wildcard_import'))notes.add('Unresolved wildcard import: '+path)
   const base=field(node,'module_name')?.text
   for(const ref of node.childrenForFieldName('name')){
    const name=field(ref,'name')?.text||ref.text
    const alias=field(ref,'alias')?.text||name
    if(depth===1&&base&&identifier(alias)&&identifier(name))put(aliases,alias,{base,name,...loc(ref)})
    else{shadow(owner,alias);if(alias==='self')receivers.delete(owner.id)}
   }
   return
  }
  if(kind==='function_definition'||kind==='function_declaration'||kind==='class_definition'||kind==='class_declaration'||
   ['object_declaration','companion_object','object_literal'].includes(kind)){
   const name=field(node,'name')?.text||(['companion_object','object_literal'].includes(kind)?'Companion':null)
   if(!identifier(name)){notes.add('Unsupported declaration: '+path);return}
   if(!kind.startsWith('function')||owner.kind==='class')shadow(owner,name)
   owner=declare(node,owner,name,kind.startsWith('function')?(owner.kind==='class'?'method':'function'):'class')
   if(owner.kind==='class'){
    const base=py?field(node,'superclasses'):node.namedChildren.find(n=>n.type==='delegation_specifiers')
    if(base?.namedChildCount===1){
     const parent=base.firstNamedChild
     const simple=py?parent.type==='identifier'&&parent.text:parent.text.match(/^([A-Za-z_]\w*)\s*\(\s*\)$/)?.[1]
     if(simple)parentNames.set(owner.id,simple)
    }
   }
   if(!py&&kind==='function_declaration'){
    const extension=node.children.some(c=>c.type==='.')
    if(extension)owner.extension=true
    if(owner.kind==='method'&&!extension)receivers.add(owner.id)
   }
   if(py&&owner.kind==='method'){
    const first=field(node,'parameters')?.firstNamedChild
    const id=first?.type==='typed_parameter'?first.firstNamedChild:first
    if(node.parent?.type==='decorated_definition')unsafeMembers.add(owner.parentId+'#'+name)
    else if(id?.type==='identifier'&&id.text==='self')receivers.add(owner.id)
   }
  }
  if(py&&['parameters','lambda_parameters','assignment','augmented_assignment','for_statement','for_in_clause','named_expression','as_pattern'].includes(kind)){
   const part=field(node,'left')||field(node,'name')||field(node,'alias')||node
   if(kind!=='parameters'){
    if(owner.kind==='method'&&!['attribute','subscript'].includes(part.type)&&(part.type==='identifier'&&part.text==='self'||part.descendantsOfType('identifier').some(n=>n.text==='self')))
     receivers.delete(owner.id)
    if(owner.kind==='method'&&field(part,'object')?.text==='self')
     unsafeMembers.add(owner.parentId+'#'+field(part,'attribute')?.text)
    if(owner.kind==='class'&&part.type==='identifier')unsafeMembers.add(owner.id+'#'+part.text)
   }
   for(const id of part.descendantsOfType('identifier'))shadow(owner,id.text)
   if(part.type==='identifier')shadow(owner,part.text)
  }
  if(py&&kind==='call'){
   const target=field(node,'function')
   check('fileCalls',raw.length)
   const receiver=target?.type==='attribute'&&field(target,'object')
   const viaSuper=receiver?.type==='call'&&receiver.text==='super()'
   const member=viaSuper||receiver?.text==='self'?field(target,'attribute')?.text:null
   raw.push({owner,name:target?.type==='identifier'?target.text:null,member,viaSuper,...loc(node)})
  }
  for(const child of node.namedChildren)visit(child,owner,depth+1,implicitScope)
 }
 visit(root,module,0)
 if(native)raw.sort((a,b)=>a.line-b.line||a.column-b.column)
 for(const site of raw)if(site.member&&(!receivers.has(site.owner.id)||unsafeMembers.has(site.owner.parentId+'#'+site.member)))site.member=null
 // Link only a single unambiguous local base in the same lexical scope.
 const classes=new Map(),bases=new Map()
 for(const s of symbols)if(s.kind==='class')put(classes,s.parentId+'#'+s.name,s)
 for(const s of symbols)if(parentNames.has(s.id)){
  const rows=classes.get(s.parentId+'#'+parentNames.get(s.id))
  if(rows?.length===1&&rows[0].id!==s.id&&(!py||rows[0].line<s.line))bases.set(s.id,rows[0].id)
 }
 const web=py?fastAPI(path,root,symbols,aliases,notes):undefined
 return {path,symbols,module,web,raw,aliases,bindings,namespace,py,notes,extraImports,bases,native}
}
import {scanBudget} from './scan-budget.mjs'

export async function extractLanguages(files,caps,load=grammar){
 const loaded=new Set(),unavailable=new Set()
 const parts=[],overflows=[],limits=[],deferred=[]
 await (initialized??=Parser.init())
 const parser=new Parser()
 let parseCount=0,symbols=0,sites=0
 try{
  for(const [path,text] of files){
   let tree
   try{
    const name=grammarFor(path)
    try{
     parser.setLanguage(await load(name))
     loaded.add(name)
    }catch{
     unavailable.add(name)
     limits.push('Language parser unavailable ('+name+'): '+path)
     continue
    }
    parseCount++
    tree=parser.parse(text)
    if(!tree||tree.rootNode.hasError)throw Error('Invalid syntax')
    const item=fragment(path,tree.rootNode,name,caps)
    if(symbols+item.symbols.length>caps.symbols)throw Object.assign(Error('Symbol limit'),{resource:'symbols',used:symbols})
    if(sites+item.raw.length>caps.calls)throw Object.assign(Error('Call limit'),{resource:'calls',used:sites})
    symbols+=item.symbols.length
    sites+=item.raw.length
    parts.push(item)
   }catch(err){
    if(err.resource){
     overflows.push({resource:err.resource,used:err.used,path})
     deferred.push({path,reason:err.resource})
    }
    limits.push('Syntax or extraction limits: '+path)
   }finally{tree?.delete()}
  }
 }finally{parser.delete()}
 return {parts,parseCount,overflows,limits,deferred,loaded:[...loaded],unavailable:[...unavailable]}
}

export async function languageSymbols(files,products=new Map(),caps=scanBudget().caps){
 return linkLanguages([await extractLanguages(files,caps)],products,caps)
}

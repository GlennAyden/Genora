// Classes and methods have distinct identities even when package and type
// names are repeated in other products. Runtime virtual dispatch stays open.
const field=(n,k)=>n?.childForFieldName(k)
const qualified=text=>/^[\p{ID_Start}_][\p{ID_Continue}_]*(?:\.[\p{ID_Start}_][\p{ID_Continue}_]*)*$/u.test(text||'')
export function nominal(node,owner,api){
 const {type}=node
 const {info,declare,call,shadow}=api
 if(type==='import_declaration'){
  const value=node.namedChildren.find(n=>n.type==='scoped_identifier')?.text
  if(qualified(value)&&!node.children.some(n=>n.type==='static'||n.type==='asterisk'))api.use(node,value.split('.').at(-1),value)
  else api.notes.add('Unresolved Java static or wildcard import: '+owner.path)
 }
 if(type==='namespace_declaration'||type==='file_scoped_namespace_declaration'){
  const name=field(node,'name')?.text
  if(qualified(name)){
   const scope=(owner.typeScope?owner.typeScope+'.':'')+name
   owner=declare(node,owner,name.split('.').at(-1),'namespace')
   owner.typeScope=scope
   if(type==='file_scoped_namespace_declaration')info.fileNamespace=scope
  }
 }
 if(type==='package_declaration'){
  const name=node.lastNamedChild?.text
  if(qualified(name))info.namespace=name
 }
 if(type==='class_declaration'||type==='interface_declaration'||type==='record_declaration'||type==='enum_declaration'){
  const name=field(node,'name')?.text
  const outer=owner.typeScope||info.fileNamespace
  const scope=(outer?outer+'.':'')+name
  owner=declare(node,owner,name,type==='interface_declaration'?'interface':'class')
  owner.typeScope=scope
 }
 if(type==='method_declaration'||type==='constructor_declaration'){
  owner=declare(node,owner,field(node,'name')?.text,type==='method_declaration'?'method':'constructor',owner.typeScope)
  if(!field(node,'body'))owner.declarationOnly=true
 }
 if(['parameter','local_function_statement','formal_parameter','variable_declarator','catch_formal_parameter'].includes(type)){
  shadow(owner,field(node,'name')?.text)
 }
 if(type==='invocation_expression'){
  const fn=field(node,'function')
  const target=field(fn,'expression')
  const local=fn?.type==='identifier'
  const name=local?fn.text:field(fn,'name')?.text
  const qualifier=target?.text
  let receiver
  if(local||qualifier==='this')receiver=owner.receiver
  else if(qualified(qualifier)&&/^\p{Lu}/u.test(qualifier)){
   const ns=owner.receiver?.split('.').slice(0,-1).join('.')
   receiver=qualifier.includes('.')||!ns?qualifier:ns+'.'+qualifier
  }
  call(node,owner,name,{kind:'member',receiver,qualifier})
 }
 if(type==='method_invocation'){
  const target=field(node,'object')
  const qualifier=target&&target.type!=='this'?target.text:null
  const receiver=qualifier?target.type==='identifier'&&/^\p{Lu}/u.test(qualifier)?qualifier:null:owner.receiver
  call(node,owner,field(node,'name')?.text,{kind:'member',receiver,qualifier})
 }
 return owner
}

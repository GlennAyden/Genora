const field=(n,key)=>n?.childForFieldName(key)

export function swift(node,owner,{declare,shadow,call,notes}){
 if(['class_declaration','protocol_declaration'].includes(node.type)){
  const name=field(node,'name')?.text
  const prefix=owner.typeScope?owner.typeScope+'.':''
  owner=declare(node,owner,name,node.type==='protocol_declaration'?'interface':'class')
  owner.typeScope=prefix+name
 }
 if(node.type==='function_declaration'||node.type==='protocol_function_declaration'){
  const name=field(node,'name')?.text
  const receiver=owner.typeScope
  const nested=['method','function'].includes(owner.kind)
  if(nested)shadow(owner,name)
  owner=declare(node,owner,name,receiver?'method':'function',receiver)
  owner.labels=node.namedChildren.filter(n=>n.type==='parameter').map(p=>
   field(p,'external_name')?.text||field(p,'name')?.text||'_')
  if(nested||!field(node,'body'))owner.declarationOnly=true
  for(const p of node.namedChildren.filter(n=>n.type==='parameter'))shadow(owner,field(p,'name')?.text)
 }
 if(node.type==='macro_invocation')notes.add('Swift macros are not expanded: '+owner.path)
 if(node.type==='call_expression'){
  // Swift's grammar can place the trailing call suffix outside an
  // unparenthesized infix expression. Only follow its actual right operand.
  let target=node.firstNamedChild
  while(target&&['additive_expression','multiplicative_expression'].includes(target.type)){
   const last=field(target,'rhs')
   if(!last||last.endIndex!==target.endIndex)break
   target=last
  }
  const suffix=node.namedChildren.find(n=>n.type==='call_suffix')
  const args=suffix?.namedChildren.find(n=>n.type==='value_arguments')
  const labels=args?.namedChildren.filter(n=>n.type==='value_argument').map(n=>field(n,'name')?.text||'_')||[]
  if(target?.type==='simple_identifier')call(node,owner,target.text,{labels,receiver:owner.receiver,line:target.startPosition.row+1,column:target.startPosition.column+1})
  else if(target?.type==='navigation_expression'){
   const value=field(target,'target')?.text
   const receiver=value==='self'||value==='Self'?owner.receiver:
     /^[A-Z][A-Za-z0-9_]*$/.test(value||'')?value:null
   const member=field(target,'suffix')?.lastNamedChild?.text
   call(node,owner,member,{kind:'member',receiver,labels,qualifier:value,line:target.startPosition.row+1,column:target.startPosition.column+1})
  }else call(node,owner,null)
 }
 return owner
}
export function swiftChoices(entries,key,site){
 const matches=receiver=>(entries.get([key,receiver||'',site.name].join('\0'))||[])
  .filter(row=>JSON.stringify(row.labels)===JSON.stringify(site.labels))
 const rows=matches(site.receiver)
 if(site.kind==='member'||!site.receiver||rows.length)return rows.filter(s=>!s.declarationOnly)
 return matches('').filter(s=>!s.declarationOnly)
}

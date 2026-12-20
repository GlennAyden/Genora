const field=(n,key)=>n?.childForFieldName(key)
const valid=x=>typeof x==='string'&&/^[A-Za-z_]\w*(?:::[A-Za-z_]\w*)*$/.test(x)
export function rust(node,owner,api){
 const {type}=node
 const {info,call,declare,shadow}=api
 const scope=owner.moduleScope||''
 if(type==='mod_item'&&field(node,'body')){
  const name=field(node,'name')?.text
  if(valid(name)){
   owner=declare(node,owner,name,'namespace')
   owner.moduleScope=scope+name+'::'
  }
 }
 if(type==='impl_item'){
  const name=field(node,'type')?.text
  owner=declare(node,owner,valid(name)?name.split('::').at(-1):'impl','impl')
  owner.moduleScope=scope
  if(valid(name)&&!field(node,'trait'))info.receivers.set(owner.id,name)
 }
 if(type==='function_item'){
  const nested=['method','function'].includes(owner.kind)
  if(nested)shadow(owner,field(node,'name')?.text)
  const method=owner.kind==='impl'
  const recv=info.receivers.get(owner.id)
  owner=declare(node,owner,field(node,'name')?.text,method?'method':'function',recv)
  owner.moduleScope=nested?scope+owner.id+'::':scope
 }
 if(type==='use_declaration'){
  const arg=field(node,'argument'),base=field(arg,'path')
  const path=arg?.type==='use_as_clause'?base?.text:arg?.text
  const alias=field(arg,'alias')?.text||path?.split('::').at(-1)
  if(valid(path)&&valid(alias)&&owner.kind==='module')api.use(node,alias,path)
  else api.notes.add('Complex Rust use needs review: '+owner.path)
 }
 if(type==='macro_invocation')api.notes.add('Rust macros are not expanded: '+owner.path)
 if(type==='parameter'||type==='let_declaration'){
  const id=field(node,'pattern')?.text
  if(valid(id))shadow(owner,id)
 }
 if(type==='call_expression'){
  const target=field(node,'function')
  if(target?.type==='identifier')call(node,owner,target.text)
  else if(target?.type==='field_expression'&&field(target,'value')?.text==='self')
   call(node,owner,field(target,'field')?.text,{receiver:owner.receiver,kind:'member'})
  else if(target?.type==='scoped_identifier'&&valid(target.text))call(node,owner,field(target,'name')?.text,
   {qualifier:field(target,'path')?.text,kind:'qualified'})
  else call(node,owner,null)
 }
 return owner
}

export function rustModule(relative){
 const file=relative.replace(/^src\//,'')
 const parts=file.split('/')
 const name=parts.pop().replace(/\.rs$/,'')
 if(!['main','lib','mod'].includes(name))parts.push(name)
 return parts.length?parts.join('::')+'::':''
}
export function rustLookup(part,site,entries){
 const {native,bindings,relative}=part
 const {name,owner,qualifier,kind}=site
 if(bindings.get(owner.id)?.has(name))return []
 let scope=rustModule(relative)+(owner.moduleScope||'')
 let receiver=site.receiver||'',fn=name
 if(kind==='member'&&!receiver)return []
 if(kind==='qualified'){
  if(qualifier==='Self'&&owner.receiver)receiver=owner.receiver
  else if(qualifier==='self')receiver=''
  else if(qualifier==='crate'||qualifier?.startsWith('crate::'))scope=qualifier.slice(7)+(qualifier.length>5?'::':'')
  else if(qualifier&&/^[A-Z]/.test(qualifier))receiver=qualifier
  else if(qualifier)scope+=qualifier+'::'
  else return []
 }else if(!receiver&&!owner.moduleScope&&native.uses.has(name)){
  const aliases=native.uses.get(name)
  if(aliases.length!==1)return []
  const target=aliases[0]
  if(!target.startsWith('crate::'))return []
  const pieces=target.replace(/^crate::/,'').split('::')
  fn=pieces.pop()
  scope=pieces.length?pieces.join('::')+'::':''
 }
 return entries.get([native.key,scope,receiver,fn].join('\0'))||[]
}

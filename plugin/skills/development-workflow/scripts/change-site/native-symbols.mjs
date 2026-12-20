import {swift,swiftChoices} from './native-swift.mjs'
import {nominal} from './native-nominal.mjs'
import {rust,rustLookup,rustModule} from './native-rust.mjs'
import {posix} from 'node:path'
export const field=(n,k)=>n?.childForFieldName(k)
export const ident=text=>typeof text==='string'&&/^[_\p{ID_Start}][_\p{ID_Continue}]{0,127}$/u.test(text)
const put=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v)}
const safeImport=s=>typeof s==='string'&&s.length<=240&&s.split('/').every(part=>/^[A-Za-z0-9_][\w.-]*$/.test(part))

function go(node,owner,api){
 const {type}=node
 const {declare,call,shadow,info}=api
 if(type==='package_clause')info.namespace=node.firstNamedChild?.text
 if(type==='import_spec'){
  const path=field(node,'path')?.text.slice(1,-1)
  const alias=field(node,'name')?.text||path?.split('/').at(-1)
  if(safeImport(path)&&ident(alias)&&alias!=='_')api.use(node,alias,path)
 }
 if(type==='function_declaration'||type==='method_declaration'){
  const recv=field(node,'receiver')?.firstNamedChild
  const name=field(node,'name')?.text
  const typeName=field(recv,'type')?.text.replace(/^\*/,'')
  owner=declare(node,owner,name,recv?'method':'function',ident(typeName)?typeName:null)
  if(recv)info.receivers.set(owner.id,field(recv,'name')?.text)
 }
 if(type==='type_spec')owner=declare(node,owner,field(node,'name')?.text,'class')
 if(type==='parameter_declaration'||type==='var_spec'||type==='const_spec'){
  for(const name of node.childrenForFieldName('name'))shadow(owner,name.text)
 }
 if(type==='short_var_declaration')for(const n of field(node,'left')?.namedChildren||[])if(n.type==='identifier')shadow(owner,n.text)
 if(type==='call_expression'){
  const target=field(node,'function')
  if(target?.type==='identifier')call(node,owner,target.text)
  else if(target?.type==='selector_expression'){
   const obj=field(target,'operand'),key=field(target,'field')
   const receiver=obj?.type==='identifier'?obj.text:null
   if(receiver&&info.receivers.get(owner.id)===receiver)call(node,owner,key?.text,{receiver:owner.receiver,kind:'member'})
   else call(node,owner,key?.text,{qualifier:receiver,kind:'package'})
  }else call(node,owner,null)
 }
 return owner
}
export const profiles={go,rust,swift,java:nominal,c_sharp:nominal}

export function nativeIndex(parts){
 const entries=new Map(),roots=new Map()
 for(const part of parts)if(part.native){
  const {native,product,relative,symbols}=part
  const dir=native.language==='go'?posix.dirname(relative):''
  const namespace=[native.language,product,dir,native.namespace].join('\0')
  native.key=namespace
  const folder=[native.language,product,dir].join('\0')
  if(!roots.has(folder))roots.set(folder,new Set())
  roots.get(folder).add(namespace)
  for(const s of symbols)if(['function','method'].includes(s.kind)){
   if((s.declarationOnly&&native.language!=='swift')||s.kind==='method'&&!s.receiver)continue
   const scope=native.language==='rust'?[rustModule(relative)+(s.moduleScope||'')]:[]
   const key=[namespace,...scope,s.receiver||'',s.name].join('\0')
   put(entries,key,s)
  }
 }
 return function resolve(part,site){
  const {native,product,bindings}=part
  const {name,owner,receiver,qualifier,kind}=site
  if(!name)return []
  if(native.language==='rust')return rustLookup(part,site,entries)
  let key=native.key
  if(kind==='package'){
   if(!qualifier||bindings.get(owner.id)?.has(qualifier)||!/^\p{Lu}/u.test(name))return []
   const target=native.uses.get(qualifier)
   if(target?.length!==1)return []
   const set=roots.get([native.language,product,target[0]].join('\0'))
   if(set?.size!==1)return []
   key=[...set][0]
  }else if(kind==='member'){
   if(!receiver||qualifier&&(bindings.get(owner.id)?.has(qualifier)||bindings.get(owner.parentId)?.has(qualifier)))return []
  }else if(bindings.get(owner.id)?.has(name))return []
  if(native.language==='c_sharp'&&!qualifier&&bindings.get(owner.id)?.has(name))return []
  if(native.language==='java'&&qualifier&&native.uses.has(qualifier)){
   const uses=native.uses.get(qualifier)
   if(uses.length!==1)return []
   const packageName=uses[0].split('.').slice(0,-1).join('.')
   key=[native.language,product,'',packageName].join('\0')
  }
  if(native.language==='swift')return swiftChoices(entries,key,site)
  return entries.get([key,receiver||'',name].join('\0'))||[]
 }
}

import {posix} from 'node:path'
import {archivedRoute} from './route-source.mjs'
const field=(n,key)=>n?.childForFieldName(key)
const id=n=>n?.type==='identifier'?n.text:undefined
const line=n=>n.startPosition.row+1
function arg(args,key){
 const named=args.find(a=>field(a,'name')?.text===key)
 return named?field(named,'value'):args[0]
}
function pattern(n){
 if(n?.type==='string'&&["''",'""'].includes(n.text))return ''
 if(n?.type!=='string'||!/^(['"])\/[\w/{\}-]*\1$/.test(n.text))return
 const text=n.text.slice(1,-1).replace(/\{(\w+)\}/g,':$1')
 if(text.length<=512&&!/[{}]|\/\/|[a-f0-9]{18}/i.test(text))return text.replace(/\/\d+(?=\/|$)/g,'/:id')
}
function prefix(args){
 if(args.some(x=>x.type==='dictionary_splat'))return
 const arg=args.find(a=>field(a,'name')?.text==='prefix')
 return arg?pattern(field(arg,'value')):''
}
// Narrow return analysis for a direct handler with optional early guards.
// Do not project computed response codes or middleware behavior.
function outcomes(fn,from,aliases,bindings,notes,path){
 const out=[],arms=[]
 const at=n=>({line:line(n),column:n.startPosition.column+1})
 const fail=()=>notes.add('Some Python response paths are unresolved: '+path)
 function result(stmt,conditions){
  const raised=stmt?.type==='raise_statement'
  if(!raised&&stmt?.type!=='return_statement')return false
  const call=stmt.firstNamedChild
  const name=id(field(call,'function')),refs=aliases.get(name)
  const [ref]=refs||[]
  if(call?.type!=='call'||refs?.length!==1||bindings.has(name)||ref.line>line(stmt)||
    (raised?ref.name!=='HTTPException'||ref.base!=='fastapi':
     ref.name!=='JSONResponse'||!['fastapi.responses','starlette.responses'].includes(ref.base)))return false
  const args=field(call,'arguments').namedChildren
  const code=field(args.find(a=>field(a,'name')?.text==='status_code'),'value')||(raised?args[0]:args[1])
  if(code?.type!=='integer'||!(/^[2-5]\d\d$/).test(code.text))return false
  const status=Number(code.text)
  out.push({from,...at(stmt),status,label:'HTTP '+status,outcome:status>=400?'error':status>=300?'redirect':'success',conditions:[...conditions]})
  return true
 }
 for(const stmt of field(fn,'body')?.namedChildren||[]){
  if(stmt.type==='comment')continue
  if(stmt.type==='if_statement'&&!field(stmt,'alternative')&&arms.length<12){
   const block=field(stmt,'consequence').namedChildren.filter(n=>n.type!=='comment')
   const loc=at(stmt)
   out.push({from,...loc,outcome:'condition',label:'If',conditions:[...arms]})
   if(block.length!==1||!result(block[0],[...arms,{...loc,arm:'then'}])){fail();break}
   arms.push({...loc,arm:'else'})
  }else{
   if(!result(stmt,arms))fail()
   break
  }
 }
 return out
}
// Extract only module-level declarations. Do not transmit code or decorator arguments.
export function fastAPI(path,root,symbols,aliases,notes){
 if(archivedRoute(path))return
 const bindings=new Map(),mounts=[],handlers=[]
 const functions=new Map(symbols.filter(s=>s.kind==='function').map(s=>[s.line,s.id]))
 const constructors=new Map()
 for(const [name,refs] of aliases)if(refs.length===1&&refs[0].base==='fastapi'&&['FastAPI','APIRouter'].includes(refs[0].name))
  constructors.set(name,refs[0])
 for(const stmt of root.namedChildren){
  const node=stmt.firstNamedChild
  if(['class_definition','function_definition','decorated_definition'].includes(stmt.type)){
   const declared=field(field(stmt,'definition')||stmt,'name')?.text
   if(declared){constructors.delete(declared);bindings.set(declared,null)}
  }
  if(stmt.type==='expression_statement'&&node?.type==='assignment'){
   const name=id(field(node,'left')),rhs=field(node,'right')
   const ctor=constructors.get(id(field(rhs,'function')))
   const type=ctor?.line<=line(node)?ctor.name:undefined
   constructors.delete(name)
   if(!name)continue
   if(type&&!bindings.has(name)&&!aliases.has(name)){
    const part=type==='FastAPI'?'':prefix(field(rhs,'arguments').namedChildren)
    bindings.set(name,part===undefined?null:{type,prefix:part,path,line:line(node)})
   }else bindings.set(name,null)
  }
  const decorated=stmt.type==='decorated_definition'
  if(!decorated&&stmt.type!=='expression_statement')continue
  for(const part of decorated?stmt.namedChildren.filter(n=>n.type==='decorator'):[stmt]){
   const call=part.firstNamedChild
   if(call?.type!=='call')continue
   const fn=field(call,'function'),name=id(field(fn,'object')),action=id(field(fn,'attribute'))
   if(!name||!action)continue
   const args=field(call,'arguments').namedChildren
   if(!decorated&&action==='include_router'){
    const child=id(arg(args,'router')),extra=prefix(args)
    if(child&&extra!==undefined)mounts.push({name,child,prefix:extra,path,line:line(call)})
    else notes.add('Dynamic router registration requires review: '+path)
   }
   if(decorated&&/^(get|post|patch|put|delete|head|options)$/.test(action)){
    const route=pattern(arg(args,'path')),target=field(stmt,'definition')
    const key=target&&functions.get(line(target))
    if(route!==undefined&&key)handlers.push({name,route,method:action.toUpperCase(),id:key,path,line:line(call),
     outcomes:outcomes(target,key,aliases,bindings,notes,path)})
    else notes.add('Unresolved route decorator: '+path)
   }
  }
 }
 return {bindings,mounts,handlers}
}
export function pythonRoutes(parts,modules,limits){
 const parents=new Map(),rows=[],warnings=new Set()
 function resolve(part,name){
  if(part.web?.bindings.has(name))return part.web.bindings.get(name)
  const refs=part.aliases.get(name)
  if(refs?.length!==1)return
  const [ref]=refs,dots=ref.base.match(/^\.+/)?.[0].length||0
  const tail=ref.base.slice(dots).replaceAll('.','/')
  const path=dots?posix.join(posix.dirname(part.relative),'../'.repeat(dots-1),tail):tail
  const found=modules.get(part.product+'\0'+path)
  if(found?.length===1)return found[0].web?.bindings.get(ref.name)
 }
 for(const part of parts)for(const m of part.web?.mounts||[]){
  const child=resolve(part,m.child),owner=resolve(part,m.name)
  if(!owner||child?.type!=='APIRouter'){warnings.add('Unresolved router mount: '+part.path);continue}
  if(!parents.has(child))parents.set(child,[])
  parents.get(child).push({owner,...m})
 }
 let budget=16000
 for(const part of parts)for(const h of part.web?.handlers||[]){
  const visit=(binding,tail,chain)=>{
   if(--budget<0||chain.length>16||rows.length>=4096){warnings.add('Python registration budget reached.');return}
   if(!binding||binding.type!=='FastAPI'&&!parents.has(binding)){
    warnings.add('No verified application mount for decorator: '+h.path);return
   }
   const route=binding.prefix+tail
   if(route.length>512||route.includes('//')){warnings.add('Unsupported mounted route: '+h.path);return}
   if(binding.type==='FastAPI'){
    if(!route){warnings.add('Empty route requires review: '+h.path);return}
    const mounts=chain.map(({prefix,path,line})=>({path,line,prefix}))
    rows.push({...h,route,framework:'FastAPI',confidence:'observed',mounts})
   }else for(const m of parents.get(binding)){
    if(budget<0)break
    if(chain.includes(m)){warnings.add('Cyclic router include: '+h.path);continue}
    const inner=chain[0]||h
    if(inner.path===m.path&&inner.line>=m.line){
     warnings.add('Registration after include_router requires review: '+h.path);continue
    }
    visit(m.owner,m.prefix+route,[m,...chain])
   }
  }
  visit(resolve(part,h.name),h.route,[])
 }
 limits.push(...warnings)
 return rows
}

// Portions adapted from Graphify 0.9.130, symbol_resolution.py
// (parse_python_import_aliases, build_python_symbol_index, find_unique_python_symbol,
// resolve_python_import_guided_calls). Copyright 2026 Safi Shamsi and the
// Graphify contributors. Apache-2.0. See SCANNER-NOTICES.md.
// Modified for Genora: Node, in-memory Tree-sitter trees, lexical shadows,
// relative module paths, Genora identities and separate call sites.
import {pythonRoutes} from './fastapi-routes.mjs'
import {nativeIndex} from './native-symbols.mjs'
import {bySignature} from './language-overloads.mjs'
import {posix} from 'node:path'
const put=(map,key,item)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(item)}
const stem=path=>path.replace(/\.py$/i,'').replace(/\/__init__$/,'')
function pythonTarget(path,ref,index,product,modules){
 const visited=new Set()
 for(let i=0;i<32;i++){
  const dots=ref.base.match(/^\.+/)?.[0].length||0
  const tail=ref.base.slice(dots).split('.').join('/')
  const module=dots?posix.join(posix.dirname(path),'../'.repeat(dots-1),tail):tail
  if(module==='..'||module.startsWith('../'))return
  const key=product+'\0'+module
  if(visited.has(key+'\0'+ref.name))return
  visited.add(key+'\0'+ref.name)
  const candidates=modules.get(key)
  if(candidates?.length!==1)return
  const item=candidates[0]
  if(item.bindings.get(item.module.id)?.has(ref.name)||[...item.notes].some(n=>n.includes('wildcard')))return
  const found=index.get(key+'\0'+ref.name)
  if(found)return found.length===1?found[0]:undefined
  const aliases=item.aliases.get(ref.name)
  if(aliases?.length!==1||item.symbols.some(s=>s.parentId===item.module.id&&s.name===ref.name))return
  path=item.relative
  ref=aliases[0]
 }
}
export function linkLanguages(groups,products,caps){
 const symbols=[],calls=[],unresolved=[],imports=[],parsed=[],limits=[],parts=[],index=new Map(),kotlin=new Map(),libraries=new Map()
 const modules=new Map(),overflows=[],deferred=[],loaded=new Set(),unavailable=new Set()
 let sites=0,parseCount=0
 for(const group of groups){
  for(const name of group.loaded||[])loaded.add(name)
  for(const name of group.unavailable||[])unavailable.add(name)
  parseCount+=group.parseCount
  limits.push(...group.limits)
  overflows.push(...group.overflows)
  deferred.push(...(group.deferred||[]))
  for(const item of group.parts){
    const {path,py}=item
    const nextSites=sites+item.raw.length+item.extraImports.length+[...item.aliases.values()].reduce((a,b)=>a+b.length,0)
    const overflow=symbols.length+item.symbols.length>caps.symbols||nextSites>caps.calls
    if(overflow){
     if(symbols.length+item.symbols.length>caps.symbols)overflows.push({resource:'symbols',used:symbols.length,path})
     if(nextSites>caps.calls)overflows.push({resource:'calls',used:sites,path})
     limits.push('Language budget reached: '+path)
     deferred.push({path,reason:'language-budget'})
     continue
    }
    sites=nextSites
    limits.push(...item.notes);imports.push(...item.extraImports)
    parsed.push(path);symbols.push(...item.symbols);parts.push(item)
    const boundary=products.get(path)
    const product=boundary?.product||boundary||'.'
    item.product=product
    item.relative=product==='.'?path:posix.relative(product,path)
    for(const s of item.symbols)s.product=product
    if(item.native)continue
    if(py)put(modules,product+'\0'+stem(item.relative),item)
    for(const s of item.symbols)if(s.exported&&s.kind==='function'&&!s.extension){
     if(item.bindings.get(item.module.id)?.has(s.name)||item.aliases.has(s.name))continue
     if(!py){
      const signature=item.namespace+'\0'+s.name
      put(kotlin,product+'\0'+signature,s)
      if(boundary?.shared&&!s.internal)put(libraries,signature,s)
      continue
     }
     put(index,product+'\0'+stem(item.relative)+'\0'+s.name,s)
    }
  }
 }
 const resolveNative=nativeIndex(parts)
 const known=new Set(),local=new Map(),methods=new Map()
 for(const row of symbols)if(row.kind==='method'&&!row.extension)put(methods,row.parentId+'#'+row.name,row)
 for(const row of symbols)if(row.kind==='function'&&!row.extension)put(local,row.parentId+'\0'+row.name,row)
 const parents=new Map(symbols.map(s=>[s.id,s.parentId]))
 const derived=new Map()
 for(const part of parts)for(const [child,base] of part.bases||[])put(derived,base,child)
 for(const part of parts){
  const {raw,bindings,aliases,path,module,py,namespace,product,relative,notes,bases}=part
  const uncertain=[...notes].some(note=>note.includes('wildcard'))
  function imported(ref,explicit=true){
   if(py)return pythonTarget(relative,ref,index,product,modules)
   const signature=ref.base+'\0'+ref.name
   const set=kotlin.get(product+'\0'+signature)
   const library=explicit&&ref.base&&libraries.get(signature)
   if(library?.length&&(!set||library.some(item=>item.product!==product))){
    if(set||library.length!==1)return
    return library[0]
   }
   return set?.length===1?set[0]:undefined
  }
  for(const [alias,links]of aliases)for(const ref of links){
   const target=links.length===1&&imported(ref)
   imports.push({from:module.id,path,alias,name:ref.name,module:ref.base,line:ref.line,column:ref.column,endLine:ref.endLine,endColumn:ref.endColumn,
    ...(target?{to:target.id,...target.product!==product?{confidence:'candidate'}:{}}:{})})
  }
  for(const rawSite of raw){
   const {name,owner,member,viaSuper,args,line,column,endLine,endColumn}=rawSite
   const refs=aliases.get(name)
   const site={from:owner.id,path,line,column,endLine,endColumn,kind:'call'}
   let shadowed=false,lexical
   for(let id=owner.id;id&&name;id=parents.get(id)){
    if(bindings.get(id)?.has(name)){shadowed=true;break}
    const declared=local.get(id+'\0'+name)
    if(declared){lexical=declared;break}
   }
   const ref=refs?.length===1?refs[0]:undefined
   let target,reason
   function narrow(group){
    const possible=bySignature(group,args)
    if(possible?.length>1){
     site.candidateIds=possible.map(s=>s.id).sort().slice(0,64)
     if(possible.length>64)site.candidatesTruncated=true
     reason='ambiguous overload'
    }
    return possible
   }
   if(part.native){
    const choices=resolveNative(part,rawSite)
    if(choices.length===1){
     target=choices[0];reason='local declaration'
     if(rawSite.kind==='package'){site.confidence='candidate';reason='local package match'}
    }else if(choices.length>1){
     site.candidateIds=choices.map(s=>s.id).sort().slice(0,64);reason='ambiguous declaration'
     if(choices.length>64)site.candidatesTruncated=true
    }
   }else if(member){
    const base=viaSuper?bases?.get(owner.parentId):owner.parentId
    const matches=base?narrow(methods.get(base+'#'+member)):null
    if(matches?.length===1){
     const different=viaSuper?[]:(derived.get(base)||[]).flatMap(id=>methods.get(id+'#'+member)||[])
     if(different.length){
      if(different.length>=64){
       site.candidatesTruncated=true
       limits.push('Only the first 64 possible overrides are shown per call.')
      }
      site.candidateIds=[matches[0],...different].map(s=>s.id).sort().slice(0,64)
      reason='possible method override'
     }else{
      target=matches[0]
      reason=viaSuper?'explicit parent method':'explicit instance method'
     }
    }
   }else if(name&&!uncertain&&!shadowed){
    if(lexical){
     const candidates=kotlin.get(product+'\0'+namespace+'\0'+name)
     const conflicting=!py&&lexical[0].parentId===module.id&&lexical[0].exported&&
      (!candidates||candidates.some(s=>s.path!==path))
     const choices=py?lexical:narrow(lexical)
     if(!conflicting&&choices.length===1&&(!refs||choices[0].parentId!==module.id)){
      target=choices[0];reason=choices.length===lexical.length?'lexical declaration':'unique overload'
     }
    }else if(ref){target=imported(ref);if(target)reason='explicit import'}
    else if(!py&&!refs){target=imported({base:namespace,name},false);reason='same Kotlin package'}
   }
   if(!target){
    if(unresolved.length>=caps.unresolved){
     if(!overflows.some(e=>e.resource==='unresolved'&&e.path===path)){
      overflows.push({resource:'unresolved',used:unresolved.length,path})
      limits.push('Unresolved call limit reached: '+path)
     }
     continue
    }
    unresolved.push({...site,reason:site.candidateIds?reason:(!name?'member or dynamic call':shadowed?'shadowed binding':'no unique import target')})
    continue
   }
   const key=[owner.id,target.id,line,column].join(':')
   if(known.has(key))continue
   known.add(key)
   calls.push({...site,to:target.id,reason,...target.product!==product?{confidence:'candidate'}:{},...(ref&&reason==='explicit import'?{importLine:ref.line}:{})})
  }
 }
 const handlers=pythonRoutes(parts,modules,limits)
 return {handlers,symbols,calls,unresolved,imports,parsed,limits,parseCount,overflows,deferred,loaded:[...loaded].sort(),unavailable:[...unavailable].sort()}
}

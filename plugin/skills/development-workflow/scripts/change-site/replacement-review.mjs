import {dirname,posix} from 'node:path'
import {documentContext} from './documentation-state.mjs'
import {permittedSource,replacementRecords} from './replacement-records.mjs'
import {discoveryReader} from './test-sources.mjs'
import {scriptAliases} from './architecture.mjs'
import {syntaxProgram} from './syntax-program.mjs'
import {scriptCode} from './scan-test-signals.mjs'

const list=x=>Array.isArray(x)?x:[]
function inspect(path,body){
 if(body.includes('\0'))throw Error('Binary source')
 const js=/\.[cm]?[jt]sx?$/.test(path)
 const text=js?scriptCode(body,/^["'][@./\w?#-]{1,512}["']$/):body
 const imports=new Set()
 for(const [,specifier] of text.matchAll(/(?:\b(?:import|from|require)\s{0,64}\(?\s{0,64}|@import\s{0,64})["']([@./\w?#-]{1,512})["']/g)){
  if(specifier.startsWith('.'))imports.add(posix.join(posix.dirname(path),specifier.split(/[?#]/,1)[0]))
  else imports.add(specifier)
 }
 return {imports,wildcard:js&&/\bexport\s*\*\s*(?:as\s+[\w$]+\s+)?from\b/.test(text),js,source:js?body:undefined,text:js?scriptCode(text,/^$/):text}
}
const symbolIn=(file,symbol)=>!symbol||new RegExp('(?<![\\w$])'+symbol.replaceAll('$','\\$')+'(?![\\w$])').test(file.text)
const has=(file,ref)=>file&&file.text.trim()&&symbolIn(file,ref.symbol)
// Resolve exports in the existing in-memory TypeScript host. Never load project
// modules or treat an import, a call or a property key as an implementation.
function declaration(file,ref,mapped,load,local){
 if(!ref.symbol)return true
 if(!file?.js)return false
 if(!file.declarations){
  const sources=new Map([[ref.path,file.source]])
  const wanted=new Set(file.imports)
  for(const path of mapped){
   if(path===ref.path||!(wanted.has(path)||[...scriptAliases(path)].some(n=>wanted.has(n))))continue
   const dependency=load(path)
   if(dependency?.js)sources.set(path,dependency.source)
  }
  const {ts,files,checker}=syntaxProgram(sources)
  const tree=files.get(ref.path),names=new Set(),exports=new Set()
  if(!tree)return false
  function defined(d){
   if(!sources.has(d.getSourceFile().fileName)||d.modifiers?.some(m=>m.kind===ts.SyntaxKind.DeclareKeyword))return false
   if(ts.isVariableDeclaration(d))return !!d.initializer
   if(ts.isFunctionDeclaration(d))return !!d.body
   return ts.isClassDeclaration(d)||ts.isInterfaceDeclaration(d)||ts.isEnumDeclaration(d)||ts.isTypeAliasDeclaration(d)
  }
  for(const node of tree.statements){
   const declarations=ts.isVariableStatement(node)?node.declarationList.declarations:[node]
   for(const d of declarations)if(d.name&&ts.isIdentifier(d.name)&&defined(d))names.add(d.name.text)
  }
  const owner=checker.getSymbolAtLocation(tree)
  if(owner)for(const entry of checker.getExportsOfModule(owner)){
   const target=entry.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(entry):entry
   if(target?.declarations?.some(defined))exports.add(entry.name)
  }
  file.declarations={names,exports}
 }
 return file.declarations.exports.has(ref.symbol)||local&&file.declarations.names.has(ref.symbol)
}
function references(file,ref,old,load){
 const stem=ref.path.replace(/\.\w+$/,'')
 if([...file.imports].some(spec=>spec.startsWith('@')&&
   posix.basename(spec.split(/[?#]/,1)[0]).replace(/\.[cm]?[jt]sx?$/,'')===posix.basename(stem)))return true
 if(!file.imports.has(ref.path)&&![...scriptAliases(ref.path)].some(name=>
   file.imports.has(name)&&(!/\.[cm]?js$/.test(name)||!load(name)))&&!file.imports.has(stem)&&!(stem.endsWith('/index')&&file.imports.has(posix.dirname(stem))))return false
 return !old||file.wildcard||symbolIn(file,ref.symbol)
}

// Read only authorized implementation paths. A match is a review hint, never deletion authority.
export function replacementReview(m,inv,{taskIds,featureIds}={}){
 const ctx=documentContext(inv),items=[],limits=new Set(),cache=new Map()
 const mapped=new Set([...Object.keys(ctx?.code||{}),...list(inv.entries).filter(r=>r.type==='code').map(r=>r.source)].filter(permittedSource))
 const counts=new Map()
 const tasks=new Set(taskIds),features=new Set(featureIds),declared=new Set()
 let read
 function load(path){
  if(cache.has(path))return cache.get(path)
  if(cache.size>=256){limits.add('Source inspection stopped after 256 files.');return}
  let result
  try{
   read??=discoveryReader(dirname(inv.root),{byteLimit:4*1024*1024})
   result=inspect(path,read(path))
  }catch(e){
   if(e.code==='MISSING')result=null
   else limits.add('A source was unavailable, linked, binary or above the read budget.')
  }
  cache.set(path,result)
  return result
 }
 for(const task of list(m.tasks)){
  if(/^cancelled$/i.test(task.status))continue
  for(const row of replacementRecords(task)){
   const {fromRef:from,toRef:to}=row
   if(from)declared.add(from.path)
   if(taskIds!==undefined?!tasks.has(task.id):features.size&&!list(task.featureIds).some(id=>features.has(id)))continue
   const tally=counts.get(task.id)||{inspected:0,remaining:0}
   counts.set(task.id,tally)
   if(items.length>=64){
    tally.remaining++
    limits.add('Review remaining replacements separately.')
    continue
   }
   const item={taskId:task.id,disposition:row.disposition,caseIds:row.caseIds,references:[]}
   items.push(item)
   tally.inspected++
   function mark(status,reason){Object.assign(item,{status,reason})}
   if(from&&to)Object.assign(item,{from:row.from,to:row.to})
   if(!row.inspectable){mark('review',row.problem);continue}
   const target=load(to.path),old=load(from.path)
   if(target===undefined||old===undefined){mark('review','Cannot inspect both source locations.');continue}
   if(!has(target,to)){mark('blocked','Replacement source or symbol not found.');continue}
   if(!declaration(target,to,mapped,load,from.path===to.path)){mark('review','Verify the replacement declaration or export.');continue}
   if(from.path===to.path&&to.symbol&&!declaration(target,to,mapped,load,false)){
    const external=[...mapped].some(path=>{
     if(path===to.path)return false
     const file=load(path)
     return !file||references(file,to,target,load)
    })
    if(external){mark('review','Verify the export used by mapped consumers.');continue}
   }
   if(row.disposition==='retain'){
    if(!has(old,from))mark('blocked','Required compatibility source or symbol not found.')
    else if(!declaration(old,from,mapped,load,from.path===to.path))mark('review','Verify the retained declaration or export.')
    else if(row.problem)mark('review',row.problem)
    else mark('ready','Compatibility path retained with a recorded reason.')
    continue
   }
   if(old&&!from.symbol){mark('blocked','Replaced file is still present.');continue}
   if(old&&symbolIn(old,from.symbol)){mark('review','The previous symbol still occurs in its source.');continue}
   let partial=false
   for(const path of new Set([to.path,...mapped])){
    if(path===from.path)continue
    const file=load(path)
    if(!file){partial=true;continue}
    if(references(file,from,old,load))item.references.push(path)
    if(item.references.length===16||cache.size>=256){partial=true;break}
   }
   if(item.references.length)mark('review','Mapped consumers may still import the old implementation.')
   else if(mapped.has(from.path)&&!from.symbol)mark('review','The old path is still mapped.')
   else if(partial)mark('review','Not all mapped sources could be checked.')
   else if(row.problem)mark('review',row.problem)
   else mark('ready','No remaining match in the inspected scope.')
  }
 }
 // An orphaned baseline path has no proven task owner. Keep it advisory and separate.
 for(const path of Object.keys(ctx?.previous?.code||{})){
  if(mapped.has(path)||declared.has(path)||!permittedSource(path))continue
  if(cache.size>=256||items.length>=96){limits.add('Unmapped candidate inventory was truncated.');break}
  if(load(path))items.push({candidate:true,taskId:null,from:path,status:'review',reason:'Previously mapped source still exists. Confirm ownership and usage.'})
 }
 if(items.length)limits.add('Mapped files and literal imports only. Check aliases, dynamic consumers and runtime behavior separately.')
 const omitted=[...counts].filter(([,v])=>v.remaining).map(([id,v])=>[id,v.remaining])
 return {items,limits:[...limits],...(counts.size?{counts:Object.fromEntries(counts)}:{}),
  ...(omitted.length?{omitted:Object.fromEntries(omitted)}:{})}
}

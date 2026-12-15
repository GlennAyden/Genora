import {posix} from 'node:path'
import {analyze} from './scan-test-signals.mjs'

// Restrict the HTML inventory only when the entire Vite input list is
// statically known. Never import a config, load its env, or open its paths.
const local=/^(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/
// Keep every inferred path relative to the checkout. A parent step is
// useful for sibling deployment directories, but cannot escape the repo.
function localPath(parent,part){
 if(!part||part.length>512||!/^(?:(?:\.{1,2}|[\w-][\w.-]*)\/)*(?:\.{1,2}|[\w-][\w.-]*)\/?$/.test(part))return
 const path=posix.join(parent,part).replace(/\/$/,'')
 if(path==='.')return ''
 if(path.length<=1024&&local.test(path))return path
}

function inputs(path,source,limits){
 if(!source||source.length>65536||!local.test(path))return
 const {code,pairs,literals,bindings}=analyze(source)
 const skip=i=>{while(/\s/.test(code[i]))i++;return i}
 const exports=[...code.matchAll(/\b(?:export\s+default|module\.exports\s*=)\s*(?:defineConfig\s*\(\s*)?/g)]
 if(exports.length!==1)return
 const declaration=exports[0]
 let start=skip(declaration.index+declaration[0].length)
 if(code[start]==='('&&pairs.has(start)&&code.startsWith('=>',skip(pairs.get(start)+1))){
  start=skip(skip(pairs.get(start)+1)+2)
  if(code[start]==='(')start=skip(start+1)
  else if(code[start]==='{'){
   const returns=[]
   for(let i=start+1;i<pairs.get(start);i++){
    if(pairs.has(i)){i=pairs.get(i);continue}
    if(code.startsWith('return',i)&&!/\w/.test(code[i-1]))returns.push(skip(i+6))
   }
   if(returns.length!==1)return
   start=returns[0]
  }
 }
 // Visit only direct object fields. Spreads, duplicate keys and computed
 // properties can change a selection or public directory at runtime.
 function object(open,end){
  const stop=pairs.get(open)
  if(code[open]!=='{'||!stop||end!==undefined&&skip(stop+1)!==end)return
  const fields=new Map()
  for(let i=skip(open+1);i<stop;){
   const match=/^([\w$]+|"\s*")\s*:\s*/.exec(code.slice(i,Math.min(stop,i+256)))
   if(!match)return
   const name=literals.get(i)??match[1]
   if(fields.has(name))return
   const from=i+match[0].length
   i=from
   for(;i<stop&&code[i]!==',';i++)if(pairs.has(i))i=pairs.get(i)
   fields.set(name,{from,end:i})
   i=skip(i+1)
  }
  return fields
 }
 const config=object(start)
 if(!config)return
 const nested=field=>field&&object(field.from,field.end)
 const build=config.has('build')?nested(config.get('build')):new Map()
 if(!build||build.has('rollupOptions')&&build.has('rolldownOptions'))return
 const optionField=build.get('rolldownOptions')||build.get('rollupOptions')
 const options=optionField?nested(optionField):new Map()
 if(!options)return
 const input=options.get('input')
 // Without an explicit base or inputs keep the ordinary HTML inventory.
 if(!input&&(!config.has('base')||build.has('lib')||build.has('ssr')||config.has('appType')))return
 const values=[]
 const compact=field=>field&&code.slice(field.from,field.end)
  .replace(/"\s*"|\x60\s*\x60/g,(_,at)=>'@'+(values.push(literals.get(field.from+at))-1)).replace(/\s/g,'')
 const value=token=>/^@\d+$/.test(token)?values[Number(token.slice(1))]:undefined
 const folder=path.slice(0,path.lastIndexOf('/')+1)
 let base
 if(config.has('base')){
  base=value(compact(config.get('base')))
  if(input&&(base==='./'||base===''))base=undefined
  else{
   if(!base||base.length>512||!/^\/(?:[\w-][\w.-]*(?:\/[\w-][\w.-]*)*\/?)?$/.test(base))return
   if(!base.endsWith('/'))base+='/'
  }
 }

 // Follow only top-level const bindings anchored at import.meta.dirname.
 // No calls, getters or arbitrary string expressions are evaluated.
 const aliases=new Map([['import.meta.dirname',folder.slice(0,-1)]])
 const resolvers=bindings.filter(x=>x.name==='resolve')
 const trusted=resolvers.length===1&&resolvers[0].original==='resolve'&&/^(?:node:)?path$/.test(resolvers[0].spec)
  && !/\b(?:const|let|var|function|class)\s+resolve\b/.test(code)
  && start===skip(declaration.index+declaration[0].length)
 function resolved(expr){
  if(!trusted)return
  if(aliases.has(expr))return aliases.get(expr)
  const match=/^resolve\((import\.meta\.dirname|[\w$]+),(@\d+),?\)$/.exec(expr)
  if(match&&aliases.get(match[1])!==undefined)return localPath(aliases.get(match[1]),value(match[2]))
 }
 if(trusted){
  const decl=/\bconst\s+([\w$]+)\s*=\s*resolve\s*\(/y
  for(let i=0;i<declaration.index;i++){
   if(pairs.has(i)){i=pairs.get(i);continue}
   if(code[i]!=='c')continue
   decl.lastIndex=i
   const match=decl.exec(code)
   if(!match)continue
   const end=pairs.get(decl.lastIndex-1)
   if(!end||end>=declaration.index||code[skip(end+1)]!==';'&&!/^\s*\n\s*(?:export|const|function|import)\b/.test(code.slice(end+1,end+129)))continue
   const expr=compact({from:code.indexOf('resolve',code.indexOf('=',i)),end:end+1})
   aliases.set(match[1],aliases.has(match[1])?undefined:resolved(expr))
  }
 }
 const directory=(field,relative)=>{
  const expr=compact(field)
  return expr.startsWith('@')?localPath(relative,value(expr)):resolved(expr)
 }
 const root=config.has('root')?directory(config.get('root'),folder):folder.slice(0,-1)
 if(root===undefined)return
 const dir=root?root+'/':''
 if(!dir.startsWith(folder))return
 const result={dir,...(base?{base}:{})}
 if(build.has('outDir')){
  const out=directory(build.get('outDir'),dir)
  if(out&&out!==root&&!dir.startsWith(out+'/'))result.outDir=out
  else limits.add('Vite output directory is uncertain. Review deployment copies.')
 }
 let publicDir='public'
 const publicValue=compact(config.get('publicDir')),copy=compact(build.get('copyPublicDir'))
 if(copy==='false'||publicValue==='false')publicDir=null
 else{
  if(copy&&copy!=='true')return
  if(publicValue){
   if(!/^@\d+$/.test(publicValue))return
   publicDir=values[Number(publicValue.slice(1))]?.replace(/^\.\//,'').replace(/\/$/,'')
   if(!publicDir||!local.test(publicDir))return
  }
 }
 const expr=compact(input)
 const mapped=/^Object\.fromEntries\(\[(@\d+(?:,@\d+)*,?)\]\.map\((?:\(([\w$]+)\)|([\w$]+))=>\[\s*([\w$]+),fileURLToPath\(newURL\((@\d+)\+([\w$]+)\+(@\d+),import\.meta\.url\)\),?\]\)\)$/.exec(expr)
 const entry=token=>{
  const literal=value(token)
  if(literal!==undefined)return literal
  const file=resolved(token)
  return file?.startsWith(dir)?file.slice(dir.length):undefined
 }
 let list
 if(!input)list=['index.html']
 else if(mapped){
  const [,names,first,second,key,prefix,variable,suffix]=mapped
  if((first||second)!==key||key!==variable||value(prefix)!=='./'||value(suffix)!=='.html')return
  list=names.replace(/,$/,'').split(',').map(token=>value(token)&&value(token)+'.html')
 }else if(expr.startsWith('{')){
  const map=nested(input)
  if(!map)return
  list=[...map.values()].map(field=>entry(compact(field)))
 }else if(expr.startsWith('resolve('))list=[entry(expr)]
 else{
  const tokens=expr.startsWith('[')&&expr.endsWith(']')?expr.slice(1,-1).replace(/,$/,''):expr
  if(!/^@\d+(?:,@\d+)*$/.test(tokens))return
  list=tokens.split(',').map(value)
 }
 if(!list.length||list.length>1024||list.some(name=>!name||!name.endsWith('.html')||!local.test(name.replace(/^\.\//,''))))return
 return {...result,entries:new Set(list.map(name=>name.replace(/^\.\//,''))),publicDir}
}

export function viteConfig(path,source,limits=new Set()){
 const config=inputs(path,source,limits)
 if(!config&&/\b(?:input|base)\s*:/.test(source))limits.add('Vite inputs are not fully static. Review HTML routes.')
 return config&&{...config,path}
}

// Only a standalone, unconditional script in a small redirect stub qualifies.
// Capture flags for query/hash forwarding, never their values.
export function htmlRedirect(body){
 if(body.length>16384)return
 // Descriptive comments may precede the redirect. Never treat commented
 // scripts, malformed nested comments or text joined across a comment as code.
 body=body.replace(/<!--(?:(?!--)[\s\S])*?-->/g,' ')
 if(/<!--|-->|<(?:base|template|noscript|iframe|textarea|style|pre|code)\b/i.test(body))return
 const blocks=body.match(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi)
 if(blocks?.length!==1)return
 const hit=/^<script\s*>\s*(?:window\.)?location\.replace\(\s*(["'])((?:\.\/|\/)?[\w.-]+(?:\/[\w.-]+)*\.html)\1(\s*\+\s*location\.search)?(\s*\+\s*location\.hash)?\s*\)\s*;?\s*<\/script\s*>$/.exec(blocks[0])
 if(!hit||!local.test(hit[2].replace(/^\.?\//,'')))return
 return {target:hit[2],preserveQuery:!!hit[3],preserveHash:!!hit[4]}
}

export function htmlPage(path,config,rule){
 let page=path
 if(config){
  if(!path.startsWith(config.dir))return
  page=path.slice(config.dir.length)
  const folder=config.publicDir&&config.publicDir+'/'
  if(folder&&page.startsWith(folder))page=page.slice(folder.length)
  else if(!config.entries.has(page))return
 }
 const base=config?.base||'/'
 const route=base+page.replace(/(^|\/)index\.html$/,config?.base?'$1':'')
 if(!rule)return {route}
 const {target,...flags}=rule
 const to=posix.join(target.startsWith('/')?'/':posix.join(base,posix.dirname(page)),target).replace(/\/index\.html$/,'')||'/'
 if(to===route)return {route}
 return {route,redirect:{from:route,to,source:path,confidence:'literal',...flags}}
}

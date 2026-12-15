import {buildSync} from 'esbuild'
import {createResolver} from './scan-dependencies.mjs'
import {analyze} from './scan-test-signals.mjs'
import {hostingConfigs} from './scan-hosting.mjs'
import {discoveryPath,discoveryReader,testCandidate} from './test-sources.mjs'

// Only walk the files the route inventory has already authorized. A Vercel
// configuration identifies a project root, not its deployed routes or verbs.
const fixture=/(?:^|\/)(?:__tests__|tests?|spec|fixtures?|e2e|__mocks__)\//i
const script=/\.(?:[cm]?js|[cm]?ts)$/i
const lineAt=(code,at)=>code.slice(0,at).split('\n').length
const verb=/^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/
const firstParam=/^\s*([a-zA-Z_$][\w$]*)(?=\s*[:,)]|\s*$)/
const declaration=/(?:export\s+)?(default\s+)?(?:async\s+)?function\s*([a-zA-Z_$][\w$]*)?\s*\(|(?:export\s+)?const\s+([a-zA-Z_$][\w$]*)\s*=\s*(?:async\s*)?\(|export\s+(default)\s+(?:async\s*)?\(/y
const forwarded=/export\s+default\s+([a-zA-Z_$][\w$]*)(\s*\(\s*(?:["\x60]\s*["\x60])?\s*\))?\s*(?:;|$)/y
const reexport=/export\s*\{\s*([\w$]+)\s+as\s+default\s*,?\s*\}\s*(?:from\s*("))?/y

// Verify syntax and runtime exports in memory only. Use original source
// offsets for proof, so neither transpilation nor aliasing shifts the lines.
function describe(path,body){
 const loader=/\.m?ts$/.test(path)?'ts':'js'
 const output=buildSync({stdin:{contents:body,loader,sourcefile:'function.'+loader},
  tsconfigRaw:{},bundle:false,format:'esm',write:false,metafile:true,logLevel:'silent'})
 const exposed=new Set(Object.values(output.metafile.outputs).flatMap(row=>row.exports))
 const parsed=analyze(body),{code,pairs,literals,bindings}=parsed
 const functions=new Map()
 let entry,cursor=0,line=1
 for(let i=0;i<code.length;i++){
  if(pairs.has(i)){i=pairs.get(i);continue}
  if(!'efc'.includes(code[i])||/[\w$.]/.test(code[i-1]||''))continue
  declaration.lastIndex=forwarded.lastIndex=reexport.lastIndex=i
  const head=declaration.exec(code)
  if(head){
   const name=head[2]||head[3]||'default',open=declaration.lastIndex-1
   const close=pairs.get(open)
   if(!close)continue
   const next=code.slice(close+1,close+197)
   const tail=(head[3]||head[4]?/^\s*(?::\s*[\w$<>, .\[\]]+)?\s*=>\s*\{/:/^\s*(?::\s*[\w$<>, .\[\]]+)?\s*\{/).exec(next)
   if(!tail)continue
   const start=close+tail[0].length,stop=pairs.get(start)
   if(!stop)continue
   for(;cursor<i;cursor++)if(code[cursor]==='\n')line++
   functions.set(name,{open,close,start,stop,line})
   if(head[1]||head[4])entry={symbol:name}
   i=stop
   continue
  }
  if(code[i]!=='e')continue
  const alias=reexport.exec(code)
  if(alias){
   const spec=alias[2]?literals.get(reexport.lastIndex-1):undefined
   if(!alias[2]||spec)entry={symbol:alias[1],spec}
   continue
  }
  const ref=forwarded.exec(code)
  if(ref){
   const literal=ref[0].search(/["\x60]/)
   if(literal<0||literals.has(i+literal))entry={symbol:ref[1],factory:!!ref[2]}
  }
 }
 return {...parsed,path,functions,entry,exposed,imports:new Map(bindings.map(b=>[b.name,b]))}
}

// Require a literal allow-list enforced by an early 405. A comparison such as
// "if (req.method === 'GET')" alone cannot establish the full contract.
function denied(mod,request,at){
 const {code,pairs,literals}=mod
 const begin=code.indexOf('(',at),end=pairs.get(begin)
 if(!end||end-at>384)return
 const verbs=[],condition=code.slice(begin+1,end)
 let cursor=begin+1
 for(const clause of condition.split('&&')){
  const hit=/^\s*([\w$]+)\s*\.\s*method\s*!==?\s*(["\x60])\s*\2\s*$/.exec(clause)
  if(!hit||hit[1]!==request)return
  const method=literals.get(cursor+clause.indexOf(hit[2]))
  if(!verb.test(method)||verbs.includes(method))return
  verbs.push(method)
  cursor+=clause.length+2
 }
 const tail=code.slice(end+1,end+512)
 const reject=/^\s*\{?\s*(?:[\w$]+\.setHeader\(\s*"\s*"\s*,\s*"\s*"\s*\)\s*;?\s*)?return[ \t]+(?:[\w$]+\.status\(\s*405\s*\)|[\w$]+\(\s*(?:[\w$]+\s*,\s*)?405\s*[,)])/.exec(tail)
 if(!reject)return
 return {methods:verbs,line:lineAt(code,at)}
}

function inspectFunction(mod,fn,factory){
 const {code,pairs}=mod
 let {open,close,start,stop}=fn
 if(factory){
  // A literal factory call is useful only if the factory directly returns
  // the request handler. Do not evaluate or publish its selector argument.
  const next=/^\s*return[ \t]+(?:async\s*)?\(/.exec(code.slice(start+1,start+192))
  if(!next)return
  open=start+next[0].length
  close=pairs.get(open)
  if(!close)return
  const tail=/^\s*=>\s*\{/.exec(code.slice(close+1,close+80))
  if(!tail)return
  start=close+tail[0].length
  stop=pairs.get(start)
  if(!stop||stop>=fn.stop||!/^\s*;?\s*$/.test(code.slice(stop+1,fn.stop)))return
 }
 const request=firstParam.exec(code.slice(open+1,close))?.[1]
 if(!request)return
 const forms=code.slice(start+1,Math.min(stop,start+8192))
 for(const name of forms.matchAll(/(?<![.\w$])([\w$]+)\s*(?:\.\s*method\s*)?=(?![=>])/g))if(name[1]===request)return
 for(let i=start+1;i<stop&&i<start+8192;i++){
  if(pairs.has(i)){i=pairs.get(i);continue}
  if(/[\w$.]/.test(code[i-1]))continue
  if(!'tir'.includes(code[i]))continue
  const sample=code.slice(i,i+192)
  if(code[i]==='t'){
   const block=/^try\s*\{/.exec(sample)
   if(block){i+=block[0].length-1;stop=pairs.get(i)}
  }else if(code[i]==='i'&&/^if\s*\(/.test(sample)){
   const guard=denied(mod,request,i)
   if(guard)return guard
   const block=pairs.get(code.indexOf('(',i))
   if(!block||/\.\s*method\b/.test(code.slice(i,block))||!/^\s*\{/.test(code.slice(block+1,block+64)))return
  }else if(code[i]==='r'&&/^return\b/.test(sample)){
   const call=/^return[ \t]+(?:await\s+)?([\w$]+)\s*\(\s*([\w$]+)\s*[,)]/.exec(sample)
   if(!call||call[2]!==request||!mod.imports.has(call[1]))return
   const end=pairs.get(i+call[0].indexOf('('))
   if(!end||!/^\s*;?\s*$/.test(code.slice(end+1,stop)))return
   // A parameter or local declaration hiding the imported name invalidates
   // this delegation. A result from a sibling callback is not the handler.
   const earlier=code.slice(fn.open,i)
   if([...earlier.matchAll(/(?<![.\w$])[\w$]+/g)].some(m=>m[0]===call[1]))return
   return {delegate:call[1]}
  }
 }
}

export function vercelEndpoints(root,inventory,{include=()=>true,product=()=>'.',limits=new Set(),hosting}={}){
 const paths=Array.from(inventory)
 const configs=hosting??hostingConfigs(root,paths,{include,limits})
 const read=discoveryReader(root),cache=new Map()
 const roots=new Map(configs.map(({dir,source})=>[dir,product(source)]))
 if(!roots.size)return []
 const eligible=path=>discoveryPath(path)&&include(path)&&!fixture.test(path)&&!testCandidate(path)
 const resolver=createResolver(root,paths,{owner:product,include:eligible})
 function load(path){
  if(cache.has(path))return cache.get(path)
  if(cache.size>=256){limits.add('Vercel function module limit reached.');return}
  let mod
  try{mod=describe(path,read(path))}
  catch{limits.add('Some Vercel modules were unavailable or exceeded parser or read limits.')}
  cache.set(path,mod)
  return mod
 }
 function follow(mod,symbol,base,spec){
  const ref=spec?{spec,original:symbol}:mod.imports.get(symbol)
  if(!ref||!/^\.{1,2}\//.test(ref.spec))return
  const hit=resolver.resolve(mod.path,ref.spec)
  if(hit.status!=='resolved'||hit.reasonCode!=='local'||!hit.path.startsWith(base)||!script.test(hit.path))return
  const target=load(hit.path)
  if(!target?.exposed.has(ref.original))return
  return {mod:target,symbol:ref.original==='default'?target.entry?.symbol:ref.original}
 }
 function contract(mod,base){
  if(!mod.entry)return
  let {symbol,spec,factory}=mod.entry,handler
  for(let depth=0;depth<5;depth++){
   if(!symbol)return
   if(spec||!mod.functions.has(symbol)){
    const next=follow(mod,symbol,base,spec)
    if(!next)return
    mod=next.mod;symbol=next.symbol;spec=undefined
   }
   const fn=mod.functions.get(symbol)
   if(!fn)return
   handler??={path:mod.path,symbol,line:fn.line,...(factory?{factory:true}:{})}
   const result=inspectFunction(mod,fn,factory)
   if(!result)return
   if(result.methods)return {handler,methods:result.methods,guard:{path:mod.path,symbol,line:result.line}}
   symbol=result.delegate;factory=false
  }
 }
 const out=[],seen=new Map()
 for(const path of paths){
  const entry=/^((?:[^/]+\/)*)api\/(.+?)\.(?:js|mjs|ts|mts)$/.exec(path)
  if(!entry||!roots.has(entry[1])||roots.get(entry[1])!==product(path)||!eligible(path)||
   entry[2].split('/').some(part=>part.startsWith('_')||part.startsWith('.')||part.endsWith('.d')))continue
  const mod=load(path)
  if(!mod?.exposed.has('default'))continue
  const route='/api/'+entry[2],key=entry[1]+'\0'+route
  if(seen.has(key)){
   const old=seen.get(key)
   old.methods=[]
   delete old.handler;delete old.guard
   limits.add('Conflicting Vercel function paths need review.')
   continue
  }
  const fact=contract(mod,entry[1])
  if(!fact)limits.add('Vercel default handlers without a verified method guard require review.')
  const item={route,source:path,confidence:'convention',methods:[],...fact}
  seen.set(key,item)
  out.push(item)
 }
 return out
}

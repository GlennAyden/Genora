import {testCandidate} from './test-sources.mjs'
import {walkSources} from './route-scan-files.mjs'
import {buildSync} from 'esbuild'

// Mask comments and quoted snippets. Never import application code or
// evaluate templates. Queries and fragments do not identify separate routes.
const lexical=/\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*(?:"|$)|'(?:\\[\s\S]|[^'\\])*(?:'|$)|\x60(?:\\[\s\S]|[^\x60\\])*(?:\x60|$)/g
function literals(code){
 return code.replace(lexical,token=>{
  if(token.startsWith('/'))return ' '
  if(/^['"](?:source|destination|permanent|redirects)['"]$/.test(token))return token.slice(1,-1)
  if(!/^['"\x60]\/(?!\/)[^\s\\'"\x60]*['"\x60]$/.test(token)||/\$\{/.test(token))return '""'
  return '"'+token.slice(1,-1).split(/[?#]/)[0]+'"'
 })
}

const api=/^\/api(?:\/|$)/i
const tidy=route=>route.replace(/\/+$/,'')||'/'
function literalPaths(source){
 const paths=[]
 for(const [,route] of source.matchAll(/\bpath\s*[:=]\s*"(\/[^"\s]*)"(?!\s*\+)/g))paths.push(route)
 const custom=[]
 for(const [,route] of source.matchAll(/(?<![\w$.])(?:path|pathname|location\.pathname)\s*===?\s*"(\/[^"\s]*)"(?!\s*\+)/g))custom.push(route)
 for(const [,route] of source.matchAll(/\bmatchPath\s*\(\s*"(\/[^"\s]*)"(?!\s*\+)/g))custom.push(route)
 return {paths,custom}
}

// Ask the bundled parser for the module's runtime ESM exports. The input
// is in memory, with no project config, bundling, import resolution or output
// files. Default handlers in pages/api do not establish an HTTP verb.
function methods(source,rel,limits,budget){
 if(!source.includes('export'))return []
 const loader=rel.match(/\.(tsx?|jsx?)$/)?.[1]||'js'
 const verbs=['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS']
 try{
  const result=buildSync({
   stdin:{contents:source,loader,sourcefile:'handler.'+loader},tsconfigRaw:{},
   bundle:false,format:'esm',write:false,metafile:true,logLevel:'silent'
  })
  const names=new Set(Object.values(result.metafile.outputs).flatMap(output=>output.exports))
  if(/\bexport\s*\*\s*from\b/.test(literals(source)))limits.add('Wildcard handler re-exports need review.')
  return verbs.filter(name=>names.has(name))
 }catch{
  budget.parseFailures++
  limits.add('Some handler exports could not be parsed. Review incomplete declarations and alias hints.')
  // Older, partial source snapshots can contain only the opening alias
  // declaration without its local binding. Keep this narrow legacy hint.
  const block=literals(source).match(/^\s*export\s*\{([^{}]+)\}\s*(?:;|$)/)?.[1]
  const aliases=block?.split(',').map(item=>item.match(/^\s*[\w$]+\s+as\s+(\w+)\s*$/)?.[1])||[]
  return verbs.filter(name=>aliases.includes(name))
 }
}

function redirectRules(code,source,add,limits){
 // Inspect only local static object literals inside redirects(), not rewrites.
 const start=code.match(/\bredirects\s*(?::\s*(?:async\s*)?(?:function\s*)?)?\(\s*\)\s*(?:=>\s*)?([\[{])/)
 if(!start)return
 const begin=start.index+start[0].length-1,stack=[]
 let found=0
 for(const token of code.slice(begin).matchAll(/"[^"]*"|[{}\[\]]/g)){
  const ch=token[0],offset=begin+token.index
  if(ch.startsWith('"'))continue
  if(ch==='{'||ch==='['){stack.push(offset);continue}
  const left=stack.pop()
  if(ch==='}'&&code[stack.at(-1)]==='['&&stack.length<=2){
   const body=code.slice(left+1,offset)
   const from=body.match(/(?:^|,)\s*source\s*:\s*"(\/[^"]*)"\s*(?=,|$)/)?.[1]
   const to=body.match(/(?:^|,)\s*destination\s*:\s*"(\/[^"]*)"\s*(?=,|$)/)?.[1]
   if(!from||!to||/[{}]|\.\.\./.test(body)){
    limits.add('Some redirect rules require manual review.')
    continue
   }
   const permanent=body.match(/(?:^|,)\s*permanent\s*:\s*(true|false)\s*(?=,|$)/)?.[1]
   add({from,to,source,confidence:'literal',...(permanent?{permanent:permanent==='true'}:{})})
   found++
  }
  if(!stack.length)break
 }
 if(!found)limits.add('No static local redirects resolved in a redirects function.')
}

export function scanRoutes(root,{onFile,priority,include,product=()=>'.'}={}){
 const identity=(route,source)=>product(source)+'\0'+route
 const routes=new Map(),pages=[],routers=new Set(),candidates=[],limits=new Set()
 const handlers=[],hints=new Map(),redirects=new Map(),declared=new Set()
 function room(){
  if(routes.size+candidates.length+pages.length+handlers.length+hints.size+redirects.size<20000)return true
  limits.add('Route inventory reached 20000 candidates.')
  return false
 }
 function add(route,source,confidence){
  route=tidy(route)
  const previous=routes.get(identity(route,source))
  if(previous&&!(previous.confidence==='convention'&&confidence==='literal'&&previous.source.endsWith('.html')))return
  if(room())routes.set(identity(route,source),{route,source,confidence})
 }
 function hint(route,source){
  route=tidy(route)
  if(!hints.has(identity(route,source))&&room())hints.set(identity(route,source),{route,source,methods:[],confidence:'low'})
 }
 function redirect(item){
  const key=JSON.stringify([item.source,item.from,item.to])
  if(!redirects.has(key)&&room())redirects.set(key,item)
 }
 const routeBudget=walkSources(root,onFile,(rel,read,budget)=>{
  const app=rel.match(/(?:^|\/)(?:app|routes)\/((?:[^/]+\/)*)((?:page|route)\.[jt]sx?|\+page\.svelte)$/)
  const page=/^((?:.*\/)?)pages\/(.+)$/.exec(rel)
  const path=app?'/'+app[1].replace(/\([^/]+\)\//g,''):page?'/'+page[2].replace(/\.[^.]+$/,'').replace(/(^|\/)index$/,''):''
  const handler=app?.[2].startsWith('route.')||page&&api.test(path)
  // "test" can be a production URL segment inside a framework route.
  // A test file, fixture or a router nested inside tests is still excluded.
  const prefix=app?rel.slice(0,app.index):page?.[1]||rel
  const production=(handler||app)&&!/(?:^|\/)test(?:\/|$)/i.test(prefix)&&!testCandidate(rel.split('/').at(-1))
  if(/(?:^|\/)(?:__tests__|tests|spec|fixtures?|e2e)\//i.test(rel)||
     !production&&(testCandidate(rel)||/(?:^|\/)test\//i.test(rel)))return
  if(handler){
   if(room()){
    const route=tidy(path)
    handlers.push({route,source:rel,methods:methods(read(),rel,limits,budget),confidence:'convention'})
    declared.add(identity(route,rel))
   }
   return
  }
  const code=literals(read())
  if(/(?:^|\/)next\.config\.[cm]?[jt]s$/.test(rel)){
   redirectRules(code,rel,redirect,limits)
   return
  }
  if(app&&api.test(path))hint(tidy(path),rel)
  else if(app)add(path,rel,'convention')
  else if(page&&room())pages.push({dir:page[1],route:path,source:rel})
  if(rel.endsWith('.html'))add('/'+rel.replace(/index.html$/,''),rel,'convention')
  const {paths,custom}=literalPaths(code)
  // A cookie path, an observer script or a request comparison is not
  // enough to infer a screen. Keep uncertain literals in the review list.
  const ui=/\.(?:[jt]sx|svelte|vue|html)$/i.test(rel)||/(?:^|\/)(?:[a-z]*app|routes?|router|navigation|links)\.[cm]?[jt]s$/i.test(rel)||
   /\b(?:createBrowserRouter|createRouter|useRoutes|routes\s*[:=])/.test(code)
  for(const route of [...paths,...custom]){
   if(api.test(route)||/^\/(?:backend-api|rest)(?:\/|$)/i.test(route))hint(route,rel)
   else if(ui)add(route,rel,'literal')
   else if(room())candidates.push({route:tidy(route),source:rel,confidence:'low'})
  }
  if(ui&&custom.some(x=>!api.test(x))&&/\.[cm]?[jt]sx?$/.test(rel))
   routers.add(rel.slice(0,rel.lastIndexOf('/')+1).replace(/(?<![^/])(?:routes?|router)\/$/,''))
 },limits,{priority,include})
 // A component next to a custom router is a hint only. Keep independent
 // file-based apps in the same tree.
 const deferred=pages.splice(0)
 for(const {dir,route,source} of deferred){
  if(!routers.has(dir))add(route,source,'convention')
  else if(!routes.has(identity(route,source)))candidates.push({route,source,confidence:'low'})
 }
 const endpoints=handlers.concat([...hints.values()].filter(item=>!declared.has(identity(item.route,item.source))))
 routeBudget.partial=limits.size>0
 return {routeEvidence:[...routes.values()],candidates:candidates.filter(c=>!routes.has(identity(c.route,c.source))&&!declared.has(identity(c.route,c.source))),endpoints,redirects:[...redirects.values()],limits:[...limits],routeBudget}
}

import {readFileSync,readdirSync} from 'node:fs'
import {join,relative} from 'node:path'

// Keep literal URL strings, discard comments and quoted snippets. Never import
// application code, evaluate templates or turn a startsWith guard into a route.
const lexical=/\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|\x60(?:\\.|[^\x60\\])*\x60/g
function literalPaths(code){
 const source=code.replace(lexical,s=>s.startsWith('/')?' ':/^["']\/(?!\/)[^\s\\"']*["']$/.test(s)?s:'""')
 const paths=[]
 for(const [,route] of source.matchAll(/\bpath\s*[:=]\s*['"](\/[^'"\s]*)['"](?!\s*\+)/g))paths.push(route)
 const custom=[]
 for(const [,route] of source.matchAll(/(?<![\w$.])(?:path|pathname|location\.pathname)\s*===?\s*['"](\/[^'"\s]*)['"](?!\s*\+)/g))custom.push(route)
 for(const [,route] of source.matchAll(/\bmatchPath\s*\(\s*['"](\/[^'"\s]*)['"]\s*,/g))custom.push(route)
 return {paths,custom}
}

export function scanRoutes(root){
 const routes=new Map(),pages=[],routers=new Set(),candidates=[]
 function add(route,source,confidence){
  route=route.replace(/\/+$/,'')||'/'
  const previous=routes.get(route)
  if(!previous||previous.confidence==='convention'&&confidence==='literal')routes.set(route,{route,source,confidence})
 }
 function walk(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const name=entry.name
   if(name.startsWith('.')||entry.isSymbolicLink()||['node_modules','build','coverage','dist','vendor'].includes(name))continue
   const file=join(dir,name)
   if(entry.isDirectory()){walk(file);continue}
   if(!entry.isFile()||!/\.(jsx?|tsx?|vue|svelte|html)$/.test(name))continue
   const rel=relative(root,file).replaceAll('\\','/')
   const match=rel.match(/(?:^|\/)(?:app|routes)\/((?:[^/]+\/)*)(?:page\.[jt]sx?|\+page\.svelte)$/)
   if(match)add('/'+match[1].replace(/\([^/]+\)\//g,''),rel,'convention')
   const page=/^((?:.*\/)?)pages\/(?!api\/)(.+)$/.exec(rel)
   if(page)pages.push({dir:page[1],route:'/'+page[2].replace(/\.[^.]+$/,'').replace(/(^|\/)index$/,''),source:rel})
   if(name.endsWith('.html'))add('/'+rel.replace(/index.html$/,''),rel,'convention')
   const {paths,custom}=literalPaths(readFileSync(file,'utf8'))
   for(const route of paths)add(route,rel,'literal')
   if(custom.length&&/\.[jt]sx?$/.test(name)){
    routers.add(rel.slice(0,-name.length).replace(/(?<![^/])(?:routes?|router)\/$/,''))
    for(const route of custom)add(route,rel,'literal')
   }
  }
 }
 walk(root)
 // Wait until all routers are known. A component filename next to a custom
 // router is a hint only. Keep independent file-based apps in the same tree.
 for(const {dir,route,source} of pages){
  if(!routers.has(dir))add(route,source,'convention')
  else if(!routes.has(route))candidates.push({route,source,confidence:'low'})
 }
 return {routeEvidence:[...routes.values()],candidates}
}

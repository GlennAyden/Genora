import {createHash} from 'node:crypto'
import {readdirSync,readFileSync,realpathSync} from 'node:fs'
import {join} from 'node:path'
import {performance} from 'node:perf_hooks'
import {discoveryPath,discoveryReader,sourceFile} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {cacheStore} from './scan-cache-store.mjs'
import {syntaxSnapshot,syntaxDiff} from './syntax-analysis.mjs'
import {impactDelta} from './scan-invalidation.mjs'
import {tokens} from './context-lib.mjs'
const sha=x=>createHash('sha256').update(x).digest('hex')
let version
function engine(){
 if(version)return version
 const hash=createHash('sha256')
 for(const file of readdirSync(import.meta.dirname).filter(n=>n.endsWith('.mjs')||n==='schema.json').sort()){
  hash.update(file).update(readFileSync(join(import.meta.dirname,file)))
 }
 return version=hash.digest('hex')
}
const eligible=p=>sourceAllowed(p,'checkpoint')&&discoveryPath(p)
const cfg=/(?:^|\/)(?:package(?:-lock)?\.json|(?:ts|js)config[^/]*\.json|vercel\.json|[^/]+\.config\.[^/]+|[^/]+\.(?:csproj|fsproj|vcxproj|sln|gradle|gradle\.kts)|Cargo\.toml|go\.mod|pyproject\.toml|pom\.xml|Gemfile|Podfile|CMakeLists\.txt|pubspec\.yaml)$/i
const scopeKey=o=>sha(JSON.stringify([o.products||[],o.scopeManifest?.digest||'',o.prefix||'SCR-',o.deep||[],o.model?.id||'']))
export function forgetScan(root,options={},storage){
 return cacheStore(realpathSync(root),scopeKey(options),storage).clear()
}

// This cache accelerates parsing only. Always walk the permitted inventory,
// replay resolution and rebuild ownership, decisions, evidence and links.
export function scanSession(root,options={},storage){
 const start=performance.now(),rss=process.memoryUsage().rss
 const store=cacheStore(realpathSync(root),scopeKey(options),storage)
 const saved=store.load(),prior=saved.value
 let state=saved.state,previous,available=true,signature,db,dbKey
 const current={hashes:Object.create(null),edges:[]}
 const modules=new Map(),limits=new Set()
 let pending
 let reused=0,parsed=0,bytes=0,sqlReused=false
 const invalidate=reason=>{available=false;previous=null;state='incomplete';limits.add(reason)}
 function begin(files,inventory){
  const read=discoveryReader(root,{bytes:true,byteLimit:32*1024*1024})
  if(files.length>10000){invalidate('Inventory exceeds incremental budget.');return}
  for(const path of files){
   if(!eligible(path)||!sourceFile(path)&&!cfg.test(path)&&!/\.(?:html?|vue|svelte|css|prisma|json|ya?ml|toml|graphql|gql|md|h|hpp|cxx|fsi|fsx|xml|sh|ps1)$/i.test(path))continue
   try{
    const data=read(path)
    bytes+=data.length
    current.hashes[path]=sha(data)
   }catch{invalidate('File inaccessible or hashing budget exceeded. Full scan limits apply.');break}
  }
  if(!available)return
  signature=sha(JSON.stringify([engine(),inventory.slice().sort(),Object.entries(current.hashes).filter(([p])=>cfg.test(p)).sort()]))
  dbKey=sha(JSON.stringify(Object.entries(current.hashes).filter(([p])=>/\.(?:sql|prisma)$/i.test(p)).sort()))
  if(state!=='ready')return
  if(!prior||typeof prior.hashes!=='object'||!(prior.modules instanceof Map)||!Array.isArray(prior.edges)){
   state='invalid';return
  }
  if(prior.signature!==signature){state='scope changed';return}
  previous=prior
 }
 function wrap(resolver){
  const links=new Map()
  return {...resolver,resolve(from,name,detail){
   const target=resolver.resolve(from,name,detail)
   if(target?.status==='resolved'&&current.hashes[from]&&current.hashes[target.path]){
    const key=from+'\0'+target.path
    if(links.size>=100000)invalidate('Dependency limit reached.')
    else if(!links.has(key)){links.set(key,true);current.edges.push([from,target.path])}
   }
   return target
  }}
 }
 function facts(path,body,resolver,registered,parse){
  const digest=sha(body)
  const key=sha(JSON.stringify([digest,registered?.hash,registered?.ranges?[...registered.ranges]:[]]))
  const existing=previous?.modules.get(path)
  if(existing?.key===key&&existing.resolutions.every(([name,line,answer])=>JSON.stringify(resolver.resolve(path,name,{line}))===answer)){
   reused++;modules.set(path,existing)
   return structuredClone(existing.facts)
  }
  parsed++
  const resolutions=[]
  const facts=parse(path,body,{resolve(from,name,detail){
   const answer=resolver.resolve(from,name,detail)
   resolutions.push([name,detail?.line,JSON.stringify(answer)])
   return answer
  }},registered)
  if(available&&current.hashes[path]){
   try{modules.set(path,{key,resolutions,facts:structuredClone(facts)})}
   catch{limits.add('Some modules cannot be reused.')}
  }
  return facts
 }
 function database(discover){
  if(previous?.dbKey===dbKey&&previous?.db){
   sqlReused=true
   return db=structuredClone(previous.db)
  }
  return db=discover()
 }
 function finish(scan){
  const baseline=available&&state!=='invalid'&&prior?.signature&&prior?.hashes&&prior?.edges?prior:null
  const impact=impactDelta({previous:baseline,current,scan})
  if(!baseline)limits.add('No comparable baseline. Establish coverage with a full review.')
  if(scan.routeBudget?.partial||scan.dependencies?.truncated||scan.callGraph?.limits?.length)invalidate('Source discovery was incomplete. Do not narrow validation.')
  const syntax=syntaxDiff(baseline?.syntax,scan.syntax)
  if(available)pending={...current,signature,modules,dbKey,db,syntax:syntaxSnapshot(scan.syntax)}
  const stored=!available?false:options.deferCache?null:commit()
  if(stored===false)limits.add('No reusable baseline saved.')
  const summary=JSON.stringify(impact)
  return {mode:previous?'incremental':'full',reason:state,stored,impact,syntax,
   scope:'Selected sources only. File inventory, hashes and relationship checks are rebuilt. No test execution.',
   metrics:{syntaxFilesInspected:scan.syntax?.coverage.inspected||0,files:Object.keys(current.hashes).length,bytesHashed:bytes,modulesParsed:parsed,modulesReused:reused,
    databaseReused:sqlReused,elapsedMs:Math.round((performance.now()-start)*100)/100,
    rssBefore:rss,rssAfter:process.memoryUsage().rss,
    impactBytes:Buffer.byteLength(summary),impactTokens:summary.length<=256000?tokens(summary):null},
   limits:[...limits,...impact.limits]}
 }
 function commit(){
  if(!pending)return false
  const data=pending
  pending=undefined
  return store.save(data)
 }
 return {begin,wrap,facts,database,finish,commit}
}

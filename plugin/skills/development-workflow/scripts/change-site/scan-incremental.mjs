import {walkSources} from './route-scan-files.mjs'
import {grammarFiles} from './grammar-inventory.mjs'
import {createHash} from 'node:crypto'
import {readdirSync,readFileSync,realpathSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {performance} from 'node:perf_hooks'
import {discoveryPath,discoveryReader,sourceFile} from './test-sources.mjs'
import {sourceParity} from './source-parity.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {cacheStore} from './scan-cache-store.mjs'
import {syntaxSnapshot,syntaxDiff} from './syntax-analysis.mjs'
import {impactDelta} from './scan-invalidation.mjs'
import {tokens} from './context-lib.mjs'
const sha=x=>createHash('sha256').update(x).digest('hex')
// Node holds imported scanner modules for the life of this process. Reuse
// that immutable code fingerprint, never a project's evidence. Runtime files
// loaded on demand by the worker still need a fresh identity check each pass.
const activeEngine={files:new Map()}
export function scanEngineDigest(dir=import.meta.dirname,resolve=name=>new URL(import.meta.resolve(name)),
 memo=dir===import.meta.dirname?activeEngine:{files:new Map()}){
 if(!memo.code){
  const hash=createHash('sha256')
  for(const file of readdirSync(dir).filter(n=>n.endsWith('.mjs')&&!/\.(test|browser)\.mjs$/.test(n)).sort())
   hash.update(file).update(readFileSync(join(dir,file)))
  memo.code=hash.digest('hex')
 }
 const hash=createHash('sha256').update(memo.code)
 function include(name,path){
  hash.update(name)
  try{
   const st=statSync(path,{bigint:true})
   const key=[path,st.dev,st.ino,st.size,st.ctimeNs,st.mtimeNs].join('/')
   let row=memo.files.get(name)
   if(!row||row.key!==key){
    row={key,digest:sha(readFileSync(path))}
    memo.files.set(name,row)
   }
   hash.update(row.digest)
  }catch{
   memo.files.delete(name)
   hash.update('unavailable')
  }
 }
 for(const file of ['schema.json','package-lock.json','scanner-distribution.json',...grammarFiles])
  include(file,join(dir,file))
 for(const name of ['web-tree-sitter','web-tree-sitter/tree-sitter.wasm','typescript']){
  let path
  try{path=resolve(name)}catch{}
  include(name,path)
 }
 return hash.digest('hex')
}
const eligible=p=>sourceAllowed(p,'checkpoint')&&discoveryPath(p)
const cfg=/(?:^|\/)(?:package(?:-lock)?\.json|(?:ts|js)config[^/]*\.json|vercel\.json|[^/]+\.config\.[^/]+|[^/]+\.(?:csproj|fsproj|vcxproj|sln|gradle|gradle\.kts)|Cargo\.toml|go\.mod|pyproject\.toml|pom\.xml|Gemfile|Podfile|CMakeLists\.txt|pubspec\.yaml)$/i
export const hashableSource=path=>eligible(path)&&(sourceFile(path)||cfg.test(path)||/\.(?:html?|vue|svelte|css|prisma|json|ya?ml|toml|graphql|gql|md|h|hpp|cxx|fsi|fsx|xml|sh|ps1)$/i.test(path))
export function scanHashPaths(files,inventory,opts,priority=[]){
 const selected=new Set(files),recorded=new Set(priority)
 for(const item of sourceParity(undefined,files,opts.model).items)if(item.path)recorded.add(item.path)
 if(!opts.products?.length&&files.some(p=>p.endsWith('.html'))&&inventory.includes('vercel.json'))selected.add('vercel.json')
 return [...selected].filter(p=>hashableSource(p)||recorded.has(p)&&eligible(p)).sort()
}
export const scopeKey=o=>sha(JSON.stringify([o.products||[],o.scopeManifest?.digest||'',o.prefix||'SCR-',o.deep||[],o.model?.id||'']))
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
 const current={format:1,hashes:Object.create(null),edges:[]}
 const modules=new Map(),limits=new Set()
 let snapshotFiles,report,pending,languagePass,languageReused=0
 let reused=0,parsed=0,bytes=0,sqlReused=false
 const invalidate=reason=>{available=false;previous=null;state='incomplete';limits.add(reason)}
 function begin(files,inventory,priority=[]){
  snapshotFiles=sha(JSON.stringify(inventory.slice().sort()))
  const read=discoveryReader(root,{bytes:true,byteLimit:32*1024*1024})
  if(files.length>10000){invalidate('Inventory exceeds incremental budget.');return}
  for(const path of scanHashPaths(files,inventory,options,priority)){
   try{
    const data=read(path)
    bytes+=data.length
    current.hashes[path]=sha(data)
   }catch{invalidate('File inaccessible or hashing budget exceeded. Full scan limits apply.');break}
  }
  if(!available)return
  current.engine=scanEngineDigest()
  current.policy=sha(JSON.stringify([scopeKey(options),options.model,options.caseInfo]))
  current.config=sha(JSON.stringify(Object.entries(current.hashes).filter(([p])=>cfg.test(p))))
  signature=sha(JSON.stringify([current.engine,current.policy,current.config,inventory.slice().sort(),files.slice().sort()]))
  dbKey=sha(JSON.stringify(Object.entries(current.hashes).filter(([p])=>/\.(?:sql|prisma)$/i.test(p)).sort()))
  if(state!=='ready')return
  if(prior?.format!==1){state='incompatible baseline';return}
  if(!prior.hashes||typeof prior.hashes!=='object'||Array.isArray(prior.hashes)||!(prior.modules instanceof Map)||
     !Array.isArray(prior.edges)||prior.edges.length>100000||!prior.edges.every(e=>Array.isArray(e)&&e.length===2&&e.every(p=>Object.hasOwn(prior.hashes,p)))||
     !Object.entries(prior.hashes).every(([key,value])=>eligible(key)&&typeof value==='string'&&/^[a-f0-9]{64}$/.test(value))||
     ![...prior.modules.values()].every(r=>r?.facts&&Array.isArray(r.resolutions)&&r.resolutions.every(x=>Array.isArray(x)&&x.length===3))){
   state='invalid';return
  }
  if(prior.engine!==current.engine){state='engine changed';return}
  if(prior.policy!==current.policy){state='policy changed';return}
  if(prior.config!==current.config){state='configuration changed';return}
  if(prior.signature!==signature){state='scope changed';return}
  const filesNow=Object.keys(current.hashes)
  const edits=filesNow.filter(path=>prior.hashes[path]!==current.hashes[path]).length
  if(edits>=16&&edits*2>=filesNow.length){state='broad change';return}
  previous=prior
 }
 const links=new Set()
 function dependency(from,to){
  if(!from||!to||from===to||!current.hashes[from]||!current.hashes[to])return
  const key=from+'\0'+to
  if(links.has(key))return
  if(links.size>=100000){invalidate('Dependency limit reached.');return}
  links.add(key)
  current.edges.push([from,to])
 }
 function wrap(resolver){
  return {...resolver,resolve(from,name,detail){
   const target=resolver.resolve(from,name,detail)
   if(target?.status==='resolved')dependency(from,target.path)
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
 function languages(files,owners,parse){
  const key=sha(JSON.stringify([...files].map(([path,text])=>[path,owners.get(path),sha(text)])))
  if(previous?.languagePass?.key===key){
   languagePass=previous.languagePass
   languageReused=files.size
   return structuredClone(languagePass.result)
  }
  const result=parse(files,owners)
  if(result.parsed.length===files.size&&!result.limits.length)languagePass={key,result:structuredClone(result)}
  return result
 }
 function finish(scan){
  // Keep the previous and current file projections available to impactDelta
  // even when a symbol, declaration or storage access no longer exists.
  // Configuration can change the meaning of an unchanged caller. Retain
  // the nearest and enclosing configuration owners for both inventories.
  const configDirs=new Map()
  const files=Object.keys(current.hashes)
  for(const file of files)if(cfg.test(file)){
   const dir=file.slice(0,file.lastIndexOf('/')+1)
   if(!configDirs.has(dir))configDirs.set(dir,[])
   configDirs.get(dir).push(file)
  }
  for(const file of files){
   if(cfg.test(file))continue
   for(let path=file;available;){
    const dir=path.slice(0,path.lastIndexOf('/')+1)
    for(const config of configDirs.get(dir)||[])dependency(file,config)
    if(!dir)break
    path=dir.slice(0,-1)
   }
  }
  const paths=new Map((scan.syntax?.symbols||[]).map(n=>[n.id,n.path]))
  for(const n of scan.flow?.nodes||[])if(n.source&&!paths.has(n.id))
   paths.set(n.id,n.source.split('#')[0].replace(/:\d+(?::\d+)?$/,''))
  for(const edges of [scan.syntax?.imports,scan.syntax?.calls,scan.flow?.edges])for(const e of edges||[]){
   if(!e.to||e.directed===false||e.confidence==='unmapped'||e.kind==='documented')continue
   dependency(paths.get(e.from),paths.get(e.to))
  }
  if(scan.syntax?.limits?.some(l=>/parser unavailable|traversal could not|unavailable or exceeded/.test(l)))invalidate('Source or parser unavailable. Previous baseline preserved.')
  const baseline=available&&['ready','configuration changed','scope changed','broad change'].includes(state)&&prior?.signature?prior:null
  const impact=impactDelta({previous:baseline,current,scan})
  if(!baseline)limits.add('No comparable baseline. Establish coverage with a full review.')
  if(scan.routeBudget?.partial||scan.dependencies?.truncated||scan.callGraph?.limits?.length)invalidate('Source discovery was incomplete. Do not narrow validation.')
  const syntax=syntaxDiff(baseline?.syntax,scan.syntax)
  if(available)pending={...current,signature,modules,dbKey,db,languagePass,syntax:syntaxSnapshot(scan.syntax)}
  const stored=!available?false:options.deferCache?null:commit()
  if(stored===false)limits.add('No reusable baseline saved.')
  if(!previous)limits.add('Full scan · '+state+'. Recheck coverage before narrowing tests.')
  const summary=JSON.stringify(impact)
  report={mode:previous?'incremental':'full',reason:state,stored,impact,syntax,
   scope:'Selected sources only. File inventory, hashes and relationship checks are rebuilt. No test execution.',
   metrics:{languageReused,syntaxFilesInspected:scan.syntax?.coverage.inspected||0,files:Object.keys(current.hashes).length,bytesHashed:bytes,modulesParsed:parsed,modulesReused:reused,
    databaseReused:sqlReused,elapsedMs:Math.round((performance.now()-start)*100)/100,
    rssBefore:rss,rssAfter:process.memoryUsage().rss,
    impactBytes:Buffer.byteLength(summary),impactTokens:summary.length<=256000?tokens(summary):null},
   limits:[...limits,...impact.limits]}
  if(state==='source changed')report.retryRequired=true
  return report
 }
 function verify(){
  if(!pending)return state!=='source changed'
  try{
   const inventory=[],warnings=new Set()
   walkSources(root,p=>inventory.push(p),()=>{},warnings,{include:()=>false})
   const reread=discoveryReader(root,{bytes:true,byteLimit:32*1024*1024})
   if(!warnings.size&&snapshotFiles===sha(JSON.stringify(inventory.sort()))&&
     Object.entries(pending.hashes).every(([path,digest])=>sha(reread(path))===digest))return true
  }catch{/* Unreadable source cannot establish equivalence. */}
  const reason='Sources changed during scanning. Retry a full scan on stable input.'
  state='source changed'
  pending=undefined
  limits.add(reason)
  if(report){
   report.reason=state;report.stored=false;report.retryRequired=true
   report.limits.push(reason)
  }
  return false
 }
 function commit(){
  if(!pending||!verify())return false
  const data=pending
  pending=undefined
  return store.save(data)
 }
 return {begin,wrap,facts,database,languages,finish,verify,commit}
}

import {readFileSync,statSync,lstatSync,realpathSync} from 'node:fs'
import {resolve} from 'node:path'
import {sourceAllowed} from './source-policy.mjs'
import {languageImports} from './language-imports.mjs'
import {posix} from 'node:path'
import {buildSync} from 'esbuild'
import {platformMapping} from './platform-profiles.mjs'

// Read only files that the project explicitly maps. Never resolve user packages or execute them.
function imports(file,path){
 const ext=posix.extname(path).slice(1)
 const loader=({mjs:'js',cjs:'js',mts:'ts',cts:'ts',js:'js',jsx:'jsx',ts:'ts',tsx:'tsx'})[ext]
 if(typeof loader!=='string')return {reason:'Bahasa atau format belum didukung · '+(ext||'tanpa ekstensi')}
 if(statSync(file).size>1024*1024)return {reason:'Ukuran di atas 1 MiB'}
 const result=buildSync({stdin:{contents:readFileSync(file,'utf8'),loader},bundle:true,external:['*'],
  write:false,metafile:true,logLevel:'silent',platform:'neutral',tsconfigRaw:{}})
 return {deps:Object.values(result.metafile.inputs)[0].imports.map(i=>i.path)}
}

export function scriptAliases(path){
 const stem=path.replace(/\.[cm]?[jt]sx?$/i,'')
 if(stem===path)return []
 const extension=({'.ts':'.js','.tsx':'.js','.mts':'.mjs','.cts':'.cjs'})[posix.extname(path)]||''
 return new Set([stem,stem.replace(/\/index$/,''),stem+extension])
}

// Resolve against declared paths only. An ambiguous stem is a gap, never a guessed import.
export function dependencyIndex(files){
 const exact=new Set(files.map(f=>f.path)),aliases=new Map()
 for(const path of exact){
  for(const name of scriptAliases(path)){
   if(!aliases.has(name))aliases.set(name,new Set())
   aliases.get(name).add(path)
  }
 }
 const dependencies=[],gaps=new Set(),seen=new Set()
 function lookup(key){
  if(exact.has(key))return {status:'resolved',path:key}
  const options=aliases.get(key)
  if(options?.size===1)return {status:'resolved',path:options.values().next().value}
  return {status:options?'ambiguous':'missing'}
 }
 function collect(from,deps){
  if(seen.has(from))return
  seen.add(from)
  const matches=new Set()
  if(!deps)gaps.add(from)
  for(const spec of deps||[]){
   if(!spec.startsWith('.'))continue
   const key=posix.normalize(posix.join(posix.dirname(from),spec)).replace(/\/$/,'')
   const {path:to}=lookup(key)
   if(to)matches.add(to)
   else gaps.add(from)
  }
  for(const to of matches)dependencies.push({from,to})
 }
 return {dependencies,gaps,collect,seen,lookup}
}

function profile(m,defaults){
 const config=m.codeLayout||{},custom=config.roots||{}
 const keys=new Set(m.capabilities)
 if([...keys].some(k=>!['docs','static','database'].includes(k)))keys.add('shared').add('config')
 if(keys.size)keys.add('tests')
 const roots=Object.fromEntries([...keys].map(k=>[k,custom[k]??defaults[k]]))
 if(Object.keys(custom).length&&!config.reason?.trim())throw Error('codeLayout.roots memerlukan reason')
 for(const k in custom)if(!keys.has(k))throw Error('Peran direktori tidak aktif '+k)
 const locations=new Set()
 for(const path of Object.values(roots)){
  const key=path.toLowerCase()
  if(locations.has(key))throw Error('Akar direktori ganda '+path)
  locations.add(key)
 }
 return roots
}
function routes(m,report){
 const seen=new Map()
 function route(owner,scope,raw){
  if(!raw)return
  const path=raw.trim().replace(/\/+$/,'').replace(/\/(:[\w-]+|\{[^/]+\}|\[[^/]+\])(?=\/|$)/g,'/:param')||'/'
  const key=scope+' '+path
  if(seen.has(key))report('route',owner,'Periksa konflik dengan '+seen.get(key)+' · '+key)
  else seen.set(key,owner)
 }
 for(const s of m.screens)route(s.id,m.targets?.length&&s.platformId?'UI '+s.platformId:'UI',s.route)
 for(const op of m.endpoints||[])if(op.kind==='api'&&op.method)
  route(op.id,(op.serviceId||'API')+' '+op.method.trim().toUpperCase(),op.path)
}

export function forbiddenDirection(area,destination,path,to,owned=false){
 return (area==='shared'&&!['shared','config'].includes(destination)&&!owned)||
  (['web','mobile','static','platform'].includes(area)&&['api','database','job','data'].includes(destination))||
  (['api','job','data'].includes(area)&&['web','mobile','platform'].includes(destination))||
  destination==='tests'||(/\/domain\//.test(path)&&/\/(ui|adapters|infrastructure)\//.test(to))
}

export function inspectArchitecture(m,inv,base,files){
 const roots=profile(m,inv.rules.codeRoots)
 const mapping=platformMapping(m,files,roots)
 const sorted=Object.entries(roots).sort((a,b)=>b[1].length-a[1].length)
 const entries=[],issues=[],edges=new Map(),seen=new Set()
 const report=(kind,targetId,message)=>{
  const key=JSON.stringify([kind,targetId,message])
  if(!seen.has(key)){issues.push({kind,targetId,message});seen.add(key)}
 }
 const locate=path=>{
  const match=sorted.find(([,dir])=>path===dir||path.startsWith(dir+'/'))
  const owners=mapping.owners(path)
  if(owners.length&&(!match||owners[0].root.length>match[1].length)){
   const platform=owners[0].platform
   const area=platform==='web'||platform==='cli'?platform:['android','ios'].includes(platform)?'mobile':'platform'
   return {area,owners}
  }
  if(!match)return {owners}
  const [area,dir]=match,parts=path.slice(dir.length+1).split('/')
  return {area,owners,module:parts.length>1?parts[0]:null,internal:parts.length>2||!/^index(?:\.[^.]+)?$/.test(parts.at(-1))}
 }
 routes(m,report)
 for(const op of m.endpoints||[])if(op.state==='Verified'&&!op.source&&!inv.nodes.get(op.serviceId)?.item.source&&!files.some(x=>x.targetId===op.id||x.targetId===op.serviceId))
  report('mapping',op.id,'Tautkan implementasi yang sudah diverifikasi')
 if(!m.capabilities.length)report('profile',m.id,'Kemampuan proyek belum ditentukan')
 const scanned=new Set(),skipped=new Set(),unresolved=new Set(),styles=new Set()
 // A colocated web stylesheet is a resource. Never exempt modules, absent
 // files, symlinks, non-web callers or paths owned by another code area.
 function localStyle(path){
  if(!/\.css$/i.test(path)||!sourceAllowed(path,'checkpoint')||path.includes(':')||path.includes('\\'))return false
  try{
   const file=resolve(realpathSync.native(base),path)
   const stat=lstatSync(file)
   return stat.isFile()&&stat.nlink===1&&realpathSync.native(file)===file
  }catch{return false}
 }
 const analyzed=new Map(),index=dependencyIndex(files)
 const languages=languageImports(files,base,imports)
 for(const {targetId,path,found,test,platformId} of files){
  const {area,module,owners}=locate(path)
  const ids=platformId?[platformId]:owners.map(x=>x.id)
  const record=(reason,other)=>mapping.record(ids,path,reason,other)
  const colocated=/(?:^|\/)(?:__tests__|tests?|spec)\/|(?:\.test|\.spec|_test)\.[^/]+$|\/test_[^/]+$/.test(path)
  entries.push({targetId,path,area,found,...(platformId?{platformId}:{})})
  if(!found){report('missing',targetId,'Berkas belum ditemukan · '+path);record('missing');continue}
  if(!area&&!(test&&colocated))report('layout',targetId,'Di luar profil direktori · '+path)
  if(test&&area!=='tests'&&!colocated)report('test-path',targetId,'Periksa lokasi tes · '+path)
  if(test||area==='tests'||colocated){
   // Read imports of mapped tests for impact only. Keep the structural audit unchanged.
   if(!index.seen.has(path)){
    let deps
    try{deps=languages.inspect(path).deps}catch{/* Mark parse gaps in the impact report. */}
    index.collect(path,deps)
   }
   record('Berkas tes')
   continue
  }
  if(platformId&&!owners.some(x=>x.id===platformId)&&area!=='shared'&&area!=='config'){
   if(area)report('target-root',targetId,'Di luar akar '+platformId+' · '+path)
   record('Di luar akar target')
   continue
  }
  if(!area)continue
  if(analyzed.has(path)){
   const {reason,other}=analyzed.get(path)
   record(reason,other)
   continue
  }
  let result
  try{result=languages.inspect(path)}catch{
   result={reason:'Tidak dapat membaca impor'}
   report('parse',targetId,result.reason+' · '+path)
  }
  const {deps,reason}=result
  index.collect(path,deps)
  const other=deps?.filter(x=>!x.startsWith('.'))
  analyzed.set(path,{reason,other})
  record(reason,other)
  if(!deps){skipped.add(path);continue}
  scanned.add(path)
  for(const spec of deps){
   if(!spec.startsWith('.')){unresolved.add(spec);continue}
   const to=posix.normalize(posix.join(posix.dirname(path),spec))
   const dest=locate(to)
   if(!dest.area&&['web','static'].includes(area)&&localStyle(to)){
    styles.add(to)
    continue
   }
   if(!dest.area){report('boundary',targetId,'Impor di luar profil · '+path+' → '+spec);continue}
   if(!mapping.allows(owners,dest.owners,to))
    report('platform-boundary',targetId,'Gunakan kontrak publik target · '+path+' → '+spec)
   else if(forbiddenDirection(area,dest.area,path,to,!!dest.owners.length))
    report('boundary',targetId,'Periksa arah dependensi · '+path+' → '+spec)
   if(area===dest.area&&module&&dest.module&&module!==dest.module&&['web','mobile','api','job','library','cli','data'].includes(area)){
    if(dest.internal)report('private',targetId,'Gunakan ekspor publik · '+path+' → '+spec)
    const a=area+'/'+module,b=area+'/'+dest.module
    if(!edges.has(a))edges.set(a,new Set())
    edges.get(a).add(b)
   }
  }
 }
 const visited=new Set(),stack=[]
 function visit(k){
  if(stack.includes(k)){report('cycle',m.id,'Siklus modul · '+[...stack.slice(stack.indexOf(k)),k].join(' → '));return}
  if(visited.has(k))return
  visited.add(k);stack.push(k)
  for(const to of edges.get(k)||[])visit(to)
  stack.pop()
 }
 for(const k of edges.keys())visit(k)
 return {version:m.architectureVersion,roots,reason:m.codeLayout?.reason,entries,issues,
  ...(mapping.profiles.length?{platforms:mapping.summaries()}:{}),
  dependencies:index.dependencies,dependencyGaps:[...index.gaps],
  languages:languages.summary(scanned,entries),
  ...(styles.size?{localStyles:[...styles].sort()}:{}),
  importsChecked:scanned.size,skipped:[...skipped],nonRelative:unresolved.size}
}

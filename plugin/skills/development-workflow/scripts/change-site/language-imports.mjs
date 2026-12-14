import {posix,resolve as resolveFile} from 'node:path'
import {readFileSync,statSync} from 'node:fs'

const formats={
 kt:['Kotlin','Impor eksplisit dari paket dan deklarasi yang dipetakan. Tanpa wildcard atau resolusi Gradle.'],
 dart:['Dart','URI lokal dari import, export dan part. Tanpa package, impor kondisional atau generator.'],
 py:['Python','Impor modul tunggal dan relatif. Tanpa sys.path, impor dinamis atau lingkungan virtual.'],
 cs:['C#','Namespace unik dan using static. Tanpa resolusi assembly, alias atau kode hasil generator.'],
 rs:['Rust','mod dan use sederhana. Tanpa makro, grup, fitur kondisional atau resolusi Cargo.']
}
function profile(file){
 const ext=posix.extname(file).slice(1)
 if(/^[cm]?[jt]sx?$/.test(ext))return ['JavaScript / TypeScript','Impor statis melalui esbuild. Tanpa resolusi paket eksternal atau alias.']
 return Object.hasOwn(formats,ext)?formats[ext]:[ext||'Lainnya','Format belum didukung.']
}

// Single-line static forms only. Mask block comments, quoted examples and Python docstrings.
function clean(body,ext){
 if(ext==='py')return body.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|#[^\n]*/g,' ')
 return body.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,' ')
}
export function languageImports(files,base,jsImports){
 const paths=[...new Set(files.filter(f=>f.found).map(f=>f.path))]
 const mapped=new Set(paths),symbols=new Map(),bodies=new Map(),results=new Map()
 function register(key,path){
  if(!symbols.has(key))symbols.set(key,new Set())
  symbols.get(key).add(path)
 }
 // Resolve only explicit declarations. Never import user code or search package directories.
 for(const path of paths){
  const ext=posix.extname(path).slice(1)
  if(!Object.hasOwn(formats,ext))continue
  const file=resolveFile(base,path)
  try{
   if(statSync(file).size>1024*1024){results.set(path,{reason:'Ukuran di atas 1 MiB'});continue}
   const text=clean(readFileSync(file,'utf8'),ext)
   bodies.set(path,text)
   if(ext==='kt'||ext==='cs'){
    const ns=text.match(/^\s*(?:package|namespace)\s+([\w.]+)/m)?.[1]
    if(!ns)continue
    if(ext==='cs')register(ext+':'+ns,path)
    for(const [,name] of text.matchAll(/\b(?:class|object|interface|record|struct|enum|fun|typealias)\s+(\w+)/g))
     register(ext+':'+ns+'.'+name,path)
   }
   if(ext==='py'){
    const parts=path.replace(/(?:\/__init__)?\.py$/,'').split('/')
    for(let i=0;i<parts.length;i++)register('py:'+parts.slice(i).join('.'),path)
   }
  }catch{results.set(path,{reason:'Tidak dapat membaca impor'})}
 }
 function inspect(path){
  if(results.has(path))return results.get(path)
  const ext=posix.extname(path).slice(1),dir=posix.dirname(path),deps=new Set()
  if(!bodies.has(path))return jsImports(resolveFile(base,path),path)
  const relative=target=>{
   const spec=posix.relative(dir,target)
   if(target!==path)deps.add(spec.startsWith('../')?spec:'./'+spec)
  }
  const unique=(options,key)=>{
   if(options?.size===1)relative([...options][0])
   else deps.add(ext+':'+key)
  }
  const exact=(key,options)=>unique(new Set(options.map(p=>posix.normalize(p)).filter(p=>mapped.has(p))),key)
  for(const raw of bodies.get(path).split(/\r?\n/)){
   const line=raw.trim()
   let match
   if(ext==='kt'&&/^import\s/.test(line)){
    const key=line.match(/^import\s+([\w.]+)(?:\s+as\s+\w+)?;?$/)?.[1]
    unique(symbols.get('kt:'+key),key||'impor kompleks')
   }
   if(ext==='cs'&&/^(?:global\s+)?using\s+[^(]/.test(line)){
    const key=line.match(/^(?:global\s+)?using\s+(?:static\s+)?([\w.]+)\s*;/)?.[1]
    unique(symbols.get('cs:'+key),key||'using kompleks')
   }
   if(ext==='dart'&&/^(import|export|part)\s/.test(line)){
    const spec=line.match(/^(?:import|export|part)\s+['"]([^'"]+)['"](?:\s+(?:as|show|hide)\s+[\w, ]+)?\s*;/)?.[1]
    if(!spec||/^(?:[a-z]+:|\/)/i.test(spec))deps.add('dart:'+(spec||'impor kompleks'))
    else relative(posix.join(dir,spec))
   }
   if(ext==='py'&&/^(from|import)\s/.test(line)){
    const token=line.match(/^import\s+([\w.]+)(?:\s+as\s+\w+)?$/)?.[1]
    match=line.match(/^from\s+(\.*)([\w.]*)\s+import\s+(\w+)(?:\s+as\s+\w+)?$/)
    if(!token&&!match){deps.add('py:impor kompleks');continue}
    const name=token||match[2]||match[3]
    if(match?.[1]){
     const root=posix.join(dir,'../'.repeat(match[1].length-1),name.replaceAll('.','/'))
     exact(name,[root+'.py',root+'/__init__.py'])
    }else unique(symbols.get('py:'+name),name)
   }
   if(ext==='rs'&&/^(?:pub(?:\(crate\))?\s+)?(?:mod|use)\s/.test(line)){
    match=line.match(/^(?:pub(?:\(crate\))?\s+)?(mod|use)\s+([\w:]+)\s*;/)
    if(!match){deps.add('rs:deklarasi kompleks');continue}
    const parts=match[2].split('::')
    let root=/\/(?:mod|lib|main)\.rs$/.test('/'+path)?dir:path.slice(0,-3)
    if(match[1]==='use'){
     if(parts[0]==='crate'){
      root=dir
      while(root!=='.'&&!mapped.has(root+'/lib.rs')&&!mapped.has(root+'/main.rs'))root=posix.dirname(root)
      if(root==='.'&&!mapped.has('lib.rs')&&!mapped.has('main.rs')){deps.add('rs:akar crate');continue}
      parts.shift()
     }else if(parts[0]==='super'){while(parts[0]==='super'){root=posix.dirname(root);parts.shift()}}
     else if(parts[0]==='self')parts.shift()
     else{deps.add('rs:'+match[2]);continue}
    }
    const options=[]
    for(const segments of [parts,parts.slice(0,-1)]){
     if(!segments.length)continue
     const key=posix.join(root,...segments)
     options.push(key+'.rs',key+'/mod.rs')
    }
    exact(match[2],options)
   }
  }
  const result={deps:[...deps]}
  results.set(path,result)
  return result
 }
 function summary(scanned,entries){
  const groups=new Map()
  for(const path of new Set(entries.map(e=>e.path))){
   const [language,limits]=profile(path)
   if(!groups.has(language))groups.set(language,{language,checked:0,skipped:0,limits})
   const row=groups.get(language)
   if(scanned.has(path))row.checked++
   else row.skipped++
  }
  return [...groups.values()]
 }
 return {inspect,summary}
}

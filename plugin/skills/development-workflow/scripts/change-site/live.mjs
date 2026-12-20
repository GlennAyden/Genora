import {cacheStore} from './scan-cache-store.mjs'
import {scannerNodeArgs} from './runtime-check.mjs'
import {pathToFileURL} from 'node:url'
import {registerPreview} from './local-privacy.mjs'
import {prunePreviews} from './preview-cleanup.mjs'
import {watch,readFileSync,mkdtempSync,rmSync,realpathSync} from 'node:fs'
import {join,dirname,basename,resolve,relative,isAbsolute} from 'node:path'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'

const watchedOptions=new Set(['--change','--model','--reference','--advisories'])
// Windows keeps a directory handle for the lifetime of the current working
// directory. Preserve caller-relative inputs before leaving the plugin tree.
// This is only used for a long-running preview, never a one-shot command.
export function previewInputs(src,rest,dir,base,host=process){
 const tail=relative(resolve(dir,'../../../..'),host.cwd())
 if(host.platform!=='win32'||isAbsolute(tail)||tail.split(/[\\/]/)[0]==='..')return {src,rest}
 const cwd=host.cwd(),source=resolve(cwd,src),args=rest.slice()
 for(let i=0;i<args.length;i++){
  const [opt,arg]=args[i].split(/=(.*)/s)
  if(!watchedOptions.has(opt)&&opt!=='--previous')continue
  const value=arg??args[i+1]
  if(!value||value.startsWith('--'))throw Error('Expected a path for '+opt)
  const absolute=resolve(cwd,value)
  if(arg===undefined)args[++i]=absolute
  else args[i]=opt+'='+absolute
 }
 host.chdir(base)
 return {src:source,rest:args}
}

// A failed or superseded build must never replace a working preview.
export async function livePreview({base,bin,src,rest,readOnly,health}){
 if(readOnly&&rest.some(arg=>/^--sync(?:=|$)/.test(arg)))throw Error('Pilih --read-only atau --sync')
 const tickets=new Map(),owned=new Set(),watchers=[],codeWatchers=new Map()
 let active,dirty=false,busy=false,timer,failed=false,closed=false
 function discard(dir){
  if(!owned.has(dir)||dirname(dir)!==base||!basename(dir).startsWith('preview-'))return
  try{rmSync(dir,{recursive:true,force:true,maxRetries:2});owned.delete(dir);tickets.get(dir)?.();tickets.delete(dir)}
  catch{console.warn('Pratinjau lama belum dapat dibersihkan')}
 }
 function schedule(){
  if(closed)return
  dirty=true
  clearTimeout(timer)
  if(!busy)timer=setTimeout(rebuild,220)
 }
 async function rebuild(){
  if(busy)return
  busy=true
  dirty=false
  let out,paths=[],pixels='',sourceRevision,index
  try{
   out=mkdtempSync(join(base,'preview-'))
   owned.add(out)
   tickets.set(out,registerPreview(base,out,src))
   const code=await new Promise((ok,fail)=>{
    const child=spawn(process.execPath,[...scannerNodeArgs,'--import',pathToFileURL(join(bin,'cli-errors.mjs')).href,join(bin,'build.mjs'),'--source',src,'--out',out,...rest],
     {windowsHide:true,stdio:['ignore','inherit','inherit','ipc'],env:{...process.env,GW_LIVE:'1',GENORA_HEALTH:JSON.stringify(health),GENORA_READ_ONLY:readOnly?'1':'0',GW_PREVIOUS:active?.out||'',GW_PIXEL_SIGNATURE:active?.pixels||''}})
    child.on('message',m=>{
     if(Array.isArray(m.paths))paths=m.paths
     if(m.pixels)pixels=m.pixels
     if(/^graph-v1-[a-f0-9]{64}$/.test(m.slot)&&basename(src)==='.room'&&process.env.GENORA_GRAPH_CACHE!=='off'){
      const store=cacheStore(dirname(realpathSync(src)),m.slot)
      const initial=store.stamp()
      index=()=>{const current=store.stamp();return !!current&&current!==initial}
     }
     if(typeof m.sourceRevision==='string'&&/^[a-f0-9]{16}$/i.test(m.sourceRevision))sourceRevision=m.sourceRevision
    })
    child.once('error',fail)
    child.once('close',ok)
   })
   if(code!==0)throw Error('Periksa sumber Markdown, JSON, dan rujukan kanvas.')
   const map=JSON.parse(readFileSync(join(out,'live-map.json'),'utf8'))
   if(closed||dirty&&active)return
   // One OS watcher per directory, even for many mapped source files.
   const wanted=new Map()
   for(const file of paths){
    const folder=dirname(file)
    if(!wanted.has(folder))wanted.set(folder,new Set())
    wanted.get(folder).add(file)
   }
   for(const [folder,entry] of codeWatchers)if(!wanted.has(folder)){
    entry.w.close();codeWatchers.delete(folder)
   }
   for(const [folder,files] of wanted){
    const entry=codeWatchers.get(folder)
    if(entry){entry.files=files;continue}
    const target={files}
    const w=watch(folder,(_,name)=>{if(!name||target.files.has(resolve(folder,name)))schedule()})
    w.on('error',e=>{failed=true;console.error(e.message)})
    target.w=w
    codeWatchers.set(folder,target)
   }
   const old=active
   // The random reload token can change even when a source edit was reverted.
   // Publish the actual source revision only with its matching successful build.
   active={out,map,pixels,revision:randomUUID(),sourceRevision,index}
   failed=false
   if(old)discard(old.out)
  }catch(e){
   failed=true
   console.error('Studio gagal memperbarui pratinjau.',e.message)
   if(!active)throw e
  }finally{
   if(out!==active?.out)discard(out)
   busy=false
   if(dirty&&active)schedule()
  }
 }
 const roots=new Set([realpathSync(src)]),individual=new Set()
 for(let i=0;i<rest.length;i++){
  const [opt,arg]=rest[i].split(/=(.*)/s)
  if(!watchedOptions.has(opt))continue
  const target=resolve(arg??rest[++i])
  if(opt==='--change')roots.add(realpathSync(target))
  else individual.add(target)
 }
 function monitor(folder,recursive,accept){
  const w=watch(folder,{recursive},(event,file)=>{
   if(!file||accept(event,file))schedule()
  })
  w.on('error',e=>{failed=true;console.error('Pemantauan berhenti',e.message)})
  watchers.push(w)
 }
 for(const folder of roots)monitor(folder,true,(event,f)=>
  !/(^|[\\/])(?:\.genora|\.git|node_modules|credentials|secrets)([\\/]|$)/i.test(f)&&
  (event==='rename'||/\.(md|json|png|webp|jpe?g|gif|svg|avif|ico|woff2?|ttf|otf|mp4|webm|mp3|ogg|flac|wav|m4a|aac|pdf)$/i.test(f)))
 for(const file of individual)monitor(dirname(file),false,(_,f)=>resolve(dirname(file),f)===file)
 function close(){
  closed=true
  clearTimeout(timer)
  process.off('exit',close)
  for(const w of [...watchers,...Array.from(codeWatchers.values(),x=>x.w)])w.close()
  for(const dir of owned)discard(dir)
 }
 process.on('exit',close)
 try{await rebuild()}catch(error){close();throw error}
 // Start only when a usable preview is already available. Never wait on cleanup.
 void prunePreviews(base)
 const client=readFileSync(join(bin,'live-client.js'))
 return {
  close,
  refresh:schedule,
  current:()=>active.out,
  snapshot:()=>active,
  editRevision:()=>!readOnly&&!closed&&!busy&&!failed&&!dirty&&active?.revision,
  inject:(bytes,name,view=active)=>Buffer.concat([bytes,Buffer.from('<script src="/_gw/live.js" data-page="'+(view.map[name]||'')+'" data-revision="'+view.revision+'" data-source-revision="'+(view.sourceRevision||'')+'"></script>')]),
  handle(path,res){
   if(path==='/_gw/live.js'){
    res.setHeader('Content-Type','text/javascript; charset=utf-8')
    res.end(client)
   }else if(path==='/_gw/state'){
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify({revision:active.revision,sourceRevision:active.sourceRevision,indexUpdated:active.index?.(),failed,refreshing:busy||dirty}))
   }else if(path==='/_gw/pages'){
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify(active.map))
   }else return false
   return true
  }
 }
}

import {watch,readFileSync,mkdtempSync,rmSync,realpathSync} from 'node:fs'
import {join,dirname,basename,resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'

// A failed or superseded build must never replace a working preview.
export async function livePreview({base,bin,src,rest}){
 const owned=new Set(),watchers=[]
 let active,dirty=false,busy=false,timer,failed=false
 function discard(dir){
  if(!owned.has(dir)||dirname(dir)!==base||!basename(dir).startsWith('preview-'))return
  try{rmSync(dir,{recursive:true,force:true,maxRetries:2});owned.delete(dir)}
  catch{console.warn('Pratinjau lama belum dapat dibersihkan')}
 }
 function schedule(){
  dirty=true
  clearTimeout(timer)
  if(!busy)timer=setTimeout(rebuild,220)
 }
 async function rebuild(){
  if(busy)return
  busy=true
  dirty=false
  let out
  try{
   out=mkdtempSync(join(base,'preview-'))
   owned.add(out)
   const code=await new Promise((ok,fail)=>{
    const child=spawn(process.execPath,[join(bin,'build.mjs'),'--source',src,'--out',out,...rest],
     {windowsHide:true,stdio:'inherit',env:{...process.env,GW_LIVE:'1',GW_PREVIOUS:active?.out||''}})
    child.once('error',fail)
    child.once('close',ok)
   })
   if(code!==0)throw Error('Periksa sumber Markdown, JSON, dan rujukan kanvas.')
   const map=JSON.parse(readFileSync(join(out,'live-map.json'),'utf8'))
   if(dirty&&active)return
   const old=active
   active={out,map,revision:randomUUID()}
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
  if(!['--change','--model','--reference'].includes(opt))continue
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
  !/(^|[\\/])(?:\.git|node_modules|credentials|secrets)([\\/]|$)/i.test(f)&&
  (event==='rename'||/\.(md|json|png|webp|jpe?g|gif|svg|avif|pdf)$/i.test(f)))
 for(const file of individual)monitor(dirname(file),false,(_,f)=>resolve(dirname(file),f)===file)
 process.on('exit',()=>{for(const w of watchers)w.close();for(const dir of owned)discard(dir)})
 await rebuild()
 const client=readFileSync(join(bin,'live-client.js'))
 return {
  current:()=>active.out,
  inject:(bytes,name)=>Buffer.concat([bytes,Buffer.from('<script src="/_gw/live.js" data-page="'+(active.map[name]||'')+'" data-revision="'+active.revision+'"></script>')]),
  handle(path,res){
   if(path==='/_gw/live.js'){
    res.setHeader('Content-Type','text/javascript; charset=utf-8')
    res.end(client)
   }else if(path==='/_gw/state'){
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify({revision:active.revision,failed}))
   }else if(path==='/_gw/pages'){
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify(active.map))
   }else return false
   return true
  }
 }
}

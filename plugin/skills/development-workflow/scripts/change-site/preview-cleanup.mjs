// Studio owns only ticketed preview output. A dead PID alone is insufficient:
// validate the layout, age and contents before unlinking any generated file.
import {lstat,readFile,readdir,realpath,rmdir,unlink} from 'node:fs/promises'
import {basename,dirname,join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {ownerState} from './lock-owner.mjs'

const hour=3600000
const ticketPattern=/^\.(preview-[A-Za-z0-9_-]{6})\.owner\.json$/
const rootFile=/^(?:(?:index|studio|review|doc-\d+|document-[\w-]+|change-\d+-\d+)\.html|live-(?:map|pixels)\.json|THIRD-PARTY-NOTICES\.txt)$/
const assetFile=/^[\w.-]+\.(?:js|css|json|svg|webp|avif|gif|ico|png|jpe?g|woff2?|ttf|otf|mp[34]|webm|ogg|flac|wav|m4a|aac|pdf|txt)$/i

async function inspect(path,cutoff){
 const s=await lstat(path)
 if(s.isSymbolicLink()||s.mtimeMs>cutoff||(!s.isDirectory()&&!s.isFile()))throw Error('Protected entry')
 return s
}

async function inventory(dir,cutoff){
 const files=[],folders=[]
 async function walk(path,depth){
  const folder=await inspect(path,cutoff)
  if(!folder.isDirectory()||await realpath(path)!==path)throw Error('Unexpected directory')
  const entries=await readdir(path,{withFileTypes:true})
  if(!depth&&!['live-map.json','assets'].every(name=>entries.some(e=>e.name===name)))throw Error('Not a preview')
  if(depth===1&&!entries.some(e=>e.name==='studio.js'))throw Error('Missing Studio bundle')
  for(const entry of entries){
   if(entry.name.startsWith('.'))throw Error('Hidden file')
   const next=join(path,entry.name)
   if(entry.isDirectory()&&((!depth&&entry.name==='assets')||(depth===1&&entry.name==='attachments'))){
    await walk(next,depth+1)
   }else{
    if(!entry.isFile()||!(depth?assetFile:rootFile).test(entry.name))throw Error('Unrecognized file')
    const s=await inspect(next,cutoff)
    if(!s.isFile())throw Error('Unexpected file')
    files.push({path:next,ino:s.ino,size:s.size,mtime:s.mtimeMs})
   }
  }
  folders.push(path)
 }
 await walk(dir,0)
 return {files,folders}
}

const keepLast=path=>['studio.js','live-map.json'].includes(basename(path))
async function discard(base,ticket,name,cutoff){
 const marker=join(base,ticket),dir=join(base,name)
 const s=await inspect(marker,cutoff)
 if(!s.isFile()||s.size>1024||s.nlink!==1)return false
 const data=await readFile(marker,'utf8')
 const {id,project,started,cleanupVersion}=JSON.parse(data)
 if(id!==name||cleanupVersion!==1||typeof project!=='string')return false
 if(!/^[a-f0-9]{64}$/.test(project)||!Number.isSafeInteger(started)||started<=0||started>cutoff||ownerState(data)!=='Stopped')return false
 const {files,folders}=await inventory(dir,cutoff)
 // Delete the identifying files last in case shutdown interrupts the sweep.
 files.sort((a,b)=>Number(keepLast(a.path))-Number(keepLast(b.path)))
 if(ownerState(data)!=='Stopped'||await readFile(marker,'utf8')!==data)return false
 // Never traverse a replacement directory or delete an unlisted late arrival.
 for(const file of files){
  const current=await inspect(file.path,cutoff)
  if(current.ino!==file.ino||current.size!==file.size||current.mtimeMs!==file.mtime||
     await realpath(dirname(file.path))!==dirname(file.path))return false
  await unlink(file.path)
 }
 for(const folder of folders)await rmdir(folder)
 if(await readFile(marker,'utf8')===data)await unlink(marker)
 return true
}

// Run once after a successful start. Do not hold up the page or fail a launch
// on a busy file, inaccessible PID, concurrent sweep, or incomplete ticket.
export async function prunePreviews(base,home=homedir()){
 let removed=0
 try{
  const root=resolve(home,'.genora')
  if(process.env.GENORA_PREVIEW_CLEANUP==='off'||dirname(base)!==root||
    !/^\d+\.\d+\.\d+$/.test(basename(base))||await realpath(base)!==base||
    (await lstat(root)).isSymbolicLink()||(await lstat(base)).isSymbolicLink())return 0
  const cutoff=Date.now()-hour
  for(const file of await readdir(base,{withFileTypes:true})){
   const match=file.isFile()&&ticketPattern.exec(file.name)
   if(!match)continue
   try{
    if(await discard(base,file.name,match[1],cutoff)&&++removed>=12)break
   }catch{/* Skip unknown or busy entries. */}
  }
 }catch{/* Housekeeping must not affect Studio availability. */}
 return removed
}

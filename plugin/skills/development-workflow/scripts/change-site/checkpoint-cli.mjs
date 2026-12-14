import {sourceAllowed,within as inside} from './source-policy.mjs'
import {strictJSON} from './strict-json.mjs'
import {lstatSync,realpathSync,readFileSync,readdirSync,mkdirSync} from 'node:fs'
import {join,resolve,basename,dirname,relative,isAbsolute,sep} from 'node:path'
import {parseArgs} from 'node:util'
import {homedir} from 'node:os'
import {project} from './project.mjs'
import {vault,durable,checksum,safeDirectory} from './checkpoints.mjs'

const limit=20,maxBytes=128*1024*1024
const digest=/^[a-f0-9]{64}$/
const stat=path=>lstatSync(path,{throwIfNoEntry:false})
const parts=path=>path.split('/')
const allowed=path=>typeof path==='string'&&!path.includes('\\')&&sourceAllowed(path,'checkpoint')
function directory(path){
 if(!lstatSync(path).isDirectory()||realpathSync(path)!==path)throw Error('Unsafe recovery directory')
 return path
}
function read(root,path,budget=maxBytes){
 let file=root
 for(const part of parts(path).slice(0,-1))file=directory(join(file,part))
 file=join(file,parts(path).at(-1))
 const info=lstatSync(file)
 if(!info.isFile()||info.nlink!==1||realpathSync(file)!==file)throw Error('Unsafe recovery file')
 if(info.size>budget)throw RangeError('Checkpoint size limit exceeded')
 const bytes=readFileSync(file)
 if(bytes.length!==info.size)throw Error('Recovery file changed during read')
 return bytes
}

// Never run the code/test inventory or crawl unreferenced assets to make a backup.
function* mapped(model){
 for(const s of model.screens){
  for(const v of s.views||[])yield* [v.design,v.actual,v.before]
  for(const o of s.options||[]){
   yield o.image
   for(const v of o.views||[])yield v.design
  }
  for(const v of s.codePrototype?.views||[])yield v.image
 }
 for(const c of model.components||[])yield c.image
 for(const r of model.resources?.entries||[])yield r.path
 for(const e of model.evidence||[])yield e.ref?.split('#')[0]
}
function collect(root){
 const excluded={privateOrExternal:0,unavailable:0,discoveryWarnings:0,
  scope:'Documents, review.json and studio.json. Only .room includes mapped local assets and evidence. No repository code, indexes or browser drafts.'}
 const files=new Map()
 let remaining=maxBytes
 function add(path,required){
  if(files.has(path))return
  if(!allowed(path)){excluded.privateOrExternal++;return}
  let bytes
  try{bytes=read(root,path,remaining)}
  catch(error){
   if(required||error instanceof RangeError)throw error
   excluded.unavailable++
   return
  }
  remaining-=bytes.length
  files.set(path,bytes)
 }
 for(const name of ['studio.json','review.json'])if(stat(join(root,name)))add(name,true)
 const input=project(root)
 excluded.discoveryWarnings=input.manifest.warnings.length
 for(const file of input.files){
  const path=relative(root,file).split(sep).join('/')
  add(path,true)
  if(files.has(path)&&input.inputs.has(file)&&files.get(path).toString()!==input.inputs.get(file))throw Error('Document changed during snapshot')
 }
 for(const path of mapped(input.model)){
  if(!path)continue
  if(basename(root)!=='.room'||typeof path!=='string'){excluded.privateOrExternal++;continue}
  add(path.replaceAll('\\','/').replace(/^\.\//,''),false)
 }
 if(!files.size)throw Error('No recoverable project sources')
 for(const [path,bytes] of files)if(!read(root,path).equals(bytes))throw Error('Source changed during snapshot')
 return {files,excluded}
}

// Exclusive slot creation bounds concurrent writers. Publish the manifest last.
function reserve(store){
 for(let n=1;n<=limit;n++){
  const slot=join(store,String(n))
  try{mkdirSync(slot,{mode:0o700});return slot}
  catch(e){if(e.code!=='EEXIST')throw e}
 }
 throw Error('Checkpoint retention limit reached. Review the local vault before creating another snapshot.')
}
function create(root,store){
 const {files,excluded}=collect(root)
 const slot=reserve(store),entries=[],seen=new Set()
 for(const [path,bytes] of files){
  const sha256=checksum(bytes)
  if(!seen.has(sha256)){
   durable(join(slot,sha256+'.blob'),bytes)
   if(checksum(read(slot,sha256+'.blob'))!==sha256)throw Error('Checkpoint write failed')
   seen.add(sha256)
  }
  entries.push({path,sha256,bytes:bytes.length})
 }
 const data={created:new Date().toISOString(),files:entries,excluded}
 const manifest=JSON.stringify(data),id=checksum(manifest)
 durable(join(slot,id+'.json'),manifest)
 if(checksum(read(slot,id+'.json'))!==id)throw Error('Checkpoint manifest write failed')
 return {id,...data}
}
function catalog(store,file){
 const snapshots=[],unavailable=[]
 if(file){
  for(const name of readdirSync(store)){
   if(!/^[a-f0-9]{64}\.source$/.test(name))continue
   const st=lstatSync(join(store,name))
   if(!st.isFile()||st.nlink!==1){unavailable.push(name);continue}
   snapshots.push({id:name.slice(0,64),created:st.mtime.toISOString(),bytes:st.size})
  }
 }else for(let n=1;n<=limit;n++){
  const slot=join(store,String(n))
  if(!stat(slot))continue
  try{
   const manifests=readdirSync(directory(slot)).filter(x=>/^[a-f0-9]{64}\.json$/.test(x))
   if(manifests.length!==1)throw Error('Incomplete snapshot')
   const name=manifests[0],id=name.slice(0,64),bytes=read(slot,name)
   if(checksum(bytes)!==id)throw Error('Manifest mismatch')
   const data=strictJSON(bytes.toString('utf8'))
   snapshots.push({id,slot:n,created:data.created,count:data.files.length})
  }catch{unavailable.push(n)}
 }
 return {store,snapshots,unavailable,...(file?{file}:{limit})}
}
function inspect(root,store,file,id){
 if(!digest.test(id))throw Error('Invalid checkpoint ID')
 const item=catalog(store,file).snapshots.find(x=>x.id===id)
 if(!item)throw Error('Checkpoint missing or corrupt')
 const slot=file?store:directory(join(store,String(item.slot)))
 const raw=file?null:read(slot,id+'.json')
 if(raw&&checksum(raw)!==id)throw Error('Checkpoint manifest mismatch')
 const data=file?{created:item.created,files:[{path:file,sha256:id,bytes:item.bytes}]}:strictJSON(raw.toString('utf8'))
 const contents=new Map()
 let remaining=maxBytes
 for(const row of data.files){
  const {path,sha256,bytes}=row
  if(!allowed(path)||typeof sha256!=='string'||!digest.test(sha256)||contents.has(path))throw Error('Invalid snapshot entry')
  const content=read(slot,sha256+(file?'.source':'.blob'),remaining)
  if(content.length!==bytes||checksum(content)!==sha256)throw Error('Checkpoint hash mismatch')
  remaining-=bytes
  contents.set(path,content)
  try{row.current=read(root,path).equals(content)?'unchanged':'changed'}
  catch(e){row.current=e.code==='ENOENT'?'missing':'unavailable'}
 }
 return {report:{...data,id},contents}
}
function restore(root,store,contents,target){
 const dest=resolve(target)
 if(inside(root,dest)||inside(dirname(store),dest)||stat(dest))throw Error('Use a new directory outside the source and vault')
 directory(dirname(dest))
 mkdirSync(dest,{mode:0o700})
 for(const [path,bytes] of contents){
  let parent=directory(dest)
  for(const part of parts(path).slice(0,-1))parent=safeDirectory(join(parent,part))
  durable(join(parent,parts(path).at(-1)),bytes)
  if(!read(dest,path).equals(bytes))throw Error('Restored file did not verify')
 }
 return dest
}

export function checkpoint(folder,args){
 const {positionals,values:{file}}=parseArgs({args,allowPositionals:true,options:{file:{type:'string'}}})
 const [action,id,target]=positionals
 if(!folder||({create:1,list:1,preview:2,restore:3})[action]!==positionals.length||
    file!==undefined&&(action==='create'||!allowed(file)))throw Error('content checkpoint <folder> create | list | preview <id> | restore <id> <new-folder> [--file <relative-path>]')
 const root=resolve(folder)
 if(action==='create'||stat(root))directory(root)
 else directory(dirname(root))
 const recovery=join(realpathSync(homedir()),'.genora','recovery-v1')
 if(inside(root,recovery)||inside(recovery,root))throw Error('Keep recovery storage separate from project sources')
 const store=vault(file?join(root,file):root)
 if(action==='create')return create(root,store)
 if(action==='list')return catalog(store,file)
 const {report,contents}=inspect(root,store,file,id)
 if(action==='restore')report.restoredTo=restore(root,store,contents,target)
 return report
}

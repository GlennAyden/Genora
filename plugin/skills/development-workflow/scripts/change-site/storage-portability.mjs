// No runtime dependencies. Inspect only the local Genora area, never traverse links.
import {homedir} from 'node:os'
import {join,resolve,isAbsolute,dirname} from 'node:path'
import {lstatSync,readdirSync,realpathSync,readFileSync,linkSync,unlinkSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {checksum,durable,safeDirectory} from './checkpoints.mjs'
import {measurements} from './context-history.mjs'
import {strictJSON} from './strict-json.mjs'
import {discover} from './document-sources.mjs'

const stat=file=>lstatSync(file,{throwIfNoEntry:false})
const localHome=()=>join(realpathSync(homedir()),'.genora')
export function uninstallPreview(){
 const retained={runtime:{},history:{},recovery:{},other:{}}
 for(const item of Object.values(retained))Object.assign(item,{files:0,bytes:0})
 let unavailable=0
 function walk(path,parts){
  try{
   const s=stat(path)
   if(!s&&parts.length===0)return
   if(s?.isDirectory()&&realpathSync(path)===path){
    for(const name of readdirSync(path))walk(join(path,name),[...parts,name])
   }else if(s?.isFile()){
    const [top,sub]=parts
    const item=top==='context-v1'?retained.history:top==='recovery-v1'?retained.recovery:
     /^\d+\.\d+\.\d+$/.test(top)&&/^[a-f0-9]{12}$/.test(sub)?retained.runtime:retained.other
    item.files++
    item.bytes+=s.size
   }else unavailable++
  }catch{unavailable++}
 }
 walk(localHome(),[])
 return {applied:false,location:'~/.genora',retained,unavailable,
  effect:'Plugin removal is separate. These are logical file sizes across all projects, not guaranteed free space. Runtime files may be needed offline or for rollback.',
  excluded:'Project sources, evidence, Codex configuration, marketplace and browser data are outside this inventory. No files will be deleted.'}
}

function documents(root){
 if(!stat(root)?.isDirectory())throw Error('Expected project directory')
 const rows=discover(root).rows.map(({path,file})=>[path,checksum(readFileSync(file,'utf8').replace(/^\uFEFF/,''))])
 const model=join(root,'studio.json')
 if(stat(model)){
  if(!stat(model).isFile())throw Error('Project model unavailable')
  rows.push(['studio.json',checksum(readFileSync(model))])
 }
 if(!rows.length)throw Error('No project documents to verify')
 return rows.sort(([a],[b])=>a<b?-1:a>b?1:0)
}
function checked(dir){
 const s=stat(dir)
 if(s&&(!s.isDirectory()||realpathSync(dir)!==dir))throw Error('Storage directory unavailable')
 return !!s
}

export function relinkHistory(root,old,task,confirm){
 if(!task?.trim()||!old.trim())throw Error('Specify --relink-from <old path> --task <ID>')
 const present=!!stat(old)
 if(!present&&!isAbsolute(old))throw Error('Use the original absolute path for a moved project')
 const from=present?realpathSync(old):resolve(old)
 if(from===root)throw Error('Select a different origin')
 const base=join(localHome(),'context-v1')
 const key='task-'+checksum(task)+'.json'
 const origin=join(base,checksum(from),key),target=join(base,checksum(root),key)
 function preview(){
  if(!checked(dirname(base))||!checked(base)||!checked(dirname(origin)))throw Error('No matching history at original path')
  checked(dirname(target))
  if(stat(target))throw Error('Target task already exists. No history merged.')
  const s=stat(origin)
  if(!s?.isFile()||s.nlink!==1)throw Error('Source history unavailable')
  const bytes=readFileSync(origin),row=strictJSON(bytes.toString('utf8').replace(/^\uFEFF/,''),'task')
  if(row?.task!==task||!Array.isArray(row.files)||typeof row.date!=='string'||!Number.isFinite(Date.parse(row.date)))
   throw Error('Invalid task history')
  const source=documents(root)
  if(present){
   if(JSON.stringify(documents(from))!==JSON.stringify(source))throw Error('Project documents differ')
  }else{
   // No path to compare against. Require a complete match to the last indexed Markdown.
   const prior=new Map(row.files.filter(f=>typeof f?.name==='string'&&/\.md$/i.test(f.name)).map(f=>[f.name,f.sha]))
   const docs=source.filter(([name])=>name!=='studio.json')
   if(stat(from)||!docs.length||prior.size!==docs.length||docs.some(([name,sha])=>prior.get(name)!==sha))
    throw Error('Moved project cannot be verified from cached document hashes')
  }
  const history=measurements(row)
  if(!history.length)throw Error('No usage measurements to relink')
  const next={task,date:row.date,files:[],measurements:history}
  const token=checksum(JSON.stringify(['relink-v1',from,root,present,key,checksum(bytes),source]))
  const impact={measurements:history.length,matchedBy:present?'documents':'cached Markdown',bytes:Buffer.byteLength(JSON.stringify(next)),
   effect:'Copy historical measurements for one task. Keep the original history, backups and project files. Rebuild context on next use.'}
  return {impact,next,token}
 }
 const locks=[origin+'.lock',target+'.lock'].sort()
 if(locks.some(path=>stat(path)))throw Error('Task busy')
 const {impact,token}=preview()
 if(confirm===undefined)return {...impact,applied:false,confirm:token}
 const changed=()=>{throw Error('Storage scope or revision changed. Preview again.')}
 if(confirm!==token)changed()
 safeDirectory(dirname(target))
 const owner=randomUUID(),held=[],tmp=target+'.'+owner
 let staged=false
 try{
  for(const lock of locks){durable(lock,owner);held.push(lock)}
  const verified=preview()
  if(verified.token!==confirm)changed()
  durable(tmp,JSON.stringify(verified.next));staged=true
  // A link publishes complete bytes and fails if a non-cooperating writer won.
  linkSync(tmp,target)
  return {...impact,applied:true}
 }finally{
  if(staged)unlinkSync(tmp)
  for(const lock of held)if(stat(lock)?.isFile()&&readFileSync(lock,'utf8')===owner)unlinkSync(lock)
 }
}

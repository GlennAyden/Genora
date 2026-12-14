import {lstatSync,readdirSync,realpathSync} from 'node:fs'
import {join} from 'node:path'
import {parseArgs} from 'node:util'
import {meta,hash,load,store} from './context-lib.mjs'
import {vault} from './checkpoints.mjs'
import {historyLimit} from './context-history.mjs'
import {relinkHistory,uninstallPreview} from './storage-portability.mjs'

const stat=file=>lstatSync(file,{throwIfNoEntry:false})
function directory(path){
 const s=stat(path)
 if(!s)return null
 if(!s.isDirectory()||realpathSync(path)!==path)throw Error('Storage directory unavailable')
 return path
}
function inventory(location,locate,checkpoints=false){
 const row={location,count:0,bytes:0,oldest:null,unavailable:0}
 try{
  const dir=locate()
  if(!dir)return row
  function collect(path,pattern){
   for(const name of readdirSync(path)){
    if(!pattern.test(name))continue
    const s=stat(join(path,name))
    if(!s?.isFile()||s.nlink!==1){row.unavailable++;continue}
    row.count++
    row.bytes+=s.size
    const at=s.mtime.toISOString()
    if(!row.oldest||at<row.oldest)row.oldest=at
   }
  }
  if(checkpoints){
   row.slots=0
   for(const slot of readdirSync(dir)){
    if(!/^\d+$/.test(slot))continue
    const path=directory(join(dir,slot))
    if(path){row.slots++;collect(path,/^[a-f0-9]{64}\.(json|blob)$/)}
   }
  }else collect(dir,/^task-[a-f0-9]{64}\.json$/)
 }catch{row.unavailable++}
 return row
}
export function storageSummary(root){
 return {historyLimit,cache:inventory('~/.genora/context-v1',()=>directory(meta(root))),
  recovery:inventory('~/.genora/recovery-v1',()=>vault(root,false),true)}
}

// Compact only the selected task's reusable index. Store checks the prior
// state again under the same exclusive lock as ordinary context writers.
export function storageCommand(root,args=[]){
 root=realpathSync(root)
 if(!args.length)return storageSummary(root)
 const {values:v}=parseArgs({args,options:{task:{type:'string'},'older-than-days':{type:'string'},confirm:{type:'string'},
  'relink-from':{type:'string'},'uninstall-preview':{type:'boolean'}}})
 if(v['uninstall-preview']){
  if(args.length!==1)throw Error('Use --uninstall-preview separately')
  return uninstallPreview()
 }
 if(v['relink-from']!==undefined){
  if(v['older-than-days']!==undefined)throw Error('Relink and compaction are separate operations')
  return relinkHistory(root,v['relink-from'],v.task,v.confirm)
 }
 const days=Number(v['older-than-days'])
 if(!v.task?.trim()||!Number.isSafeInteger(days)||days<1)throw Error('Specify --task <ID> --older-than-days <positive integer>')
 const key='task-'+hash(v.task),folder=directory(meta(root))
 if(!folder)throw Error('No task cache')
 const file=join(folder,key+'.json'),s=stat(file)
 if(!s?.isFile()||s.nlink!==1||stat(file+'.lock'))throw Error('Task unavailable or busy')
 const row=load(root,key)
 if(row?.task!==v.task||!row.files.length)throw Error('No matching index to compact')
 const modified=Math.max(Date.parse(row.date),s.mtimeMs)
 if(!(Date.now()-modified>=days*86400000))throw Error('Task cache is newer than the requested age or undated')
 const token=hash(JSON.stringify(['compact-v1',root,key,days,s.mtimeMs,row]))
 const {scope,dependencies,signature,...rest}=row
 const next={...rest,files:[]}
 const impact={sourceEntries:row.files.length,bytesBefore:s.size,bytesAfter:Buffer.byteLength(JSON.stringify(next)),
  effect:'Clear cached source indexes for one task. Next use requires a fresh read. Keep usage history and backups.'}
 if(v.confirm===undefined)return {...impact,applied:false,confirm:token}
 if(v.confirm!==token)throw Error('Storage scope or revision changed. Preview again.')
 store(root,key,next,row)
 return {...impact,applied:true}
}

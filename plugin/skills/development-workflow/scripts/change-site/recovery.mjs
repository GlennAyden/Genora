import {strictJSON} from './strict-json.mjs'
import {realpathSync,readFileSync,unlinkSync,renameSync,lstatSync} from 'node:fs'
import {hostname} from 'node:os'
import {join,basename,relative,isAbsolute} from 'node:path'
import {randomUUID} from 'node:crypto'
import {project} from './project.mjs'
import {inventory} from './inventory.mjs'
import {keys,folder,parentProof,inspectIndex,persist,regularText} from './content-index.mjs'
import {checksum,durable} from './checkpoints.mjs'

function ownerState(text){
 if(text===null)return 'Absent'
 try{
  const {host,pid,id}=strictJSON(text)
  if(host!==hostname()||!id||!Number.isSafeInteger(pid)||pid<1)return 'Unknown'
  try{process.kill(pid,0);return 'Active'}catch(e){return e.code==='ESRCH'?'Stopped':'Unknown'}
 }catch{return 'Unknown'}
}
// An exclusive claim prevents two recovery callers from retiring the same lock.
function retire(lock,text){
 const claim=lock+'.claim',tag=randomUUID()
 durable(claim,tag)
 try{
  if(regularText(lock)!==text||ownerState(text)!=='Stopped')throw Error('Lock changed or owner cannot be verified')
  renameSync(lock,lock+'.retired-'+tag)
 }finally{if(regularText(claim)===tag)unlinkSync(claim)}
}
export function recover(path,confirm,source){
 const root=realpathSync(path)
 if(source){
  const file=realpathSync(join(root,source)),rel=relative(root,file)
  if(!rel||rel.startsWith('..')||isAbsolute(rel)||rel.split(/[\\/]/).some(p=>p.startsWith('.'))||!/\.(?:json|md)$/i.test(file))throw Error('Select a local project source')
  const lock=file+'.genora.lock',raw=regularText(lock),owner=ownerState(raw)
  const token=checksum(JSON.stringify([file,raw,checksum(readFileSync(file))]))
  if(!confirm)return {source,owner,token:owner==='Stopped'?token:null}
  if(token!==confirm)throw Error('Preview changed')
  retire(lock,raw)
  return {source,retired:true}
 }
 const input=project(root),m=input.render(),inv=inventory(input,m)
 const {report,values}=inspectIndex(root,inv,m.id)
 const dir=folder(root),lock=join(dir,'update.lock')
 const reasons=report.files.filter(f=>['Unsafe','Foreign','Unsupported','Unreadable'].includes(f.state)).map(f=>f.name+' · '+f.state)
 const raw=regularText(lock),owner=ownerState(raw)
 if(!['Stopped','Absent'].includes(owner))reasons.push('Verify the lock owner. No automatic override.')
 const legacy=basename(root)!=='.room'||input.legacy||m.schemaVersion!==1
 if(legacy&&!values.revisions)reasons.push('Legacy index ownership cannot be confirmed. Use the authorized legacy workflow on a copy.')
 const damaged=report.files.filter(x=>['Invalid','Corrupted'].includes(x.state))
 if(damaged.length&&!Object.values(values).some(x=>m.id&&x.project===m.id))reasons.push('Cannot establish index ownership. Inspect a separate copy.')
 const prior=new Map()
 if(!reasons.length)for(const key of keys){
  const file=join(dir,key+'.json'),text=regularText(file)
  if(text!==null&&!readFileSync(file).equals(Buffer.from(text)))reasons.push('Unrecognized encoding. Preserve original bytes.')
  prior.set(key,text)
 }
 if(!values.revisions&&report.files.some(f=>f.state==='Healthy')&&!reasons.length)prior.parent=parentProof(root,inv,m.id)
 if(!inv.restoredDocumentation&&report.issues.some(x=>x.startsWith('Documentation ledger')))
  reasons.push('Cannot reconstruct the documentation ledger from a matching proof. Preserve the original and restore a verified copy.')
 const token=checksum(JSON.stringify([root,inv.revision,[...prior],raw,prior.parent,inv.restoredDocumentation?.digest]))
 const planned=report.files.filter(f=>f.state!=='Healthy').map(f=>f.name)
 const preview={...report,owner,reasons,planned,canRecover:!reasons.length&&(planned.length>0||owner==='Stopped'),
  history:prior.parent?'Verified previous revision · '+prior.parent:values.revisions?'Known revision retained where available.':'Earlier revision unavailable. Index repair cannot restore missing source history.'}
 if(confirm===undefined)return {...preview,token:preview.canRecover?token:null}
 if(!preview.canRecover||confirm!==token)throw Error('Recovery unavailable or preview changed. Preview again.')
 inv.verifySource()
 if(owner==='Stopped')retire(lock,raw)
 const filesWritten=persist(root,inv,m.id,{recovery:prior})
 return {filesWritten,quarantine:prior.quarantine,revision:inv.revision,integrity:inspectIndex(root,inv,m.id).report}
}

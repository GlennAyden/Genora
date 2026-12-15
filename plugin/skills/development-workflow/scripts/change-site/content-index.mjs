import {baseline,validLedger} from './documentation-state.mjs'
import {nextDocumentation} from './project-quality.mjs'
import {strictJSON} from './strict-json.mjs'
import {hostname} from 'node:os'
import {checksum,durable,safeDirectory,vault} from './checkpoints.mjs'
import {isDeepStrictEqual} from 'node:util'
import {previewIdentity} from './identity-preview.mjs'
import {compare} from './health.mjs'
import {existsSync,readFileSync,rmdirSync,renameSync,mkdirSync,lstatSync,realpathSync,unlinkSync} from 'node:fs'
import {changeScope} from './change-scope.mjs'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
export function regularText(file){
 const st=lstatSync(file,{throwIfNoEntry:false})
 if(!st)return null
 if(st.isSymbolicLink()||!st.isFile()||st.nlink!==1||realpathSync(file)!==file)throw Error('Unsafe index file')
 return readFileSync(file,'utf8')
}
const marker='genora-content-v1'
export function folder(root){
 const dir=join(root,'.genora')
 if(existsSync(dir)&&(lstatSync(dir).isSymbolicLink()||realpathSync(dir)!==dir||!lstatSync(dir).isDirectory()))throw Error('Periksa folder .genora')
 return dir
}
function read(file){
 if(!existsSync(file))return null
 if(lstatSync(file).isSymbolicLink())throw Error('Indeks harus berupa file biasa')
 const v=strictJSON(readFileSync(file,'utf8'),file)
 if(v?.generatedBy!==marker)throw Error('Indeks bukan milik generator. Periksa '+file)
 return v
}
export const keys=['index','relations','assets','revisions']
export function indexPayload(inv,project,old){
 const files={
  index:{entries:inv.entries},
  relations:{links:inv.links},
  assets:{assets:inv.assets},
  revisions:{...(inv.historyHashes&&(old?.revision!==inv.revision||old.historyHashes)?{historyHashes:inv.historyHashes}:{}),previousRevision:old?.revision===inv.revision?old.previousRevision:old?.revision,semantics:inv.semantics,hashes:Object.fromEntries(inv.entries.map(x=>[x.id,x.hash])),fingerprints:inv.fingerprints}
 }
 return files
}
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)
const valid={
 index:x=>Array.isArray(x.entries)&&x.entries.every(r=>object(r)&&typeof r.id==='string')&&new Set(x.entries.map(r=>r.id)).size===x.entries.length,
 relations:x=>Array.isArray(x.links)&&x.links.every(r=>object(r)&&typeof r.from==='string'&&typeof r.to==='string'),
 assets:x=>Array.isArray(x.assets)&&x.assets.every(object),
 revisions:x=>(x.historyHashes===undefined||Array.isArray(x.historyHashes)&&x.historyHashes.every(h=>typeof h==='string'))&&[x.hashes,x.fingerprints].every(o=>object(o)&&Object.values(o).every(v=>typeof v==='string'))&&(!x.semantics||object(x.semantics))
}
function storedProof(root){
 const dir=vault(root,false)
 return dir&&strictJSON(regularText(join(dir,'last-index.proof'))||'null')
}
// A pre-ledger index remains valid. A matching local receipt establishes
// when that same omission would silently discard unresolved obligations.
function ledgerIntact(root,x){
 if(!validLedger(x.documentation))return false
 try{
  const proof=storedProof(root)
  if(proof?.revision!==x.revision||!proof.documentation)return true
  if(!x.documentation)return false
  if(proof.documentation.digest===x.documentation.digest)return true
  // Do not trust an unrelated copy or broken proof over a valid ledger.
  const restored=JSON.stringify({...x,documentation:proof.documentation},null,2)+'\n'
  return !validLedger(proof.documentation)||checksum(restored)!==proof.sha256
 }catch{return !!x.documentation}
}
export function inspectIndex(root,inv,project=inv.project){
 const files=[],values={},issues=[]
 let dir
 try{dir=folder(root)}catch{issues.push('Index directory is not a regular local folder.')}
 for(const key of keys){
  const name=key+'.json',file=dir&&join(dir,name)
  const row={name,state:'Missing'}
  files.push(row)
  try{
   const st=file&&lstatSync(file,{throwIfNoEntry:false})
   if(!st)continue
   if(!st.isFile()||st.nlink!==1){row.state='Unsafe';continue}
   const x=strictJSON(readFileSync(file,'utf8'),name)
   if(x?.generatedBy!==marker){row.state=x?.generatedBy?.startsWith?.('genora-content-')?'Unsupported':'Foreign';continue}
   if(project&&x.project&&x.project!==project||x.sourceId&&inv.project&&x.sourceId!==inv.project){row.state='Foreign';continue}
   if(!valid[key](x)||typeof x.revision!=='string'||!x.revision){row.state='Invalid';continue}
   if(key==='revisions'&&!ledgerIntact(root,x)){
    issues.push('Documentation ledger is missing or inconsistent with the saved revision.')
    row.state='Invalid'
    continue
   }
   values[key]=x
   row.revision=x.revision
   row.state=x.revision===inv.revision?'Healthy':'Outdated'
  }catch(e){if(e.code==='DUPLICATE_KEY')issues.push(e.message);row.state=e instanceof SyntaxError?'Corrupted':'Unreadable'}
 }
 const payload=indexPayload(inv,project,values.revisions)
 const normalized=JSON.parse(JSON.stringify(payload))
 for(const [i,key] of keys.entries()){
  const row=files[i],obj=values[key]
  if(row.state==='Healthy'&&Object.entries(normalized[key]).some(([k,v])=>!isDeepStrictEqual(obj[k],v)))row.state='Inconsistent'
 }
 const empty=files.every(f=>f.state==='Missing')
 const mixed=new Set(files.map(f=>f.revision).filter(Boolean)).size>1
 const lock=!!dir&&!!lstatSync(join(dir,'update.lock'),{throwIfNoEntry:false})
 if(lock)issues.push('Update lock present. Verify the writer before recovery.')
 if(mixed)issues.push('Mixed index revisions. Inspect the transaction before writing.')
 if(!empty)for(const r of files)if(!['Healthy','Outdated'].includes(r.state))issues.push(r.name+' · '+r.state)
 const blocked=issues.length>0
 const state=lock?'Locked':mixed?'Mixed revisions':blocked?'Needs attention':empty?'Not created':files.some(f=>f.state==='Outdated')?'Outdated':'Healthy'
 const preview=values.index&&(!values.revisions||values.index.revision===values.revisions.revision)&&files[0].state==='Outdated'
  ?previewIdentity(inv,values):{}
 return {values,report:{state,files,issues,blocked,...preview,revision:inv.revision,action:blocked?'Preserve the source and inspect recovery options.':empty?'Create an index only when authorized.':state==='Outdated'?'Review the source changes before syncing.':'No repair needed.'}}
}
export function diff(root,inv,old=read(join(folder(root),'revisions.json'))){
 if(!old)return {newProject:true,changed:[],removed:[],impacted:[]}
 if(old.sourceId&&inv.project&&old.sourceId!==inv.project)throw Error('Indeks berasal dari proyek lain.')
 const current=new Map(inv.entries.map(x=>[x.id,x]))
 return {newProject:false,previous:old.revision,added:inv.entries.filter(x=>!Object.hasOwn(old.hashes,x.id)).map(x=>x.id),semantic:old.semantics&&inv.semantics?compare(old.semantics,inv.semantics):undefined,
  changed:inv.entries.filter(x=>x.hash!==old.hashes[x.id]).map(x=>x.id),
  removed:Object.keys(old.hashes).filter(id=>!current.has(id)),
  impacted:inv.entries.filter(x=>x.fingerprint!==old.fingerprints[x.id]).map(x=>x.id)}
}
// Windows can temporarily deny an atomic replacement while a reader holds the
// previous index. Recheck ownership and contents after every wait. Never unlink
// the destination to work around a sharing violation.
export function replaceIndex(tmp,file,prior,rename=renameSync,platform=process.platform){
 for(let attempt=0;;attempt++){
  if(regularText(file)!==prior)throw Error('Indeks diubah oleh proses lain')
  try{return rename(tmp,file)}
  catch(error){
   if(platform!=='win32'||!['EPERM','EBUSY','EACCES'].includes(error.code)||attempt>=5)throw error
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,10*2**attempt)
  }
 }
}
function indexText(inv,project,data){
 return JSON.stringify({generatedBy:marker,project,sourceId:inv.project,revision:inv.revision,...data},null,2)+'\n'
}
// A single local proof for the most recent publication, never a second index.
// Accept a parent only when it reproduces the entire original revisions file.
export function parentProof(root,inv,project){
 try{
  const proof=storedProof(root)
  if(proof?.revision!==inv.revision||proof.previousRevision!==undefined&&typeof proof.previousRevision!=='string')return
  const data=indexPayload(inv,project,{revision:proof.previousRevision}).revisions
  if(proof.documentation&&validLedger(proof.documentation))data.documentation=proof.documentation
  if(checksum(indexText(inv,project,data))===proof.sha256){
   inv.restoredDocumentation=proof.documentation
   return proof.previousRevision
  }
 }catch{/* Missing or damaged proof cannot establish lineage. */}
}
export function persist(root,inv,project,{preview=false,beforeWrite,recovery}={}){
 const dir=folder(root)
 const {values,report}=inspectIndex(root,inv,project)
 if(!report.blocked&&!inv.integrity?.blocked&&inv.delta&&inv.delta.previous!==values.revisions?.revision&&values.revisions?.revision!==inv.revision)throw Error('Index revision changed. Refresh before saving.')
 if(report.blocked&&!recovery)throw Error((report.files.some(r=>r.state==='Foreign')?'Indeks berasal dari proyek lain. ':'')+report.issues.join(' · '))
 const old=values.revisions||(recovery?.parent?{revision:recovery.parent}:undefined)
 const files=indexPayload(inv,project,old)
 const state=inv.restoredDocumentation||nextDocumentation(inv,old,diff(root,inv,old?.hashes?old:null))
 if(state)files.revisions.documentation=state
 const changes=[],all=[]
 for(const [key,data] of Object.entries(files)){
  const file=join(dir,key+'.json')
  const before=values[key]
  const content=indexText(inv,project,data)
  const prior=recovery?regularText(file):before?readFileSync(file,'utf8'):null
  if(recovery&&prior!==recovery.get(key)||!recovery&&prior!==null&&!isDeepStrictEqual(strictJSON(prior),before))throw Error('Index changed during preparation')
  const row={key,file,content,prior}
  all.push(row)
  if(prior!==content)changes.push(row)
 }
 const targets=changes.map(x=>x.file)
 if(preview)return targets
 beforeWrite?.(targets)
 safeDirectory(dir)
 const lock=join(dir,'update.lock'),id=randomUUID()
 const owner=JSON.stringify({id,pid:process.pid,host:hostname(),created:new Date().toISOString(),revision:inv.revision})
 durable(lock,owner)
 const done=[],created=[]
 let clean=true
 function assertCurrent(){
  if(readFileSync(lock,'utf8')!==owner)throw Error('Update lock changed')
  for(const x of all){
   const current=regularText(x.file)
   if(current!==(done.includes(x)?x.content:x.prior))throw Error('Indeks diubah oleh proses lain')
  }
  inv.verifySource?.()
 }
 try{
  assertCurrent()
  if(!changes.length)return 0
  let receipt
  if(report.removals?.length){
   const dir=safeDirectory(join(vault(root),'history'))
   receipt=join(dir,id+'.json')
   const data=JSON.stringify({id,project,at:new Date().toISOString(),previous:old?.revision,revision:inv.revision,changes:report.removals})
   durable(receipt,data)
   if(regularText(receipt)!==data)throw Error('Failed to verify history receipt')
  }
  if(recovery){
   const location=safeDirectory(join(vault(root),'quarantine-'+id))
   for(const x of all)if(x.prior!==null){
    const file=join(location,x.key+'.json')
    durable(file,x.prior)
    if(regularText(file)!==x.prior)throw Error('Cannot verify quarantine')
   }
   recovery.quarantine=location
  }
  const folder=safeDirectory(join(safeDirectory(join(dir,'transactions')),id))
  const items=changes.map(x=>({key:x.key,prior:x.prior===null?null:checksum(x.prior),next:checksum(x.content)}))
  durable(join(folder,'plan.json'),JSON.stringify({id,project,previous:old?.revision,revision:inv.revision,items}))
  for(const x of changes){
   x.tmp=join(folder,x.key+'.next')
   if(x.prior!==null)durable(join(folder,x.key+'.prior'),x.prior)
   durable(x.tmp,x.content)
   created.push(x.tmp)
  }
  assertCurrent()
  for(const x of changes){
   if(readFileSync(x.tmp,'utf8')!==x.content)throw Error('Staged index changed')
   replaceIndex(x.tmp,x.file,x.prior)
   done.push(x)
  }
  assertCurrent()
  if(recovery){
   const checked=inspectIndex(root,inv,project).report
   if(checked.files.some(f=>f.state!=='Healthy'))throw Error('Recovered files failed validation')
  }
  const proof=join(vault(root),'last-index.proof')
  const previousProof=regularText(proof),pending=proof+'.'+id
  const metadata=JSON.stringify({revision:inv.revision,previousRevision:files.revisions.previousRevision,documentation:files.revisions.documentation,sha256:checksum(all.find(x=>x.key==='revisions').content)})
  durable(pending,metadata)
  created.push(pending)
  if(regularText(pending)!==metadata)throw Error('Revision proof changed')
  assertCurrent()
  durable(join(folder,'committed'),inv.revision)
  if(receipt){
   durable(receipt+'.committed',checksum(regularText(receipt)))
   inv.historyReceipt=receipt
  }
  try{replaceIndex(pending,proof,previousProof)}
  catch(error){
   if(receipt){unlinkSync(receipt+'.committed');delete inv.historyReceipt}
   throw error
  }
  // Remove temporary copies only after a verified commit.
  for(const x of changes)if(x.prior!==null)created.push(join(folder,x.key+'.prior'))
  created.push(join(folder,'committed'),join(folder,'plan.json'))
 }catch(error){
  try{
   for(const x of done.reverse()){
    if(!read(x.file)||readFileSync(x.file,'utf8')!==x.content)throw Error('Concurrent edit detected. Preserve the journal for recovery.')
    if(x.prior===null)unlinkSync(x.file)
    else{durable(x.tmp,x.prior);replaceIndex(x.tmp,x.file,x.content)}
   }
  }catch(rollback){clean=false;throw new AggregateError([error,rollback],'Rollback incomplete. Inspect recovery before retrying.')}
  throw error
 }finally{
  if(clean&&existsSync(lock)&&readFileSync(lock,'utf8')===owner){
   for(const file of created)if(existsSync(file))unlinkSync(file)
   const tx=join(dir,'transactions',id)
   if(existsSync(tx))try{rmdirSync(tx)}catch{/* Retain incomplete transaction data. */}
   unlinkSync(lock)
  }
 }
 return changes.length
}
export function lookup(inv,id){
 const target=inv.entries.find(x=>x.id===id)
 if(!target)throw Error('ID tidak ditemukan '+id)
 const scope=new Set([id])
 // Descend the feature's own branches without crossing over into unrelated features.
 for(const {from,to,field} of inv.links)if(to===id&&['featureId','featureIds'].includes(field))scope.add(from)
 const relevant=new Set(scope)
 for(const {from,to} of inv.links)if(scope.has(from)||scope.has(to)){relevant.add(from);relevant.add(to)}
 if(inv.nodes?.has(id)&&inv.entries.some(x=>x.type==='implementations')){
  const impact=changeScope({architectureVersion:inv.architecture?.version},inv,[id])
  for(const [k,ids] of Object.entries(impact))if(k!=='domains'&&k!=='code')for(const linked of ids)relevant.add(linked)
 }
 const details=new Set(relevant)
 for(const {from,to,field} of inv.links){
  if(details.has(from)&&['design','actual','before','evidenceIds'].includes(field))relevant.add(to)
  if(details.has(to)&&['caseId','targetId','actionId','actionIds','relatedIds'].includes(field))relevant.add(from)
 }
 for(const {from,to,field} of inv.links)if(relevant.has(from)&&['evidenceIds','regressionCaseId'].includes(field))relevant.add(to)
 const related=inv.entries.filter(x=>relevant.has(x.id)&&x.id!==id).map(({id,type,name,source,code,codeFiles})=>({id,type,name,source,code,codeFiles}))
 return {...target,related,links:inv.links.filter(x=>relevant.has(x.from)&&relevant.has(x.to))}
}

// All read-only projections keep the same baseline and dependency closure.
export function inspectDelta(root,inv,{strict=false}={}){
 const {values,report}=inspectIndex(root,inv)
 inv.integrity=report
 baseline(inv,values.revisions)
 for(const message of report.issues)if(!inv.warnings.includes(message))inv.warnings.push(message)
 if(strict&&report.blocked)throw Error(report.issues.join(' · '))
 const delta=diff(root,inv,values.revisions||null)
 inv.delta=delta
 return {delta,changes:[...new Set([...delta.changed,...delta.removed,...delta.impacted])]}
}

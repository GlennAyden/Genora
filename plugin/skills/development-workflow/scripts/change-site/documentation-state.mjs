import {createHash} from 'node:crypto'
import {dirname,join} from 'node:path'
import {lstatSync} from 'node:fs'
import {currentEdits,projectPath} from './repo-revision.mjs'
import {documentFacts} from './document-facts.mjs'

// Keep the input model and proof out of the public Studio projection.
const contexts=new WeakMap()
const seal=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const dict=x=>x&&typeof x==='object'&&!Array.isArray(x)
const id=k=>/^[\w-]{1,160}$/.test(k)
const sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)
const hashes=x=>dict(x)&&Object.entries(x).every(([k,v])=>id(k)&&sha(v))
const source=p=>typeof p==='string'&&projectPath(p)&&p.length<=1024
export function validLedger(x){
 if(x===undefined)return true
 if(!dict(x))return false
 const {digest,...body}=x
 return x.version===1&&sha(digest)&&digest===seal(body)&&hashes(x.facts)&&hashes(x.prose)&&dict(x.retired)&&Object.entries(x.retired).every(([k,v])=>id(k)&&/^[0-9a-f]{16,64}$/.test(v))
  &&(x.base==null||/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(x.base))
  &&dict(x.code)&&Object.entries(x.code).every(([p,v])=>source(p)&&sha(v))
  &&Array.isArray(x.pending)&&x.pending.every(p=>dict(p)&&source(p.path)&&['review','unmapped'].includes(p.status)&&
   (p.original===undefined||sha(p.original))&&(p.added===undefined||p.added===true))
  &&Array.isArray(x.removed)&&x.removed.every(id)&&Array.isArray(x.history)&&x.history.every(e=>dict(e)&&source(e.path)&&typeof e.revision==='string'&&['review','unmapped','resolved','exempt'].includes(e.status))
}
export function observeDocuments(m,inv,texts,files){
 const prose=Object.create(null),facts=documentFacts(m,{...inv,texts,prose})
 const code=Object.fromEntries(files.filter(r=>source(r.path)&&sha(r.hash)).map(r=>[r.path,r.hash]))
 contexts.set(inv,{m,facts,prose,code})
 return inv
}
export function documentContext(inv){return contexts.get(inv)}
export function baseline(inv,old){
 const ctx=contexts.get(inv)
 if(ctx){ctx.previous=old?.documentation;ctx.hashes=old?.hashes}
}
export function meaningfulIds(inv){
 const changed=new Set(),ctx=contexts.get(inv),old=ctx?.previous
 if(old)for(const [id,fact] of Object.entries(ctx.facts)){
  if(old.facts[id]!==fact||ctx.prose[id]&&old.prose[id]!==ctx.prose[id])changed.add(id)
 }
 return changed
}
export function documentScope(inv){
 const ctx=contexts.get(inv)
 return ctx?currentEdits(dirname(inv.root),{base:ctx.previous?.base}):{state:'unavailable',comparison:'unavailable',changes:[],files:[],docs:[]}
}
// The last transition is authoritative. Re-evaluate the current decision
// against this checkout instead of treating a past exemption as a new baseline.
export function activeExemptions(old){
 const active=new Map()
 for(const row of old?.history||[]){
  if(row.status==='exempt')active.set(row.path,row)
  else active.delete(row.path)
 }
 return active
}

// Removing an untracked addition can leave no Git row at all. Only close
// the original addition when the comparison is available and the path is
// really absent. A link, an ignored replacement or an unreadable tree is not proof.
export function revertedAddition(inv,pending,observed,change){
 if(!pending?.added||!['unmapped','resolved'].includes(pending.status)||pending.original||!source(pending.path)||
  observed?.state!=='available'||!['same','advanced','diverged'].includes(observed.comparison)||
  change&&change.state!=='deleted')return false
 try{
  let dir=dirname(inv.root)
  for(const segment of pending.path.replaceAll('\\','/').split('/')){
   dir=join(dir,segment)
   const st=lstatSync(dir,{throwIfNoEntry:false})
   if(!st)return true
   if(!st.isDirectory()||st.isSymbolicLink())return false
  }
 }catch{/* Preserve unresolved observations on access errors. */}
 return false
}
export function ledger(inv,scope,rows,removed){
 const ctx=contexts.get(inv),old=ctx.previous
 const {facts,prose,code}=ctx
 const pending=[],history=[...old?.history||[]],prior=new Map(old?.pending.map(r=>[r.path,r]))
 const exemptions=activeExemptions(old)
 const added=new Set((scope.changes||[]).filter(c=>c.state==='added').map(c=>c.path))
 const add=(path,status,extra)=>history.push({path,status,revision:inv.revision,...extra})
 for(const {path,status,decisionId,owners} of rows){
  const last=prior.get(path),waiver=exemptions.get(path)
  const original=last?last.original:waiver?waiver.original:old?.code[path]
  if(status==='unmapped'||status==='review'){
   const addition=status==='unmapped'&&!original&&(last?.added||added.has(path))
   pending.push({path,status,original,...addition?{added:true}:{}})
   if(last?.status!==status)add(path,status)
  }else if(status==='exempt'){
   if(waiver?.decision!==decisionId||old?.code[path]!==code[path])
    add(path,'exempt',{decision:decisionId,original,owners})
  }else if(last||waiver)add(path,'resolved')
  prior.delete(path)
  exemptions.delete(path)
 }
 for(const [path,last] of prior)add(path,'resolved',last.added?{added:true}:undefined)
 for(const path of exemptions.keys())add(path,'resolved')
 const base=scope.comparison==='unavailable'?old?.base:scope.head
 const priorHash=k=>old?.facts[k]||old?.retired[k]||ctx.hashes?.[k]
 const retired=Object.fromEntries([...removed].filter(k=>id(k)&&priorHash(k)).map(k=>[k,priorHash(k)]))
 const body={version:1,base,code,facts,prose,pending,removed:[...removed].filter(id),retired,history}
 return {...body,digest:seal(body)}
}

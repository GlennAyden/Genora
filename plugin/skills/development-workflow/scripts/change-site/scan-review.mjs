import {createHash} from 'node:crypto'
import {lstatSync,realpathSync} from 'node:fs'
import {basename,dirname,resolve} from 'node:path'
import {ledger,outcomes} from './relationship-ledger.mjs'
import {strictJSON} from './strict-json.mjs'
import {discoveryReader} from './test-sources.mjs'

// Review one edge at a time. Keys identify a pair, fingerprints pin the evidence
// that led to the suggestion. A decision never constitutes execution evidence.
const hash=value=>createHash('sha256').update(JSON.stringify(value,(_,v)=>
 v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)).digest('hex')
// Identify only supporting sources, never the current cluster number or UI text.
// For repositories without an assigned ID, bind the decision to this checkout.
export function journeyRevision(scan,root){
 const project=scan.projectId||hash(resolve(root))
 const tables=new Map([...(scan.database?.entities||[]),...(scan.database?.declarations||[])]
  .map(t=>[JSON.stringify([t.source,t.name]),hash([t.columns,t.primaryKey,t.basis,t.dropHistory])]))
 const digests=new Map(scan.syntax.symbols.filter(s=>s.kind==='module').map(s=>[s.path,s.fileHash||s.behaviorHash]))
 const mounts=new Map()
 for(const e of scan.endpoints||[]){
  if(!e.registration?.mounts?.length)continue
  for(const method of e.methods||[]){
   const k=JSON.stringify([e.source,method,e.route])
   if(!mounts.has(k))mounts.set(k,[])
   mounts.get(k).push(e.registration.mounts.map(m=>[m.path,m.line,m.prefix,digests.get(m.path)]))
  }
 }
 const operationMounts=new Map()
 for(const op of scan.operations||[]){
  const evidence=mounts.get(JSON.stringify([op.source,op.method,op.path]))
  if(evidence)operationMounts.set(op.id,hash(evidence))
 }
 return (ids,nodes)=>hash([project,ids.map(id=>{
  const node=nodes.get(id),file=node.source?.split('#')[0].replace(/:\d+(?::\d+)?$/,'')
  return [id,node.kind,node.confidence,node.action,node.columns,digests.get(file),
   node.kind==='table'?tables.get(JSON.stringify([file,node.label])):undefined,
   ...operationMounts.has(id)?[operationMounts.get(id)]:[]]
 })])
}
function proposalFacts(proposal){
 if(!proposal?.journey)return proposal
 const {journey,...rest}=proposal
 return {...rest,journey:{revision:journey.revision,shared:journey.shared,truncated:journey.truncated,
  journeys:journey.journeys.map(j=>JSON.stringify(j)).sort()}}
}
export function localReviewJSON(path,label='decisions'){
 if(!path||typeof path!=='string'||/^[\\/]{2}/.test(path))throw Error('Use a local input file.')
 const file=resolve(path)
 let data
 try{
  if(/^[a-zA-Z][\w+.-]*:\/\//.test(path))throw Error()
  const ancestors=[]
  for(let dir=file;dirname(dir)!==dir;dir=dirname(dir))ancestors.push(dir)
  for(const part of ancestors.reverse())if(lstatSync(part).isSymbolicLink())throw Error()
  if(realpathSync.native(file)!==file)throw Error()
  const bytes=discoveryReader(dirname(file),{bytes:true})(basename(file))
  data=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
 }catch{throw Error('Use a readable, regular UTF-8 '+label+' file of at most 512 KiB without links.')}
 try{return strictJSON(data)}catch{throw Error('Use valid JSON without duplicate keys for '+label+'.')}
}
export function readDecisions(path){
 if(path===undefined)return []
 const rows=localReviewJSON(path)
 ledger(rows)
 return rows
}

export function reviewRelationships(scan,decisions=[],projectId=scan.projectId,root){
 const scope=projectId?undefined:root?hash(resolve(root)):scan.relationshipReview?.scope
 const remaining=ledger(decisions),items=[],counts={pending:0,stale:0,accepted:0,rejected:0}
 const features=new Map((scan.features||[]).map(f=>[f.id,hash([f.name,[...f.sources||[]].sort(),[...f.routes||[]].sort()])]))
 const operations=new Map((scan.operations||[]).map(op=>[op.id,[op.method,op.path,op.source]]))
 // Permit a second review of the same in-memory scan without promoting accepted
 // links to source records or losing previously dismissed suggestions.
 const prior=new Map()
 for(const item of scan.relationshipReview?.items||[]){
  const id=item.kind+'\0'+(item.id??item.path)
  if(!prior.has(id))prior.set(id,[])
  prior.get(id).push(item.featureId)
 }
 for(const r of scan.relationships){
  if(r.kind!=='test'&&r.kind!=='endpoint')continue
  const test=r.kind==='test',ref=test?r.path:r.id
  const inferred=test&&r.basis==='candidate'
  const assigned=new Set(inferred?[]:r.featureIds)
  const proposals=new Map((r.proposals||[]).map(p=>[p.featureId,p]))
  const candidates=new Set([...(r.candidateIds||[]),...(inferred?r.featureIds||[]:[]),...(prior.get(r.kind+'\0'+ref)||[])])
  if(!candidates.size)continue
  const pending=[],confirmed=[]
  for(const featureId of candidates){
   if(assigned.has(featureId)||!features.has(featureId))continue
   if(Array.isArray(r.proposals)&&!proposals.has(featureId)&&
      !r.candidateIds?.includes(featureId)&&!(inferred&&r.featureIds?.includes(featureId)))continue
   const proposal=proposals.get(featureId)
   const key='REL-'+hash([r.kind,ref,featureId]).slice(0,32)
   const fingerprint=hash([key,projectId||scope,features.get(featureId),test?null:operations.get(ref),r.basis,r.reason,r.evidenceHash,proposalFacts(proposal)])
   const decision=remaining.get(key)
   remaining.delete(key)
   const status=!decision?'pending':decision.fingerprint===fingerprint?decision.status:'stale'
   counts[status]++
   const item={key,fingerprint,kind:r.kind,...(test?{path:ref}:{id:ref}),featureId,status}
   if(proposal?.classification)item.classification=proposal.classification
   if(status==='stale')item.previous={status:decision.status,fingerprint:decision.fingerprint}
   if(outcomes.includes(status)){
    item.origin='decision'
    item.actor=decision.actor.trim()
    item.reason=decision.reason.trim()
    if(status==='accepted')confirmed.push(featureId)
   }else pending.push(featureId)
   items.push(item)
  }
  r.candidateIds=pending
  if(confirmed.length)r.confirmedFeatureIds=confirmed
  else delete r.confirmedFeatureIds
 }
 // Decisions outside this scope stay dormant, including links since recorded
 // explicitly. Never echo their notes or apply them to another suggestion.
 const next=items.find(item=>item.status==='pending'||item.status==='stale')
 scan.relationshipReview={items,counts,...scope&&items.length?{scope}:{},unmatched:[...remaining.keys()],
  ...(next?{template:{key:next.key,fingerprint:next.fingerprint,status:'',actor:'',reason:''}}:{})}
 return scan
}

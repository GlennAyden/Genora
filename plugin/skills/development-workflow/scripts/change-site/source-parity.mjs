import {createHash} from 'node:crypto'
import {discoveryPath,discoveryReader} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'

const sha256=data=>createHash('sha256').update(data).digest('hex')

// Parse only immutable-looking Git blob references. Never fetch a URL, interpolate
// a revision in a command or expose a private path in the scan projection.
function blob(ref){
 if(typeof ref!=='string'||ref.length>4096)return
 const match=/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/blob\/([0-9a-f]{7,64})\/([^?#\\]+)/i.exec(ref)
 if(!match)return
 let path
 try{path=decodeURIComponent(match[2])}catch{return}
 if(!discoveryPath(path)||!sourceAllowed(path,'checkpoint'))return
 return {revision:match[1].toLowerCase(),path}
}
export function checksums(bytes){
 const actual=sha256(bytes)
 // Do not strip BOMs or change lone CRs, malformed UTF-8 or binary content.
 if(bytes.includes(0))return {actual}
 const text=bytes.toString('utf8')
 if(!Buffer.from(text).equals(bytes)||/[\x01-\x08\x0b\x0e-\x1f]|\r(?!\n)/.test(text))return {actual}
 const lf=text.replaceAll('\r\n','\n')
 return {actual,normalized:sha256(lf),crlf:sha256(lf.replaceAll('\n','\r\n'))}
}

// Evidence remains immutable. Matching bytes do not verify repository provenance,
// runtime execution or the commit currently checked out.
export function sourceParity(root,files=[],model={}){
 const counts={exact:0,equivalent:0,changed:0,missing:0,unknown:0,unreadable:0,conflict:0}
 const items=[],limits=new Set(),cache=new Map(),paths=new Set(files)
 let read
 function compare(e,row){
  const ref=blob(e.ref)
  if(!ref){limits.add('Only safe GitHub blob paths with a commit ID can be compared.');return 'unknown'}
  Object.assign(row,ref)
  const expected=typeof e.sha256==='string'?e.sha256.toLowerCase():''
  if(/^[a-f0-9]{64}$/.test(expected))row.expected=expected
  const revision=typeof e.revision==='string'?e.revision.toLowerCase():''
  if(/^[a-f0-9]{7,64}$/.test(revision)&&!revision.startsWith(ref.revision)&&!ref.revision.startsWith(revision)){
   row.recordedRevision=revision
   return 'conflict'
  }
  if(!root){limits.add('No checkout supplied for source comparison.');return 'unknown'}
  if(!row.expected){limits.add('Some source records lack a SHA-256 digest.');return 'unknown'}
  if(!paths.has(ref.path)){
   limits.add('Missing paths are absent from the scanned inventory only.')
   return 'missing'
  }
  if(!cache.has(ref.path)){
   try{
    read??=discoveryReader(root,{bytes:true})
    cache.set(ref.path,checksums(read(ref.path)))
   }catch(error){
    limits.add(['BUDGET','FILE_LIMIT'].includes(error.code)?'Source comparison reached a read limit.':'Some source files could not be read safely.')
    cache.set(ref.path,null)
   }
  }
  const digests=cache.get(ref.path)
  if(!digests)return 'unreadable'
  row.actual=digests.actual
  if(digests.normalized)row.normalized=digests.normalized
  if(row.actual===expected)return 'exact'
  if(expected===digests.normalized||expected===digests.crlf)return 'equivalent'
  return 'changed'
 }
 for(const evidence of model.evidence||[]){
  if(evidence.kind!=='source')continue
  const row={id:evidence.id,targetId:evidence.targetId}
  row.status=compare(evidence,row)
  counts[row.status]++
  items.push(row)
 }
 return {items,counts,limits:[...limits]}
}

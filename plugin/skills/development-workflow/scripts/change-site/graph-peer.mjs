import {realpathSync} from 'node:fs'
import {resolve,parse,basename} from 'node:path'
import {checksum} from './checkpoints.mjs'
import {detectProject} from './project-entry.mjs'
import {loadProject} from './project-workflow.mjs'
import {within} from './source-policy.mjs'

// Only the supplied peer is consulted. Project data cannot add another root.
// These are documented contract references, never cross-process runtime calls.
export function peerContract(root,loaded,id,peer){
 if(!loaded||!id)return {status:'select a recorded operation'}
 const endpoint=loaded.m.endpoints?.find(e=>e.id===id)
 if(!endpoint?.method||!endpoint.path)return {status:'select a recorded operation'}
 if(typeof peer!=='string'||!peer.trim())throw Error('Specify one local peer root.')
 const path=resolve(peer)
 if(path===parse(path).root||basename(path)==='.room'||/^[/\\]{2}/.test(path)||realpathSync(path)!==path||
   within(root,path)||within(path,root))throw Error('Select a distinct, non-overlapping local peer root without links.')
 const info=detectProject(path)
 if(!info.source||info.root!==path)return {status:'peer documentation unavailable'}
 const remote=loadProject(info.source)
 const side=(base,source)=>({root:checksum(base),project:source.m.id,revision:source.inv.revision,operation:id})
 const result={local:side(root,loaded),peer:side(path,remote),scope:'Recorded operations only. No runtime evidence.'}
 const targets=(remote.m.endpoints||[]).filter(op=>op.id===id)
 const target=targets[0]
 result.status=targets.length!==1?'no unique peer operation':
  target.method?.toUpperCase()!==endpoint.method.toUpperCase()||target.path!==endpoint.path?'contract mismatch':
  ['request','response'].some(k=>target[k]&&endpoint[k]&&target[k]!==endpoint[k])?'review schema':
  'matching operation'
 loaded.inv.verifySource()
 remote.inv.verifySource()
 return result
}

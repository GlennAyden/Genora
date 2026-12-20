import {realpathSync} from 'node:fs'
import {pathInfo} from './file-identity.mjs'
import {walkSources} from './route-scan-files.mjs'
import {scanScope} from './scan-scope.mjs'
import {discoveryReader} from './test-sources.mjs'
import {scanEngineDigest,scopeKey,scanHashPaths} from './scan-incremental.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {signature} from './syntax-analysis.mjs'
import {checksum} from './checkpoints.mjs'
const hash=x=>checksum(JSON.stringify(x))

// A warm lookup still authenticates its inputs. Avoid using file timestamps
// as revisions, and do not inspect file bodies from other products.
export function graphInputs(root,opts={},sourceRevision){
 try{
  const base=realpathSync(root),stat=pathInfo(base)
  if(!stat?.isDirectory()||!stat.ino)return {state:'unverified root'}
  const inventory=[],limits=new Set()
  walkSources(base,p=>inventory.push(p),()=>{},limits,{include:()=>false})
  if(limits.size||inventory.length>10000)return {state:'incomplete inventory'}
  const selected=scanScope(inventory,opts.model||{},opts.products||[],base)
  const read=discoveryReader(base,{bytes:true,byteLimit:32*1024*1024}),hashes=Object.create(null)
  if(selected.files.some(file=>!sourceAllowed(file,'checkpoint')))return {state:'protected selection'}
  for(const file of scanHashPaths(selected.files,inventory,opts,selected.priority))hashes[file]=checksum(read(file))
  const project=hash([base,String(stat.dev),String(stat.ino),String(stat.birthtimeNs??stat.birthtimeMs)])
  const scope=hash([scopeKey(opts),sourceRevision,opts.model,opts.caseInfo,opts.products||[]])
  const sources=hash([inventory.sort(),hashes])
  const policy=hash([selected.files.slice().sort(),selected.report.inventory])
  return {state:'ready',identity:{project,scope,sources,policy,parser:signature,engine:scanEngineDigest()},hashes}
 }catch{return {state:'unverified input'}}
}

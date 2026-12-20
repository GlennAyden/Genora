import {sameIdentity,pathInfo,handleInfo} from './file-identity.mjs'
import {openSync,closeSync,readFileSync,constants} from 'node:fs'
import {createHash} from 'node:crypto'
import {strictJSON} from './strict-json.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {discoveryPath} from './test-sources.mjs'

// A snapshot can describe files it deliberately omitted. The list never
// authorizes reads, changes product selection or suppresses a present file.
export function readScopeManifest(path){
 if(path===undefined)return
 const fail=()=>{throw Error('Use a local scope manifest with version 1, kind "snapshot" and excluded project-relative file paths (max 512 KiB).')}
 let fd
 try{
  const before=pathInfo(path)
  if(!before.isFile()||before.nlink!==1||before.size>524288)fail()
  fd=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW||0))
  const check=handleInfo(fd)
  if(!check.isFile()||check.nlink!==1||!sameIdentity(check,before)||check.size!==before.size)fail()
  const body=readFileSync(fd,'utf8')
  const data=strictJSON(body.replace(/^\uFEFF/,''))
  if(data?.version!==1||data.kind!=='snapshot'||!Array.isArray(data.excluded)||data.excluded.length>5000||
   Object.keys(data).some(k=>!['version','kind','excluded'].includes(k)))fail()
  const excluded=new Set()
  for(const name of data.excluded){
   if(typeof name!=='string'||!discoveryPath(name)||!sourceAllowed(name,'checkpoint')||excluded.has(name))fail()
   excluded.add(name)
  }
  return {kind:data.kind,excluded,digest:createHash('sha256').update(body).digest('hex')}
 }catch{fail()}finally{if(fd!==undefined)closeSync(fd)}
}

export function excludedImport(key,fromTest){
 const safe=key.replace(/(^|\/)(dist|build|out|target|deriveddata|obj|generated|coverage)\//i,'$1output-source/')
 if(safe===key||!discoveryPath(safe)||!sourceAllowed(safe,'checkpoint'))return
 const compiled=/(?:^|\/)(?:dist|build|out|target|deriveddata|obj)\//i.test(key)
 if(fromTest&&compiled&&/\.(?:[cm]?js|json|html|css|wasm)$/i.test(key))
  return {status:'unsupported',reason:'Test references a build output. Artifact not inspected.',reasonCode:'build-output'}
 return {status:'unsupported',reason:'Excluded output referenced by a source module. Review the producer.',reasonCode:compiled?'runtime-output':'generated-output'}
}

const types={
 'build-output':'build', 'runtime-output':'runtimeBuild','generated-output':'generated',
 'outside-products':'outsideProduct','snapshot-excluded':'omitted','not-inspected':'unexamined',
 'filtered-path':'protected','unconfigured-alias':'unexamined','external':'external',
 'not-in-inventory':'missing','multiple-targets':'ambiguous','cross-product':'source',local:'source'
}
export const dependencyClass=hit=>types[hit.reasonCode]||'unexamined'
export function scopeSummary(scan,manifest){
 const {dependencies:d,routeBudget:b,testBudget:t,products:p}=scan
 const counts=d.classification
 const unexamined=(b.oversized||0)+(b.exhausted||0)+(b.unreadable||0)+(b.parseFailures||0)
 const artifactReferences=counts.build+counts.runtimeBuild
 return {mode:manifest?'snapshot':'checkout',products:p.mode,selected:p.selected,excluded:p.excluded,
  ...(manifest?{manifest:{digest:manifest.digest,declaredOmissions:manifest.excluded.size}}:{}),
  sources:{unexamined,modules:scan.callGraph?.modules,protected:b.protectedEntries,hardlinks:b.hardlinks},
  tests:{unexamined:t.filesSkipped,unresolved:t.unresolvedImports},
  dependencies:counts,artifacts:{references:artifactReferences,inspected:false,
   status:artifactReferences?'not verified':'no reference observed'},
  truncated:!!d.truncated}
}

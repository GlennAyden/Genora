import {sameIdentity,pathInfo,handleInfo} from './file-identity.mjs'
// One bounded repository walk for route, test and architecture candidates.
// Inspect regular files only. The caller decides which bodies to open.
import {closeSync,constants,opendirSync,openSync,readSync,realpathSync} from 'node:fs'
import {join,relative} from 'node:path'

const reserved=/^(?:\.|node_modules$|vendor$|bower_components$|pods$|__pycache__$|venv$)/i
const protectedName=/^(?:credentials?|secrets?|(?:[\w-]+-)?signing-secret)(?:[._-]|$)/i
export const excludedSourceName=name=>reserved.test(name)||protectedName.test(name)
const output=/^(?:private|backups?|generated|target|out|dist|build|obj|deriveddata|coverage)$/i
const maxEntries=50000,maxDepth=32,maxBytes=1024*1024,maxTotal=128*maxBytes

// Only reserve output/ at a checkout or product root. In particular,
// src/app/output/ is a URL, and apps/output/ can be a product in its own right.
const builds=/^(?:(?:(?:apps|applications|products|packages|services|tools)\/[^/]+|web|frontend|backend|desktop|mobile|android|ios|[^/]+-extension)\/)?output\//i
const reports=/(?:^|\/)(?:playwright-report|test-results)(?:[-_.][^/]+)?\//i
export function generatedPath(path){
 if(builds.test(path))return true
 const report=reports.exec(path)
 return !!report&&!/(?:^|\/)(?:app|pages|routes)(?:\/|$)/i.test(path.slice(0,report.index))
}

// Discover paths first so a large unrelated subtree cannot consume the read
// budget before the sources already linked to the product are considered.
export function walkSources(root,onFile,inspect,limits,{priority=[],include=()=>true,byteLimit=maxTotal}={}){
 const base=realpathSync.native(root)
 let entries=0
 const omitted={reserved:0,links:0,generated:0}
 const pending=[]
 const budget={omitted,maxBytes:Math.min(maxTotal,byteLimit),maxFileBytes:maxBytes,bytesRead:0,read:0,priorityRead:0,excluded:0,hardlinks:0,protectedEntries:0,oversized:0,exhausted:0,unreadable:0,parseFailures:0}
 function read(file,stat,rank){
  if(stat.size>maxBytes||budget.bytesRead+stat.size>budget.maxBytes){
   if(stat.size>maxBytes)budget.oversized++
   else budget.exhausted++
   limits.add('Some source text was skipped at the 1 MiB file or 128 MiB scan limit.')
   return ''
  }
  let fd
  try{
   fd=openSync(file,constants.O_RDONLY|(constants.O_NOFOLLOW||0))
   const now=handleInfo(fd)
   if(now.nlink>1){budget.hardlinks++;return ''}
   if(!now.isFile()||now.nlink!==1||!sameIdentity(now,stat)||now.size!==stat.size||(now.mtimeNs??now.mtimeMs)!==(stat.mtimeNs??stat.mtimeMs))throw Error()
   budget.bytesRead+=stat.size
   const data=Buffer.alloc(now.size)
   for(let i=0;i<data.length;){
    const size=readSync(fd,data,i,data.length-i)
    if(!size)throw Error()
    i+=size
   }
   if(data.includes(0))throw Error()
   budget.read++
   if(rank===0)budget.priorityRead++
   return data.toString('utf8')
  }catch{
   budget.unreadable++
   limits.add('Some sources changed, were unreadable or contained binary data.')
   return ''
  }finally{if(fd!==undefined)closeSync(fd)}
 }
 function visit(dir,depth,prefix=''){
  if(depth>maxDepth){limits.add('Skipped directories beyond depth '+maxDepth+'.');return}
  const listing=[]
  let handle
  try{
   handle=opendirSync(dir)
   for(let entry;(entry=handle.readSync());){
    if(++entries>maxEntries){limits.add('Repository walk reached '+maxEntries+' entries.');break}
    if(reserved.test(entry.name)){omitted.reserved++;continue}
    if(entry.isSymbolicLink()){omitted.links++;continue}
    if(protectedName.test(entry.name)){budget.protectedEntries++;continue}
    if(entry.isDirectory()&&(output.test(entry.name)||generatedPath(prefix+entry.name+'/'))){omitted.generated++;continue}
    if(entry.isDirectory()||entry.isFile())listing.push(entry.name)
   }
  }catch(error){
   if(!depth)throw error
   limits.add('Some project directories were unreadable.')
  }finally{handle?.closeSync()}
  for(const name of listing.sort()){
   const file=join(dir,name)
   let stat
   try{
    stat=pathInfo(file)
    if(stat.isSymbolicLink()||realpathSync.native(file)!==file)throw Error()
   }catch{limits.add('Some paths changed or could not be resolved.');continue}
   if(stat.isDirectory()){
    if(entries<=maxEntries)visit(file,depth+1,prefix+name+'/')
    continue
   }
   if(!stat.isFile())continue
   if(stat.nlink!==1){
    if(stat.nlink>1)budget.hardlinks++
    else limits.add('Some paths changed or could not be resolved.')
    continue
   }
   const rel=relative(base,file).replaceAll('\\','/')
   onFile?.(rel)
   if(/\.(?:[cm]?[jt]sx?|vue|svelte|html)$/i.test(name)&&!/\.(?:d|generated|min)\.[^.]+$/i.test(name))
    pending.push({rel,file,stat})
  }
 }
 visit(base,0)
 const known=new Set(Array.from(typeof priority==='function'?priority():priority,p=>p.split('#')[0].replaceAll('\\','/').replace(/^\.\//,'')))
 const queues=[[],[],[],[]]
 for(const item of pending){
  const {rel}=item
  if(!include(rel)){budget.excluded++;continue}
  const rank=known.has(rel)?0:/(?:^|\/)next\.config\.[cm]?[jt]s$/.test(rel)?1:
   /(?:^|\/)(?:pages\/|(?:page|route|router|routes|[a-z]*app)\.[jt]sx?$|\+page\.svelte$)/i.test(rel)?2:3
  queues[rank].push(item)
 }
 for(const [rank,queue] of queues.entries())for(const {rel,file,stat} of queue)
  inspect(rel,()=>read(file,stat,rank),budget)
 if(budget.protectedEntries)limits.add('Discovery policy excluded '+budget.protectedEntries+' protected entries (files or directories). Their contents were not inspected.')
 if(budget.hardlinks)limits.add('Skipped '+budget.hardlinks+' hard-linked file '+(budget.hardlinks===1?'path':'paths')+'. Repository coverage is incomplete.')
 return budget
}

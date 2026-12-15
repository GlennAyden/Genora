import childProcess from 'node:child_process'
import {lstatSync} from 'node:fs'
import {basename,dirname,isAbsolute,join,resolve} from 'node:path'

const empty=state=>({state,head:null,untracked:0,deleted:0,modified:0})

// Inspect only the adjacent worktree. Never inherit a caller's alternate index,
// repository, tracing, or command configuration. No fetches or index refresh writes.
function git(cwd,args,timeout=2000){
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^GIT_/i.test(key)))
 Object.assign(env,{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',
  GIT_NO_REPLACE_OBJECTS:'1',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:''})
 return childProcess.spawnSync('git',['--git-dir=.git','--work-tree=.','--no-optional-locks','--no-pager',
  '-c','core.fsmonitor=false','-c','core.untrackedCache=false','-c','core.preloadIndex=false',...args],
 {cwd,env,windowsHide:true,encoding:'utf8',timeout,maxBuffer:2*1024*1024,stdio:['ignore','pipe','ignore']})
}

class StatusTimeout extends Error{}

// A cold Git process can time out on a busy host. Retry just once and only
// for a timeout. A new status read requires a fresh filter check. Do not
// reuse partial output or retry an unsafe configuration or a normal error.
function inspectedStatus(cwd,args){
 for(const timeout of [2000,4000]){
  const filters=git(cwd,['config','--name-only','--get-regexp','^filter\\..*\\.(clean|process)$'],timeout)
  if(filters.error?.code==='ETIMEDOUT')continue
  if(filters.error||filters.status!==1)throw Error('Git filter state is not safe to inspect.')
  const result=git(cwd,['status',...args],timeout)
  if(result.error?.code!=='ETIMEDOUT')return result
 }
 throw new StatusTimeout('Git worktree inspection timed out twice. Retry the check when the repository is available.')
}
export function repoRevision(root){
 if(typeof root!=='string'||!isAbsolute(root)||basename(resolve(root))!=='.room')return empty('not-applicable')
 const cwd=dirname(resolve(root)),unknown=empty('unavailable')
 try{
  const marker=lstatSync(join(cwd,'.git'))
  if(!(marker.isFile()||marker.isDirectory())||!lstatSync(root).isDirectory())return unknown
  const result=inspectedStatus(cwd,['--porcelain=v2','--branch','--no-ahead-behind','-z','--no-renames',
   '--untracked-files=all','--ignore-submodules=all','--','.room','docs'])
  if(result.error||result.status!==0||!result.stdout.endsWith('\0'))return unknown
  const rows=result.stdout.split('\0')
  const oid=rows.find(row=>row.startsWith('# branch.oid '))?.slice(13)
  if(oid!=='(initial)'&&!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(oid))return unknown
  const summary={...empty('available'),head:oid==='(initial)'?null:oid}
  for(const row of rows){
   if(!row||row.startsWith('# '))continue
   if(row.startsWith('? ')){
    if(row.startsWith('? .room/'))summary.untracked++
    continue
   }
   // Porcelain v2 -z preserves whitespace, newlines and literal quotes in paths.
   const entry=/^1 (..) (?:[^ ]+ ){6}(.+)$/s.exec(row)||/^u (..) (?:[^ ]+ ){8}(.+)$/s.exec(row)
   if(!entry)return unknown
   if(row.startsWith('1 ')&&entry[1].includes('D')&&/\.md(?:own|x)?$|\.markdown$/i.test(entry[2]))summary.deleted++
   else summary.modified++
  }
  return summary
 }catch{return unknown}
}

import {sourceAllowed} from './source-policy.mjs'
import {discoveryPath} from './test-sources.mjs'

export function projectPath(path,doc=false){
 if(typeof path!=='string')return false
 const p=path.replaceAll('\\','/')
 if(doc)return /^(?:\.room|docs)\/.+\.md$/i.test(p)&&sourceAllowed(p.slice(p.indexOf('/')+1),'checkpoint')
 return discoveryPath(p)&&sourceAllowed(p,'checkpoint')&&p!=='AGENTS.md'&&!p.startsWith('docs/')
}

const oid=/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
function records(result){
 if(result.error||result.status!==0||result.stdout&&!result.stdout.endsWith('\0'))throw Error('Incomplete Git response')
 return result.stdout.split('\0').slice(0,-1)
}

// Compare endpoint trees, not just the current branch since the merge base.
// This also exposes paths removed by a branch switch or a history rewrite.
function committed(root,base,head,record){
 if(base===undefined)return 'working'
 if(base!==null&&(typeof base!=='string'||!oid.test(base)))return 'unavailable'
 if(base===head)return 'same'
 if(!head)return 'unavailable'
 if(base===null){
  // A known unborn checkout has an empty tree, unlike an absent baseline.
  const paths=records(git(root,['ls-tree','--name-only','-r','-z',head,'--']))
  for(const path of paths)record(path,'added')
  return 'advanced'
 }
 if(base.length!==head.length)return 'unavailable'
 const ancestry=git(root,['merge-base','--is-ancestor',base,head])
 if(ancestry.error||![0,1].includes(ancestry.status))return 'unavailable'
 const parts=records(git(root,['diff-tree','--no-commit-id','-r','-z','--name-status','--no-ext-diff',
  '--no-textconv','--ignore-submodules=all','--find-renames=100%',base,head,'--']))
 for(let i=0;i<parts.length;){
  const code=parts[i++],path=parts[i++]
  if(!path)return 'unavailable'
  if(/^R\d+$/.test(code)){
   if(!parts[i])return 'unavailable'
   record(parts[i++],'renamed',path)
  }else if(/^[ADMT]$/.test(code))record(path,code==='D'?'deleted':code==='A'?'added':'modified')
  else return 'unavailable'
 }
 return ancestry.status?'diverged':'advanced'
}

function working(root,record,limits){
 const parts=records(inspectedStatus(root,['--porcelain=v2','--branch','--no-ahead-behind','-z',
  '--untracked-files=all','--find-renames=100%','--ignore-submodules=all']))
 let head,branch=null
 for(let i=0;i<parts.length;i++){
  const line=parts[i]
  if(line.startsWith('# branch.oid '))head=line.slice(13)
  else if(line.startsWith('# branch.head ')){
   const name=line.slice(14)
   if(name!=='(detached)'&&name.length<=255&&sourceAllowed(name,'checkpoint'))branch=name
  }else if(line.startsWith('# '))continue
  else if(line.startsWith('? '))record(line.slice(2),'added')
  else{
   // A porcelain v2 rename is destination first, followed by a separate
   // NUL-terminated origin. No splitting on whitespace inside a filename.
   const entry=/^1 (..) (?:[^ ]+ ){6}(.+)$/s.exec(line)||
    /^2 (..) (?:[^ ]+ ){7}(.+)$/s.exec(line)||/^u (..) (?:[^ ]+ ){8}(.+)$/s.exec(line)
   if(!entry)throw Error('Unexpected worktree record')
   const [,xy,path]=entry
   if(line.startsWith('u '))limits.add('Resolve merge conflicts before relying on the comparison.')
   if(line.startsWith('2 ')){
    const previous=parts[++i]
    if(!previous)throw Error('Incomplete rename record')
    if(xy.includes('C'))record(path,'added')
    else if(xy.includes('D'))record(previous,'deleted')
    else record(path,'renamed',previous)
   }else record(path,xy.includes('D')?'deleted':xy.includes('A')?'added':'modified')
  }
 }
 if(head!=='(initial)'&&!oid.test(head))throw Error('Missing Git revision')
 return {head:head==='(initial)'?null:head,branch}
}

// No shell, clean filters, index refresh or disclosure of excluded paths.
// Keep the working scope when the baseline is unreadable, explicitly marked
// incomplete. The caller must never equate an unavailable comparison to clean.
export function currentEdits(root,{base}={}){
 const unknown={state:'unavailable',head:null,branch:null,comparison:'unavailable',files:[],docs:[],changes:[],
  limits:['No safe working tree scope is available.']}
 const files=new Set(),docs=new Set(),changes=new Map(),limits=new Set()
 function include(path){
  if(!path)return false
  const doc=projectPath(path,true)
  if(!doc&&!projectPath(path))return false
  if(files.size+docs.size>=5000&&!files.has(path)&&!docs.has(path)){
   limits.add('Git scope exceeded 5,000 paths. Review a smaller change set.')
   return false
  }
  ;(doc?docs:files).add(path)
  return true
 }
 function record(path,state,previousPath){
  const before=include(previousPath),after=include(path)
  if(!after){
   if(before)record(previousPath,'deleted')
   return
  }
  if(previousPath&&!before)state='added'
  const prior=changes.get(path)
  // A working edit on top of a committed move must not drop its origin.
  if(prior&&!(prior.state==='modified'&&['renamed','added'].includes(state)))return
  changes.set(path,{path,state,...(before?{previousPath}:{})})
 }
 try{
  const marker=lstatSync(join(root,'.git'))
  if(!marker.isDirectory()&&!marker.isFile())return unknown
  const {head,branch}=working(root,record,limits)
  let comparison='unavailable'
  try{comparison=committed(root,base,head,record)}catch{/* retain observable paths */}
  if(comparison==='unavailable')limits.add('The saved Git revision could not be compared. Review the source baseline.')
  if(limits.size)comparison='unavailable'
  return {state:'available',head,branch,comparison,files:[...files],docs:[...docs],changes:[...changes.values()],limits:[...limits]}
 }catch(error){return error instanceof StatusTimeout?{...unknown,limits:[error.message]}:unknown}
}

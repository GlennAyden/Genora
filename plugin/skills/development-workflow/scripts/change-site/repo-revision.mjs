import {spawnSync} from 'node:child_process'
import {lstatSync} from 'node:fs'
import {basename,dirname,isAbsolute,join,resolve} from 'node:path'

const empty=state=>({state,head:null,untracked:0,deleted:0,modified:0})

// Inspect only the adjacent worktree. Never inherit a caller's alternate index,
// repository, tracing, or command configuration. No fetches or index refresh writes.
function git(cwd,args){
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^GIT_/i.test(key)))
 Object.assign(env,{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',
  GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:''})
 return spawnSync('git',['--git-dir=.git','--work-tree=.','--no-optional-locks','--no-pager',
  '-c','core.fsmonitor=false','-c','core.untrackedCache=false','-c','core.preloadIndex=false',...args],
 {cwd,env,windowsHide:true,encoding:'utf8',timeout:2000,maxBuffer:2*1024*1024,stdio:['ignore','pipe','ignore']})
}

export function repoRevision(root){
 if(typeof root!=='string'||!isAbsolute(root)||basename(resolve(root))!=='.room')return empty('not-applicable')
 const cwd=dirname(resolve(root)),unknown=empty('unavailable')
 try{
  const marker=lstatSync(join(cwd,'.git'))
  if(!(marker.isFile()||marker.isDirectory())||!lstatSync(root).isDirectory())return unknown
  // status may invoke repository-defined clean/process filters on changed files.
  const filters=git(cwd,['config','--name-only','--get-regexp','^filter\\..*\\.(clean|process)$'])
  if(filters.error||filters.status!==1)return unknown
  const result=git(cwd,['status','--porcelain=v2','--branch','--no-ahead-behind','-z','--no-renames',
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

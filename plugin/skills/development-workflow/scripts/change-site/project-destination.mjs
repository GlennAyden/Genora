import {lstatSync,readFileSync,realpathSync} from 'node:fs'
import {homedir} from 'node:os'
import {basename,dirname,isAbsolute,join,relative,resolve,sep} from 'node:path'

// Only new projects are restricted. Existing documents remain readable in place.
function canonical(path){
 let parent=path
 while(!lstatSync(parent,{throwIfNoEntry:false})){
  if(parent===dirname(parent))throw Error('Cannot resolve the destination drive')
  parent=dirname(parent)
 }
 return join(realpathSync(parent),relative(parent,path))
}
function contains(root,path){
 const rel=relative(root,path)
 return !isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)
}
function named(file,name){
 const entry=lstatSync(file,{throwIfNoEntry:false})
 if(!entry?.isFile()||entry.size>1024*1024)return false
 try{return JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,'')).name===name}
 catch(error){if(error instanceof SyntaxError)return false;throw error}
}
function protectedSource(path){
 for(let dir=dirname(path);;dir=dirname(dir)){
  if(named(join(dir,'.codex-plugin/plugin.json'),'genora')||
     named(join(dir,'plugin/.codex-plugin/plugin.json'),'genora')&&
     named(join(dir,'.agents/plugins/marketplace.json'),'genora-local'))return true
  if(dir===dirname(dir))return false
 }
}
export function projectDestination(input){
 const path=resolve(input),target=canonical(path)
 const home=process.env.CODEX_HOME||join(homedir(),'.codex')
 const reserved=[import.meta.dirname,join(homedir(),'.genora'),resolve(home,'plugins/cache/genora-local/genora')]
 if(reserved.some(root=>contains(root,path)||contains(canonical(root),target))||
    protectedSource(target)||target!==path&&protectedSource(path))
  throw Error('Choose a new project folder outside the Genora repository, plugin and runtime cache.')
 // Keep the final name unchanged and never follow an existing target symlink.
 return join(canonical(dirname(path)),basename(path))
}

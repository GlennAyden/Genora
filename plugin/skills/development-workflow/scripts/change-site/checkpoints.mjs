import {createHash} from 'node:crypto'
import {writeFileSync,readFileSync,readdirSync,lstatSync,realpathSync,mkdirSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {homedir} from 'node:os'

export const checksum=data=>createHash('sha256').update(data).digest('hex')
export const durable=(file,bytes)=>writeFileSync(file,bytes,{flag:'wx',flush:true,mode:0o600})
export function safeDirectory(path){
 const stat=lstatSync(path,{throwIfNoEntry:false})
 if(stat&&(!stat.isDirectory()||stat.isSymbolicLink()||realpathSync(path)!==resolve(path)))throw Error('Unsafe recovery directory')
 if(!stat)mkdirSync(path,{mode:0o700})
 return path
}
export function vault(scope,create=true){
 let dir=realpathSync(homedir())
 for(const name of ['.genora','recovery-v1',checksum(resolve(scope))]){
  const next=join(dir,name)
  if(!create&&!lstatSync(next,{throwIfNoEntry:false}))return null
  dir=safeDirectory(next)
 }
 return dir
}
export function protectFile(file,original){
 const bytes=Buffer.from(original)
 const dir=vault(file)
 const path=join(dir,checksum(bytes)+'.source')
 if(!existsSync(path)){
  if(readdirSync(dir).filter(name=>name.endsWith('.source')).length>=100)throw Error('Checkpoint limit reached. Archive earlier copies before retrying.')
  durable(path,bytes)
 }
 if(lstatSync(path).isSymbolicLink()||!readFileSync(path).equals(bytes))throw Error('Checkpoint could not be verified')
 return path
}

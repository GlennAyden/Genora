import {mkdirSync,existsSync,mkdtempSync,readFileSync,readdirSync,renameSync,rmSync} from 'node:fs'
import {dirname,join,relative} from 'node:path'
import {digest} from './public-media.mjs'
import {privacyIssues} from './privacy-text.mjs'

export function verifyFolder(root,expected){
 const remaining=new Set(expected.keys())
 const check=dir=>{
  for(const f of readdirSync(dir,{withFileTypes:true})){
   const path=join(dir,f.name),name=relative(root,path).replaceAll('\\','/')
   if(f.isDirectory()&&['assets','assets/attachments'].includes(name)){check(path);continue}
   if(!f.isFile()||!remaining.delete(name))throw Error('Unexpected public output')
   const data=readFileSync(path)
   if(expected.get(name)!==digest(data))throw Error('Public artifact changed during verification')
   if(name.endsWith('.html')||name==='assets/documents.js'){
    const body=data.toString('utf8')
    if(privacyIssues(body).some(x=>x.blocking))throw Error('Sensitive data in generated public content. Review the selected sources.')
    if(name.endsWith('.html')&&/(?:href|src)="(?:studio\.html|(?:https?:)?\/\/[^"]*[?#])/i.test(body))
     throw Error('Unreviewed destination in generated content')
   }
  }
 }
 check(root)
 if(remaining.size)throw Error('Incomplete public output')
 return {files:expected.size,sha256:digest(JSON.stringify([...expected].sort(([a],[b])=>a<b?-1:a>b?1:0)))}
}
export function stagePublic(destination){
 if(existsSync(destination))throw Error('Select a new output folder for Public')
 mkdirSync(dirname(destination),{recursive:true})
 const output=mkdtempSync(join(dirname(destination),'.genora-build-'))
 let pending=true
 const cleanup=()=>{if(pending)rmSync(output,{recursive:true,force:true,maxRetries:2})}
 process.once('exit',cleanup)
 return {output,finish(expected){
  const proof=verifyFolder(output,expected)
  if(existsSync(destination))throw Error('Output appeared during build')
  renameSync(output,destination)
  pending=false
  process.off('exit',cleanup)
  return proof
 }}
}

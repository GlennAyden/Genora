// Explicit maintainer action. Only the public manifest and lockfile enter the audit directory.
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {npmCommand,sha} from './runtime-check.mjs'

export function fromNpm(output,status,lockSha256){
 const counts=output?.metadata?.vulnerabilities
 const levels=['critical','high','moderate','low','info']
 if(output?.auditReportVersion!==2||output.error||!counts||!levels.every(k=>Number.isSafeInteger(counts[k])&&counts[k]>=0)||
    levels.reduce((n,k)=>n+counts[k],0)!==counts.total||![0,1].includes(status)||(!counts.total&&status!==0))
  throw Error('No complete npm audit report. Check the registry and retry.')
 return {version:1,source:'npm audit',checkedAt:new Date().toISOString(),lockSha256,
  findings:Object.fromEntries(levels.slice(0,4).map(k=>[k,counts[k]])),reviewedScripts:[]}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const dir=mkdtempSync(join(tmpdir(),'genora-supply-'))
 try{
  const lock=readFileSync(join(import.meta.dirname,'package-lock.json'))
  writeFileSync(join(dir,'package-lock.json'),lock)
  writeFileSync(join(dir,'package.json'),readFileSync(join(import.meta.dirname,'package.json')))
  const r=npmCommand(['audit','--json','--package-lock-only','--ignore-scripts','--registry=https://registry.npmjs.org/'],
   {cwd:dir,timeout:90000,maxBuffer:8*1024*1024})
  console.log(JSON.stringify(fromNpm(JSON.parse(r.stdout||'null'),r.status,sha(lock))))
 }finally{rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}

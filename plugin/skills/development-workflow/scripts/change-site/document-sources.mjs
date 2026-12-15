import {mapPackage,briefs} from './adaptive-documents.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {createHash} from 'node:crypto'
import {frontMatter} from './content-language.mjs'
import {readdirSync,readSync,openSync,closeSync} from 'node:fs'
import {basename,join} from 'node:path'

export const filenames=briefs.map((name,i)=>[name,[
 'Ringkasan perubahan','Kebutuhan','Investigasi','Rancangan solusi','Rencana pengerjaan','Validasi','Ringkasan hasil'
][i]])
export const domains=['product','experience','engineering','delivery','validation','operations']
const systemDomain={
 brief:'product',research:'product',scope:'product',requirements:'product',
 flows:'experience',ui:'experience',content:'experience',ux:'experience',sitemap:'experience',
 architecture:'engineering',access:'engineering',security:'engineering',data:'engineering',api:'engineering',
 validation:'validation',testing:'validation',roadmap:'delivery',backlog:'delivery',operations:'operations'
}
const labels=new Map([...filenames,['03-impact.md','Analisis dampak']])
const lower=s=>s.toLowerCase()
const stem=name=>lower(name).replace(/\.md$/,'')
function peek(file){
 const fd=openSync(file,'r')
 try{
  const buffer=Buffer.alloc(16384)
  const n=readSync(fd,buffer,0,buffer.length,0)
  return buffer.toString('utf8',0,n).replace(/^\uFEFF/,'')
 }finally{closeSync(fd)}
}
function mappedDomain(path,system,role,head){
 const [top,...rest]=lower(path).split('/')
 if(domains.includes(stem(top)))return stem(top)
 if(top==='changes')return 'changes'
 if(!system)return stem(top)
 const slug=stem(rest.at(-1)||top).replace(/^\d+[-. ]+/,'')
 const front=head.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1]||''
 const explicit=front.match(/^domain:\s*["']?([a-z]+)["']?\s*$/im)?.[1]?.toLowerCase()
 if(domains.includes(explicit))return explicit
 const title=lower(head.match(/^#\s+(.+)$/m)?.[1]?.trim()||'')
 return systemDomain[role]||systemDomain[slug]||systemDomain[title]||(domains.includes(title)?title:'system')
}

// A single walk for audit, render and index. Never follow symlinks into other projects.
export function discover(root){
 const rows=[],warnings=[],folders=new Map()
 function walk(dir,prefix=''){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   if(entry.isSymbolicLink()||!sourceAllowed(entry.name,'discover')){
    if(entry.isSymbolicLink()||/\.md$/i.test(entry.name))warnings.push('Excluded link or private document at '+(prefix||'project root'))
    continue
   }
   const path=prefix+entry.name,file=join(dir,entry.name)
   if(entry.isDirectory()&&(prefix||basename(root)==='.room'||[...domains,'changes','system','foundation','legacy'].includes(lower(entry.name))))walk(file,path+'/')
   if(!entry.isFile()||!(/\.md$/i.test(entry.name)))continue
   if(!folders.has(prefix))folders.set(prefix,[])
   const row={path,file,root,prefix,name:lower(entry.name)}
   folders.get(prefix).push(row)
   rows.push(row)
  }
 }
 walk(root)
 const packages=[]
 const top=new Set((folders.get('')||[]).map(r=>r.name))
 const project=top.has('index.md')||domains.some(d=>top.has(d+'.md')||folders.has(d+'/'))
 let standalone=false
 for(const [prefix,files] of folders){
  const eligible=!prefix||/^(?:(?:system|foundation|legacy)\/|changes\/[^/]+\/)$/i.test(prefix)
  const heads=new Map()
  const head=r=>{
   if(!heads.has(r))heads.set(r,peek(r.file))
   return heads.get(r)
  }
  // Domain owners and indexes are not legacy slots, even if a heading
  // mentions a matching topic. Never use them to complete another package.
  const candidates=files.filter(r=>!['index.md','readme.md'].includes(r.name)&&(prefix||!domains.includes(stem(r.name))))
  const pack=eligible&&mapPackage(prefix,candidates,head)
  const change=pack&&pack.format.startsWith('change')
  if(pack){
   packages.push(pack)
   if(!prefix&&change&&!project)standalone=true
   const label='Package '+(prefix||basename(root))
   if(pack.missing.length)warnings.push(label+' · expected names not found: '+pack.missing.join(', ')+'. Available documents retained.')
   for(const choice of pack.ambiguous)warnings.push(label+' · ambiguous document for '+choice.expected+': '+choice.paths.join(', ')+'. Review required.')
  }
  for(const row of files){
   const {name,path,mapping}=row
   const expected=mapping?.expected
   const system=/^(?:system|foundation|legacy)\//i.test(prefix)||(!prefix&&pack&&!change&&(expected||/^\d+[. -]/.test(name)))
   row.domain=mappedDomain(path,system,mapping?.role,system?head(row):'')
   if(change)row.packageRole=expected?'change':'reference'
   if(!prefix&&pack?.format==='change-7')row.label=labels.get(name)||labels.get(expected)
   const d=domains.indexOf(row.domain)
   row.rank=!prefix&&expected?Number(expected.slice(0,2))-1:!prefix&&name==='index.md'?20:
    d>=0&&!system?30+d*3+(!prefix?0:name==='readme.md'?1:2):60
  }
 }
 rows.sort((x,y)=>x.rank-y.rank)
 return {rows,warnings,standalone,packages}
}

export function documentId(path,text){
 const meta=frontMatter(text)
 return meta.match(/^genoraId:\s*["']?([\w-]+)["']?\s*$/m)?.[1]||'DOC-'+createHash('sha256').update(path).digest('hex').slice(0,16)
}

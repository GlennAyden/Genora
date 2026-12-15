import {sourceAllowed} from './source-policy.mjs'
import {createHash} from 'node:crypto'
import {frontMatter} from './content-language.mjs'
import {readdirSync,readFileSync} from 'node:fs'
import {basename,join} from 'node:path'

export const filenames = [
  ['01-brief.md', 'Ringkasan perubahan'],
  ['02-requirements.md', 'Kebutuhan'],
  ['03-investigation.md', 'Investigasi'],
  ['04-design.md', 'Rancangan solusi'],
  ['05-plan.md', 'Rencana pengerjaan'],
  ['06-validation.md', 'Validasi'],
  ['07-summary.md', 'Ringkasan hasil'],
];

const numbered=names=>names.split(' ').map((name,i)=>String(i+1).padStart(2,'0')+'-'+name+'.md')
const plans=numbered('proposal plan review')
const briefs=filenames.map(([f])=>f)
const impactBriefs=briefs.map(name=>name==='03-investigation.md'?'03-impact.md':name)
const foundation=numbered('brief research scope requirements flows architecture access data api ui content validation roadmap operations')
const legacyFoundation=numbered('brief research scope requirements flows ui content architecture data security api testing')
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
function classify(files){
 const hits=names=>names.filter(x=>files.has(x)).length
 if(files.has('05-flows.md')||hits(foundation)>=4)return hits(legacyFoundation)>hits(foundation)?legacyFoundation:foundation
 if(files.has('01-proposal.md')||hits(plans)>=2)return plans
 if(files.has('01-brief.md')||hits(briefs)>=3){
  return files.has('03-impact.md')&&!files.has('03-investigation.md')?impactBriefs:briefs
 }
}
function mappedDomain(path,root,system){
 const [top,...rest]=lower(path).split('/')
 if(domains.includes(stem(top)))return stem(top)
 if(top==='changes')return 'changes'
 if(!system)return stem(top)
 const slug=stem(rest.at(-1)||top).replace(/^\d+[-. ]+/,'')
 const head=readFileSync(join(root,path),'utf8').replace(/^\uFEFF/,'').slice(0,8192)
 const front=head.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1]||''
 const explicit=front.match(/^domain:\s*["']?([a-z]+)["']?\s*$/im)?.[1]?.toLowerCase()
 if(domains.includes(explicit))return explicit
 const title=lower(head.match(/^#\s+(.+)$/m)?.[1]?.trim()||'')
 return systemDomain[slug]||systemDomain[title]||(domains.includes(title)?title:'system')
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
   if(entry.isDirectory()&&(prefix||basename(root)==='.room'||[...domains,'changes','system'].includes(lower(entry.name))))walk(file,path+'/')
   if(!entry.isFile()||!(/\.md$/i.test(entry.name)))continue
   if(!folders.has(prefix))folders.set(prefix,new Set())
   folders.get(prefix).add(lower(entry.name))
   rows.push({path,file,root,prefix,name:lower(entry.name)})
  }
 }
 walk(root)
 const packages=new Map()
 const top=folders.get('')||new Set()
 const kind=classify(top)
 const project=top.has('index.md')||domains.some(d=>top.has(d+'.md')||folders.has(d+'/'))
 const order=new Map((kind||[]).map((x,i)=>[x,i]))
 for(const [prefix,files] of folders){
  if(prefix&&!/^(?:system\/|changes\/[^/]+\/)$/i.test(prefix))continue
  const template=classify(files)
  if(!template)continue
  if(template===plans||template===briefs||template===impactBriefs)packages.set(prefix,template)
  const missing=template.filter(x=>!files.has(x))
  if(missing.length)warnings.push('Package '+(prefix||basename(root))+' · expected names not found: '+missing.join(', ')+'. Available documents retained.')
 }
 for(const row of rows){
  const {prefix,name,path}=row
  const system=lower(prefix).startsWith('system/')||(!prefix&&[foundation,legacyFoundation].includes(kind)&&/^\d+[. -]/.test(name))
  row.domain=mappedDomain(path,root,system)
  const template=packages.get(prefix)
  if(template)row.packageRole=template.includes(name)?'change':'reference'
  if(!prefix&&(kind===briefs||kind===impactBriefs))row.label=labels.get(name)
  // Keep the historical package order and domain order. Other files follow.
  const d=domains.indexOf(row.domain)
  row.rank=!prefix&&order.has(name)?order.get(name):!prefix&&name==='index.md'?20:
   d>=0&&!system?30+d*3+(!prefix?0:name==='readme.md'?1:2):60
 }
 rows.sort((x,y)=>x.rank-y.rank)
 return {rows,warnings,standalone:!!kind&&![foundation,legacyFoundation].includes(kind)&&!project}
}

export function documentId(path,text){
 const meta=frontMatter(text)
 return meta.match(/^genoraId:\s*["']?([\w-]+)["']?\s*$/m)?.[1]||'DOC-'+createHash('sha256').update(path).digest('hex').slice(0,16)
}

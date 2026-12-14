import {basename,relative} from 'node:path'
import {digest,inspectReferences} from './public-media.mjs'
import {plain} from './document-pages.mjs'
import {blockType} from './project.mjs'
import {privacyIssues} from './privacy-text.mjs'
import {sourceAllowed,within} from './source-policy.mjs'
import {documentId} from './document-sources.mjs'
export const visible=t=>t.type!=='fence'||!blockType(t.info)
function visibleText(page){
 const lines=page.body.split('\n')
 for(const token of page.tokens)if(!visible(token)&&token.map)lines.fill('',...token.map)
 return '\n'.repeat(page.front.split('\n').length-1)+lines.join('\n')
}
export function sharing(source,pages,mode='internal'){
 const ids=new Set(),cache=new Map()
 const documents=pages.map(page=>{
  const external=page.root!==source||!within(source,page.file)
  const path=external?basename(page.file):relative(source,page.file).replaceAll('\\','/')
  const raw=page.front+page.body
  const id=external?'EXT-'+digest(page.file).slice(0,20):documentId(path,raw)
  const hash=digest(JSON.stringify([id,path,raw]))
  if(ids.has(id))throw Error('Ambiguous export document ID')
  ids.add(id)
  const issues=sourceAllowed(path,'public')?[]:[{category:'Restricted source name',line:1,blocking:true}]
  const refs=inspectReferences(source,page,cache)
  issues.push(...privacyIssues(visibleText(page)),...refs.issues)
  const seen=new Set(issues.map(v=>v.line+v.category))
  for(const t of page.tokens)if(t.type==='inline'){
   for(const issue of privacyIssues(plain(t.children,'\n'))){
    issue.line+=(t.map?.[0]||0)+page.front.split('\n').length-1
    if(!seen.has(issue.line+issue.category)){seen.add(issue.line+issue.category);issues.push(issue)}
   }
  }
  return {id,hash,path,title:page.title,external,packageId:path.match(/^changes\/([^/]+)\//i)?.[1]||
   (!external&&page.packageRole==='change'?basename(source):undefined),issues,assets:refs.assets,links:refs.links}
 })
 return {version:1,mode,documents}
}
export function chooseDocuments(catalog,plan){
 if(plan?.version!==1||plan.profile!=='public'||!Array.isArray(plan.documents)||!plan.documents.length)
  throw Error('Choose at least one document with a version 1 public plan')
 const requested=new Map(plan.documents.map(r=>[r.id,r]))
 if(requested.size!==plan.documents.length)throw Error('Duplicate export selection')
 const selected=[]
 for(const [i,row] of catalog.documents.entries()){
  if(!requested.has(row.id))continue
  const pick=requested.get(row.id)
  if(row.hash!==pick.hash||row.external!==pick.external)throw Error('Source changed or external approval missing. Refresh the plan.')
  if(row.issues.some(x=>x.blocking))throw Error('Privacy review required for document '+(i+1))
  selected.push(i)
 }
 if(selected.length!==requested.size)throw Error('Unknown export selection')
 return selected
}

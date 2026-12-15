import {schema} from './validate.mjs'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import MarkdownIt from 'markdown-it'
import {scanProject,stableId} from './scan-project.mjs'
import {documentId} from './document-sources.mjs'

function documentLinks(input,inv,features){
 const md=new MarkdownIt(),mentions=new Map(),headings=new Map()
 const note=(map,key,id)=>{
  if(!map.has(key))map.set(key,new Set())
  map.get(key).add(id)
 }
 const normalize=s=>s.trim().toLowerCase()
 const ids=new Set(features.map(f=>f.id))
 for(const doc of inv.docs){
  const raw=input.inputs.get(join(input.root,doc.path))??readFileSync(join(input.root,doc.path),'utf8')
  const tokens=md.parse(raw,{})
  for(const [i,t] of tokens.entries()){
   if(t.type!=='inline')continue
   for(const word of t.content.match(/[\w-]+/g)||[])if(ids.has(word))note(mentions,word,doc.id)
   if(tokens[i-1]?.type==='heading_open')note(headings,normalize(t.content),doc.id)
  }
 }
 return features.map(f=>{
  if(f.docId)return {id:f.id,docId:f.docId,basis:'recorded'}
  if(f.documentation){const found=inv.docs.find(d=>d.path===f.documentation||d.id===f.documentation);return {id:f.id,docId:found?.id,basis:found?'documentation':'check existing documentation'}}
  const ids=mentions.get(f.id)||headings.get(normalize(f.name))
  if(ids?.size===1)return {id:f.id,docId:[...ids][0],basis:'unique mention'}
  if(ids?.size)return {id:f.id,candidates:[...ids],basis:'ambiguous'}
  const owner=inv.docs.find(d=>d.path===input.origins.get(f.id))
  if(owner)return {id:f.id,docId:owner.id,basis:'owning document'}
  const product=inv.docs.find(d=>/^product(?:\/README)?\.md$/i.test(d.path))
  if(!input.legacy)return {id:f.id,docId:product?.id||documentId('product.md',''),basis:'product record'}
  return {id:f.id,basis:'missing'}
 })
}
function normalizeLegacy(next,inv){
 next.schemaVersion=1
 next.id??=stableId('PRJ-',inv.revision)
 next.capabilities??=[]
 const identify=(rows,prefix,key)=>{
  const counts=new Map()
  for(const row of rows||[]){
   const label=JSON.stringify(key(row)),n=counts.get(label)||0
   counts.set(label,n+1)
   row.id??=stableId(prefix,label+n)
  }
 }
 identify(next.components,'CMP-',c=>c.name)
 for(const s of next.screens){
  identify(s.actions,'ACT-',a=>[s.id,a.label,a.to])
  identify(s.views,'VIEW-',v=>[s.id,v.device,v.state])
  for(const v of s.views||[]){v.device??='Unknown';v.state??='Default'}
 }
 const tasks=new Set(next.tasks)
 for(const item of [...next.screens,...tasks]){
  if(item.status==='Done'&&!item.evidenceIds?.length||tasks.has(item)&&!schema.$defs.tasks.properties.status.enum.includes(item.status)){
   item.legacyStatus??=item.status
   item.status='Planned'
  }
 }
}
export function importPlan(input,inv,code,{caseInfo,products,decisions,deep,previous,compareOperation}={}){
 const m=input.render(),next=structuredClone(input.model)
 const scan=scanProject(code,{model:m,caseInfo,products,decisions,deep,previous,compareOperation})
 if(!m.schemaVersion)normalizeLegacy(next,inv)
 const changes={}
 const features=new Map((next.features||[]).map(f=>[f.id,f]))
 for(const row of scan.features)if(!features.has(row.id))features.set(row.id,{id:row.id,name:row.name,reviewStatus:'Pending'})
 const links=documentLinks(input,inv,[...features.values()])
 for(const link of links)if(link.docId)features.get(link.id).docId=link.docId
 if(features.size)next.features=[...features.values()]
 if(scan.scope==='repository'&&code){
  next.screens=scan.screens.map(s=>({...s,status:'Planned'}))
  if(scan.operations.length)next.endpoints=structuredClone(scan.operations)
 }
 const assignments=new Map(scan.relationships.filter(x=>x.id&&x.featureIds.length).map(x=>[x.id,x.featureIds]))
 for(const row of [...next.screens,...next.endpoints||[]]){
  if(!row.featureIds?.length&&assignments.has(row.id))row.featureIds=assignments.get(row.id)
 }
 for(const [field,value] of Object.entries(next))if(JSON.stringify(value)!==JSON.stringify(input.model[field]))changes[field]=value
 const preview={revision:inv.revision,scan,links,fields:Object.keys(changes),
  review:[...features.values()].filter(f=>f.reviewStatus==='Pending').map(f=>f.id)}
 const confirm=createHash('sha256').update(JSON.stringify([preview,changes])).digest('hex')
 return {preview:{...preview,confirm},changes}
}

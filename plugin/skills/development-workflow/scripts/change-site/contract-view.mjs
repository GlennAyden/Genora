import {category,categories,contractGroups} from './contract-groups.mjs'
import {integrationLink} from './engineering-route.mjs'
import {recordURL} from './record-links.mjs'

const rows=value=>Array.isArray(value)?value:[]
const plain=value=>['string','number','boolean'].includes(typeof value)?String(value):''
const tabs={endpoints:'contracts',entities:'data',services:'data',implementations:'implementations',screens:'handoff'}
const title=code=>{
 const label=plain(code).replaceAll('-',' ').trim()
 return label?label[0].toUpperCase()+label.slice(1):'Contract observation'
}

// Navigation is keyed by registered identity, including nonstandard legacy IDs.
// Do not read raw environment values or unclassified policy descriptions.
export function contractView(m){
 const report=m.content?.contracts
 const links=new Map()
 function link(id){
  if(!links.has(id)){
   const record=registry.get(id)
   const label=plain(record?.name)
   const tab=tabs[record?.type]
   const href=tab?integrationLink({tab,id}):record&&recordURL(record.type,id,m)
   links.set(id,{id,label:label&&label!==id?id+' · '+label:id,href})
  }
  return links.get(id)
 }
 const registry=new Map(rows(m.content?.registry?.entries).map(x=>[x.id,x]))
 for(const type of Object.keys(tabs))for(const item of rows(m[type]))registry.set(item.id,{type,name:item.name})
 const references=x=>[...new Set([...rows(x.ids),x.operationId,x.entityId].filter(id=>typeof id==='string'&&id))].map(link)
 const findings=rows(report?.findings).map((x,i)=>{
  const refs=references(x),label=title(x.code),severity=x.level==='conflict'?'conflict':'review'
  const expected=plain(x.expected),observed=plain(x.observed)
  const group=category(x)
  const search=[x.code,label,severity,categories[group],x.field,x.path,x.line,x.message,expected,observed,...refs.map(r=>r.label)]
   .map(plain).join(' ').toLowerCase()
  return {key:i,code:x.code,label,severity,group,path:x.path,line:x.line,field:x.field,message:x.message,refs,expected,observed,search}
 }).sort((a,b)=>Number(a.severity==='review')-Number(b.severity==='review'))
 const conflicts=findings.filter(x=>x.severity==='conflict').length
 return {findings,conflicts,groups:contractGroups(rows(report?.findings),rows(report?.limits)),review:findings.length-conflicts,references}
}
export function contractResults(findings,term='',severity=''){
 const words=term.trim().toLowerCase().split(/\s+/)
 return findings.filter(x=>(!severity||severity===x.severity||severity===x.group)&&words.every(word=>x.search.includes(word)))
}
